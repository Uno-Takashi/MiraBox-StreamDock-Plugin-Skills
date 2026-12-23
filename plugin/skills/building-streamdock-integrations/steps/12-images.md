# Step 12: Images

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
  charging, muted, offline, pending) come from the theme. A theme's effects are keys of the theme too, read by
  the drawing code, not `if theme == ...` branches: for example `"value_follows_state": True` (the value drawn in
  the state's colour) or `"glow": 6` (a soft halo of that radius). Draw a glow on a separate transparent layer,
  blur it with `ImageFilter.GaussianBlur` (radius times the supersampling factor), lay it on the background with
  `Image.alpha_composite`, then draw the sharp shapes over it. Show the same effects in the mockups (step 4): an
  on / off effect is a theme `"flags"` entry that switches a `{{#flag}}...{{/flag}}` section of the template (a
  glow there is an SVG filter), and a value such as a colour must be defined in every theme, or `mockup` stops.

## Sending

- `setImage` with `{"target": 0, "image": "data:image/png;base64,..."}`.
- Resend the whole picture whenever anything on it changes (value, pending mark, battery, connection, settings,
  theme). Do not rely on a state parameter.
- Keep the last data URL per context and skip sending an identical one.
- Pictures from files (the chosen icons, icons per mode): cache them keyed on the path and the file's
  modification time (the template's `render.IconCache`); a path-only cache kept stale pictures until restart.
- PNG, not SVG, unless SVG was verified on the user's device (upstream: SVG Tiny 1.2, URL-encoded).

## Icons and generated assets

- Keys show the user's chosen icon at run time with the value drawn on top (step 9): the icon PNGs come from
  `design/final/` through `svg-tools.mjs export` (step 6) and are committed with their SVG sources. Re-export
  when an SVG changes.
- Pictures the plugin draws itself (placeholders, `docs/images/` screenshots for the README) come from a script.
  Commit them and make CI fail when they are out of date. The template's `render.py` never overwrites an existing
  image (so regenerating cannot replace the exported icons, and a plain regenerate-and-diff would never fail);
  its check mode draws everything into a temporary folder and compares only the placeholders that have no chosen
  SVG in `design/final/`:
  ```bash
  uv run --frozen python render.py <plugin>.sdPlugin/static/img --check --design-final design/final
  ```
  `--design-final` is required and must exist (an empty folder when no icon was chosen), so a wrong path cannot
  make the user's icons look like stale placeholders. It exits 1 and names each image: an out-of-date placeholder
  is refreshed by deleting it and running `render.py` again; if the named image is a chosen icon, its SVG is
  missing from `design/final/`: add it, never delete the icon. Screenshots in `docs/images/` can still use
  regenerate-and-diff.
- Run these byte comparisons (the placeholder check and the screenshot diff) on one operating system, the one
  that made the committed files: Pillow's text came out with different bytes on the Windows runner, so the
  verified plugins compare on Linux only.

## Test

Size of every picture per controller; every state and theme renders without errors; output is deterministic
(same view, same bytes); long values fit; identical views are not resent. The fake Stream Dock checks sizes end
to end:

```bash
PLUGIN_FAKE_SERVICE=1 node $SKILL_DIR/scripts/fake-streamdock.mjs --plugin-dir <plugin>.sdPlugin -- uv run --frozen python main.py
```

Done when sizes are right everywhere and identical images are not resent.
