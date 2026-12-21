# Step 11: Images

Goal: pictures rendered at the right size from a plain view model, matching the designs chosen in steps 3 and
4, sent as PNG data URLs, resent on change and never resent when identical.

## Rendering

- Sizes: 144x144 for `Keypad`, 176x112 for one N4 Pro knob segment; prefer `payload.width` / `payload.height`
  when Stream Dock sends them.
- Draw with Pillow at 4x and scale down with `Image.LANCZOS` for smooth edges (the template's `render.py`).
  Use opaque colours on an opaque background: `ImageDraw` replaces pixels instead of blending, so a
  translucent grey punches see-through holes.
- Text: `ImageFont.load_default(size=...)` works without system fonts (Pillow 10.1 or later) but lacks some
  glyphs; draw ASCII (`--` instead of an em dash). Shrink long values to fit, then cut with `...`.
- The renderer takes a plain view model (strings and numbers: label, value, unit, percent, charging, pending,
  theme) and knows nothing about the service. That keeps it testable and lets the design change alone.
- Themes: `mono` (white on black, the default) plus the colour themes the user chose; state colours (low,
  charging, muted, offline, pending) come from the theme.

## Sending

- `setImage` with `{"target": 0, "image": "data:image/png;base64,..."}`.
- Resend the whole picture whenever anything on it changes (value, pending mark, battery, connection, settings,
  theme). Do not rely on a state parameter.
- Keep the last data URL per context and skip sending an identical one.
- Static pictures from files (icons per mode): cache the data URL keyed on the path and the file's
  modification time; a path-only cache kept stale pictures until restart.
- PNG, not SVG, unless SVG was verified on the user's device (upstream: SVG Tiny 1.2, URL-encoded).

## Generated assets

Keep a script that writes the default pictures into `<plugin>.sdPlugin/static/img` (manifest state images,
icons) and the screenshots in `docs/images/` for the README. Commit the PNGs and make CI fail when they are not
up to date (regenerate, then `git diff --exit-code`).

## Test

Size of every picture per controller; every state and theme renders without errors; output is deterministic
(same view, same bytes); long values fit; identical views are not resent. The fake Stream Dock checks sizes end
to end:

```bash
PLUGIN_FAKE_SERVICE=1 node $SKILL_DIR/scripts/fake-streamdock.mjs --plugin-dir <plugin>.sdPlugin -- uv run --frozen python main.py
```

Done when sizes are right everywhere and identical images are not resent.
