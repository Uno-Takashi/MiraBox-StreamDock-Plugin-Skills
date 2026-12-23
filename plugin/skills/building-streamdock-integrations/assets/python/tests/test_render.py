"""The renderer's icon support and its placeholders (no network, no device)."""

from __future__ import annotations

import os
import time

from PIL import Image

from actions import Services, ToggleKey
from render import IconCache, Picture, draw_key, write_static_images
from service import FakeLightService


def solid(path, colour, size=(144, 144)):
    Image.new("RGBA", size, colour).save(path, format="PNG")


def count(img, colour):
    """How many pixels have exactly this RGB colour."""
    data = img.convert("RGB").tobytes()
    target = bytes(colour)
    return sum(1 for i in range(0, len(data), 3) if data[i : i + 3] == target)


def bluish(img):
    data = img.convert("RGB").tobytes()
    return sum(1 for i in range(0, len(data), 3) if data[i] == 0 and data[i + 1] == 0 and data[i + 2] > 80)


def test_placeholders_never_overwrite_existing_images(tmp_path):
    solid(tmp_path / "plugin.png", (255, 0, 0, 255))
    results = dict(write_static_images(tmp_path))
    assert results[tmp_path / "plugin.png"] is False
    assert results[tmp_path / "key.png"] is True
    assert Image.open(tmp_path / "plugin.png").getpixel((0, 0))[:3] == (255, 0, 0)
    write_static_images(tmp_path, force=True)
    assert Image.open(tmp_path / "plugin.png").getpixel((0, 0))[:3] != (255, 0, 0)


def test_icon_cache_reloads_a_changed_file(tmp_path):
    icon = tmp_path / "key.png"
    cache = IconCache()
    solid(icon, (255, 0, 0, 255))
    assert cache.get(icon).getpixel((5, 5))[:3] == (255, 0, 0)
    time.sleep(0.01)
    solid(icon, (0, 0, 255, 255))
    os.utime(icon, ns=(time.time_ns(), time.time_ns() + 1_000_000))
    assert cache.get(icon).getpixel((5, 5))[:3] == (0, 0, 255)
    assert cache.get(tmp_path / "missing.png") is None
    assert cache.get(None) is None


def test_the_key_picture_draws_the_icon_with_the_value_on_top(tmp_path):
    solid(tmp_path / "red.png", (255, 0, 0, 255))
    icon = IconCache().get(tmp_path / "red.png")
    with_icon = draw_key(Picture(label="Lamp", value="40", unit="%", on=True, level=40), icon)
    assert with_icon.size == (144, 144)
    assert count(with_icon, (255, 0, 0)) > 3000  # the icon
    assert count(with_icon, (255, 255, 255)) > 50  # the value drawn on top
    assert count(draw_key(Picture(label="Lamp", value="40", on=True)), (255, 0, 0)) == 0


def test_the_toggle_key_uses_the_chosen_on_and_off_icons(tmp_path):
    solid(tmp_path / "key-on.png", (255, 0, 0, 255))
    solid(tmp_path / "key-off.png", (0, 0, 255, 255))

    class Recorder:
        def __init__(self):
            self.sent = []

        def send(self, message):
            self.sent.append(message)

    service = FakeLightService()
    services = Services(service, run=lambda job: job(), sleep=lambda s: None, assets_dir=tmp_path)
    key = ToggleKey("com.example.light.toggle", "k", {}, Recorder(), services=services)
    key.controller = "Keypad"
    key.refresh()  # the lamp is off
    off_picture = key.picture()
    assert key.key_icon(off_picture).getpixel((5, 5))[:3] == (0, 0, 255)
    assert bluish(draw_key(off_picture, key.key_icon(off_picture))) > 1000  # drawn, dimmed while off
    key.on_key_up({})
    assert key.state.on is True
    on_picture = key.picture()
    assert key.key_icon(on_picture).getpixel((5, 5))[:3] == (255, 0, 0)


