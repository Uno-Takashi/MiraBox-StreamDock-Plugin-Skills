"""Pictures for keys (144x144) and N4 Pro knob segments (176x112), drawn with Pillow from a plain view model.

White on black ("mono") is the default, like Stream Dock's built-in knobs; "status" and "accent" are opt-in colour
themes (keep them in step with the `theme` select of the property inspector).
Drawn at 4x and scaled down for smooth edges. Text uses Pillow's built-in font (Pillow 10.1 or later), so no
system font is needed; it lacks some glyphs, so only ASCII is drawn ("--" for "nothing read yet").

A key can carry the icon the user chose (exported to static/img in step 6): `draw_key(picture, icon)` draws the
icon and puts the value on top. `IconCache` loads such PNGs once and again only when the file changes.

    python render.py <plugin>.sdPlugin/static/img           # write placeholder images that do not exist yet
    python render.py <plugin>.sdPlugin/static/img --force   # overwrite them, chosen icons included
    python render.py <plugin>.sdPlugin/static/img --check --design-final design/final
        # CI: exit 1 when a placeholder differs from what this file draws now (images with a chosen SVG are skipped)
"""

from __future__ import annotations

import base64
import io
import sys
import tempfile
import threading
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

S = 4  # supersampling factor
KEY_SIZE = (144, 144)
KNOB_SIZE = (176, 112)

# Opaque colours only: ImageDraw replaces pixels instead of blending, so a translucent "dim" would punch holes
# into the black background.
THEMES = {
    "mono": {"fg": (255, 255, 255, 255), "dim": (80, 80, 80, 255), "accent": (255, 255, 255, 255)},
    "status": {"fg": (255, 255, 255, 255), "dim": (80, 80, 80, 255), "accent": (96, 165, 250, 255)},
    "accent": {"fg": (255, 255, 255, 255), "dim": (60, 90, 78, 255), "accent": (52, 211, 153, 255)},
}


@dataclass(frozen=True)
class Picture:
    """What a key or knob shows. Plain values only: the renderer knows nothing about the service."""

    label: str
    value: str | None = None  # large text; None = nothing read yet ("--")
    unit: str = ""
    caption: str = ""  # small text naming the value or the state ("OFF", "SET UP")
    level: int | None = None  # 0-100 bar along the bottom; None = no bar
    on: bool | None = None  # power, when known
    pending: bool = False  # a change is shown but not confirmed yet
    offline: bool = False  # the last value is stale
    theme: str = "mono"


def _font(size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.load_default(size=size * S)


class _Canvas:
    def __init__(self, size: tuple[int, int], background: tuple[int, int, int, int]):
        self.size = size
        self.img = Image.new("RGBA", (size[0] * S, size[1] * S), background)
        self.d = ImageDraw.Draw(self.img)

    def width_of(self, text: str, size: float) -> float:
        return self.d.textlength(text, font=_font(size)) / S

    def text(self, x: float, y: float, text: str, size: float, fill) -> None:
        self.d.text((x * S, y * S), text, font=_font(size), fill=fill)

    def fitted(self, x: float, y: float, text: str, size: float, max_width: float, fill) -> float:
        """Text shrunk (down to 60 %) until it fits, then cut with '...'. Returns the size used."""
        s = size
        while s > size * 0.6 and self.width_of(text, s) > max_width:
            s -= 0.5
        while len(text) > 1 and self.width_of(text, s) > max_width:
            text = text[:-4] + "..." if len(text) > 4 else text[:-1]
        self.text(x, y + (size - s) * 0.6, text, s, fill)
        return s

    def bar(self, x: float, y: float, width: float, level: int, colours) -> None:
        h = 6
        d = self.d
        d.rounded_rectangle([x * S, y * S, (x + width) * S, (y + h) * S], radius=3 * S, fill=colours["dim"])
        filled = width * max(0, min(100, level)) / 100
        if filled > 0:
            d.rounded_rectangle(
                [x * S, y * S, (x + max(filled, h)) * S, (y + h) * S], radius=3 * S, fill=colours["accent"]
            )

    def dot(self, x: float, y: float, r: float, fill) -> None:
        self.d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=fill)

    def done(self) -> Image.Image:
        return self.img.resize(self.size, Image.LANCZOS)


def _colours(p: Picture) -> dict:
    colours = dict(THEMES.get(p.theme, THEMES["mono"]))
    if p.offline:
        colours = {k: colours["dim"] for k in colours}
    return colours