def test_the_check_mode_finds_out_of_date_placeholders_but_skips_chosen_icons(tmp_path, capsys):
    from render import check_static_images, main

    images = tmp_path / "img"
    final = tmp_path / "final"
    final.mkdir()
    write_static_images(images)
    assert check_static_images(images, final) == []
    solid(images / "knob.png", (255, 0, 0, 255), size=(176, 112))  # a drawing change that was not regenerated
    (images / "category.png").unlink()
    assert sorted(check_static_images(images, final)) == [("category.png", "missing"), ("knob.png", "different")]
    (final / "knob.svg").write_text("<svg/>")  # knob.png comes from the chosen SVG: not a placeholder
    assert check_static_images(images, final) == [("category.png", "missing")]
    assert main([str(images), "--check", "--design-final", str(final)]) == 1
    out = capsys.readouterr().out
    assert "missing: category.png (run render.py to create it)" in out and "delete" not in out
    write_static_images(images)
    assert main([str(images), "--check", "--design-final", str(final)]) == 0


def test_the_check_mode_refuses_to_guess_which_images_are_chosen_icons(tmp_path, capsys):
    from render import main

    images = tmp_path / "img"
    write_static_images(images)
    solid(images / "key.png", (255, 0, 0, 255))  # the user's chosen icon, exported in step 6
    assert main([str(images), "--check"]) == 2, "--design-final is required"
    assert main([str(images), "--check", "--design-final", str(tmp_path / "typo")]) == 2, "a wrong path stops"
    err = capsys.readouterr().err
    assert "--design-final" in err and "typo" in err
    final = tmp_path / "final"
    final.mkdir()
    assert main([str(images), "--check", "--design-final", str(final)]) == 1
    assert "a chosen icon: add its SVG to" in capsys.readouterr().out


def test_the_check_mode_compares_pixels_not_file_bytes(tmp_path):
    from render import check_static_images

    images = tmp_path / "img"
    final = tmp_path / "final"
    final.mkdir()
    write_static_images(images)
    before = (images / "plugin.png").read_bytes()
    with Image.open(images / "plugin.png") as img:
        img.load()
        img.save(images / "plugin.png", format="PNG", optimize=True, compress_level=9)  # lossless re-encode
    assert (images / "plugin.png").read_bytes() != before
    assert check_static_images(images, final) == []
    (images / "plugin.png").write_bytes(b"not a png")
    assert check_static_images(images, final) == [("plugin.png", "different")]


def test_the_check_mode_accepts_a_smaller_colour_type_with_the_same_pixels(tmp_path):
    from render import check_static_images

    images = tmp_path / "img"
    final = tmp_path / "final"
    final.mkdir()
    write_static_images(images)
    reduced = 0
    for path in sorted(images.glob("*.png")):
        with Image.open(path) as img:
            rgba = img.convert("RGBA")
        if rgba.getextrema()[3] == (255, 255):  # opaque: optipng / oxipng store it as RGB
            rgba.convert("RGB").save(path, optimize=True)
            reduced += 1
    assert reduced, "at least one placeholder is opaque"
    assert check_static_images(images, final) == []


def test_the_check_mode_reports_a_png_with_a_damaged_chunk(tmp_path):
    from render import check_static_images

    images = tmp_path / "img"
    final = tmp_path / "final"
    final.mkdir()
    write_static_images(images)
    data = bytearray((images / "key.png").read_bytes())
    at = data.index(b"IDAT")
    length = int.from_bytes(data[at - 4 : at], "big")
    data[at + 4 + length] ^= 0xFF  # the chunk's CRC: the pixels still decode, but the file is damaged
    (images / "key.png").write_bytes(bytes(data))
    assert check_static_images(images, final) == [("key.png", "different")]


def test_a_chosen_svg_is_found_whatever_the_case_of_its_extension(tmp_path):
    from render import check_static_images

    images = tmp_path / "img"
    final = tmp_path / "final"
    final.mkdir()
    write_static_images(images)
    solid(images / "key.png", (255, 0, 0, 255))  # the chosen icon, exported from final/key.SVG
    (final / "key.SVG").write_text("<svg/>")
    assert check_static_images(images, final) == []