def draw_knob(p: Picture) -> Image.Image:
    """One N4 Pro control-bar segment: label and state on top, the value large, a level bar below."""
    c = _Canvas(KNOB_SIZE, (0, 0, 0, 255))
    colours = _colours(p)
    state = "--" if p.on is None else ("ON" if p.on else "OFF")
    state_width = c.width_of(state, 14)
    c.text(158 - state_width, 20, state, 14, colours["accent"] if p.on else colours["fg"])
    c.fitted(18, 20, p.label, 15, max_width=158 - state_width - 18 - 8, fill=colours["fg"])
    value = "--" if p.value is None else p.value
    value_fill = colours["dim"] if p.on is False else colours["accent"] if p.theme != "mono" else colours["fg"]
    size = c.fitted(17, 44, value, 30, max_width=110, fill=value_fill)
    x = 17 + c.width_of(value, size) + 6
    if p.unit:
        c.text(x, 58, p.unit, 13, colours["fg"])
    if p.caption:
        c.text(158 - c.width_of(p.caption, 12), 46, p.caption, 12, colours["fg"])
    if p.pending:
        c.dot(163, 70, 3, colours["accent"])
    if p.level is not None:
        c.bar(18, 90, 140, p.level, colours)
    return c.done()


class IconCache:
    """PNG icons from the plugin folder, loaded once and again only when a file changes.

    Keyed on the path and the file's modification time: a cache keyed on the path alone kept showing an old
    picture until the plugin restarted. Safe to share between threads.
    """

    def __init__(self):
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[int, Image.Image]] = {}

    def get(self, path: str | Path | None) -> Image.Image | None:
        """The icon as RGBA, or None when the path is empty, missing or not an image."""
        if not path:
            return None
        key = str(path)
        try:
            mtime = Path(path).stat().st_mtime_ns
        except OSError:
            return None
        with self._lock:
            cached = self._cache.get(key)
            if cached and cached[0] == mtime:
                return cached[1]
        try:
            with Image.open(path) as img:
                icon = img.convert("RGBA")
        except OSError:
            return None
        with self._lock:
            self._cache[key] = (mtime, icon)
        return icon


def draw_key(p: Picture, icon: Image.Image | None = None) -> Image.Image:
    """A key face. Without an icon: label on top, the value large, the caption and a level bar below. With the
    user's icon: the icon in the upper part and the value (or the caption) on top of it, below."""
    if icon is not None:
        return _draw_key_with_icon(p, icon)
    c = _Canvas(KEY_SIZE, (0, 0, 0, 255))
    colours = _colours(p)
    c.fitted(12, 12, p.label, 14, max_width=120, fill=colours["fg"])
    value = "--" if p.value is None else p.value
    size = 40
    while size > 22 and c.width_of(value, size) > 124:
        size -= 1
    fill = colours["dim"] if p.on is False else colours["accent"]
    c.text((144 - c.width_of(value, size)) / 2, 44 + (40 - size) * 0.5, value, size, fill)
    caption = p.caption or p.unit
    if caption:
        c.text((144 - c.width_of(caption, 13)) / 2, 94, caption, 13, colours["fg"])
    if p.pending:
        c.dot(132, 18, 3, colours["accent"])
    if p.level is not None:
        c.bar(12, 124, 120, p.level, colours)
    return c.done()


def _draw_key_with_icon(p: Picture, icon: Image.Image) -> Image.Image:
    base = Image.new("RGBA", KEY_SIZE, (0, 0, 0, 255))
    shown = icon.resize((88, 88), Image.LANCZOS)
    if p.offline or p.on is False:
        shown.putalpha(shown.getchannel("A").point(lambda a: a * 45 // 100))  # dimmed when off or stale
    base.alpha_composite(shown, (28, 4))
    c = _Canvas(KEY_SIZE, (0, 0, 0, 0))
    colours = _colours(p)
    text = p.caption if p.caption else ("--" if p.value is None else f"{p.value}{p.unit and ' ' + p.unit}")
    size = 22
    while size > 14 and c.width_of(text, size) > 128:
        size -= 1
    c.text((144 - c.width_of(text, size)) / 2, 96 + (22 - size) * 0.5, text, size, colours["fg"])
    if p.pending:
        c.dot(132, 12, 3, colours["accent"])
    if p.level is not None:
        c.bar(16, 128, 112, p.level, colours)
    base.alpha_composite(c.done())
    return base


def data_url(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=False)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _power_icon(size: int) -> Image.Image:
    """A simple white power symbol on transparent, for the plugin, category and action-list icons."""
    big = size * S
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    w = max(2, big // 12)
    m = big * 0.22
    d.arc([m, m, big - m, big - m], start=-60, end=240, fill=(255, 255, 255, 255), width=w)
    d.line([big / 2, big * 0.14, big / 2, big * 0.5], fill=(255, 255, 255, 255), width=w)
    return img.resize((size, size), Image.LANCZOS)


def _on_black(img: Image.Image) -> Image.Image:
    base = Image.new("RGBA", img.size, (0, 0, 0, 255))
    base.alpha_composite(img)
    return base


def write_static_images(folder: str | Path, force: bool = False) -> list[tuple[Path, bool]]:
    """Placeholder images the template manifest names, at the sizes used on a real device.

    Files that exist are kept unless `force`, so icons exported from the user's chosen SVGs (step 6) are never
    replaced by placeholders. Returns (path, written) for every name.
    """
    out = Path(folder)
    out.mkdir(parents=True, exist_ok=True)
    images = {
        "plugin.png": lambda: _power_icon(144),
        "category.png": lambda: _power_icon(56),
        "icon-toggle.png": lambda: _power_icon(72),
        "icon-level.png": lambda: _power_icon(72),
        "key.png": lambda: _on_black(_power_icon(144)),  # the key's state image, and its picture's icon at runtime
        "knob.png": lambda: draw_knob(Picture(label="Light", unit="%", level=0)),
    }
    results = []
    for name, make in images.items():
        path = out / name
        if path.exists() and not force:
            results.append((path, False))
            continue
        make().save(path, format="PNG")
        results.append((path, True))
    return results


def check_static_images(folder: str | Path, design_final: str | Path) -> list[tuple[str, str]]:
    """The placeholder images that are missing or differ from what this file draws now: [(name, "missing" |
    "different")]. An empty list means everything is up to date.

    `design_final` is the folder of chosen SVGs (step 3; it may be empty). Images with a chosen SVG there
    (`<name>.svg`, any case, as `svg-tools.mjs export` accepts) are the user's icons, not placeholders, and are
    skipped. It must exist, so that a wrong path
    cannot make the user's icons look like stale placeholders.
    """
    final = Path(design_final)
    if not final.is_dir():
        raise FileNotFoundError(f"the folder of chosen SVGs does not exist: {final}")
    chosen = {p.stem for p in final.iterdir() if p.is_file() and p.suffix.lower() == ".svg"}
    folder = Path(folder)
    stale = []
    with tempfile.TemporaryDirectory() as tmp:
        for fresh, _ in write_static_images(tmp, force=True):
            if fresh.stem in chosen:
                continue
            current = folder / fresh.name
            if not current.exists():
                stale.append((fresh.name, "missing"))
            elif not _same_picture(current, fresh):
                stale.append((fresh.name, "different"))
    return stale


def _same_picture(a: Path, b: Path) -> bool:
    """Same size and RGBA pixels in an undamaged file: a lossless re-encode (an optimiser, another zlib, a smaller
    colour type such as RGB for an opaque image) is not a change."""
    try:
        with Image.open(a) as check:
            check.verify()  # chunk CRCs: a damaged file can still decode
        with Image.open(a) as left, Image.open(b) as right:
            return left.size == right.size and left.convert("RGBA").tobytes() == right.convert("RGBA").tobytes()
    except (OSError, SyntaxError, ValueError):  # Pillow reports damaged PNGs with all three
        return False


USAGE = "usage: python render.py <plugin>.sdPlugin/static/img [--force | --check --design-final design/final]"


def main(argv: list[str]) -> int:
    args, options = [], {"--force": False, "--check": False}
    design_final = None
    i = 0
    while i < len(argv):
        if argv[i] in options:
            options[argv[i]] = True
        elif argv[i] == "--design-final" and i + 1 < len(argv):
            design_final = argv[i + 1]
            i += 1
        else:
            args.append(argv[i])
        i += 1
    if len(args) != 1:
        print(USAGE, file=sys.stderr)
        return 2
    if options["--check"]:
        if design_final is None:
            print(
                "--check needs --design-final <folder of the chosen SVGs> (an empty folder when no icon was chosen),"
                " so chosen icons are never taken for placeholders",
                file=sys.stderr,
            )
            return 2
        try:
            stale = check_static_images(args[0], design_final)
        except FileNotFoundError as e:
            print(f"{e} (check --design-final)", file=sys.stderr)
            return 2
        for name, problem in stale:
            if problem == "missing":
                print(f"missing: {name} (run render.py to create it)")
            else:
                print(
                    f"out of date: {name} (a placeholder: delete it and run render.py again; "
                    f"a chosen icon: add its SVG to {design_final})"
                )
        return 1 if stale else 0
    for path, written in write_static_images(args[0], force=options["--force"]):
        print(f"{path} {'written' if written else 'kept (exists; --force overwrites)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
