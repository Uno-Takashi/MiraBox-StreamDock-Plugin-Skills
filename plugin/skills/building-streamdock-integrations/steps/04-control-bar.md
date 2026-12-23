# Step 4: Control-bar design - white by default, colour as an option

Goal: the layout of each knob's control-bar segment (176x112 on the N4 Pro), shown to the user in every state
as monochrome and coloured candidates side by side, chosen before the renderer is written.

## Contents

- Defaults
- 1. Choose what the segment shows
- 2. Make the candidates
- 3. Ask
- 4. Record and hand over

## Defaults

- **The default is white-only on black**, like Stream Dock's built-in knobs. Every verified plugin kept it.
- **Colour is opt-in**: offer it as a `theme` setting in the property inspector with `mono` as the default and
  one or more colour themes, never as a replacement for the default.
- Text sizes that read well on the device: label and status 14 to 15 px, the value about 30 px (shrink to fit
  down to about 20), captions and units 12 to 13 px. Draw ASCII placeholders (`--`, `----`): Pillow's built-in
  font lacks some glyphs.

## 1. Choose what the segment shows

Typical elements: a label (device or model name) top left, a status (battery gauge and percent, a bolt while
charging) top right, the value in large type with its unit or caption beside it, and position dots (one per
choice, the current one filled) or a level bar along the bottom.

List the states the data can be in, with realistic sample values. The starting `states.json` has these eight:

| `name` in states.json | Meaning | Example (headset) | Mono | Colour themes |
|---|---|---|---|---|
| `normal` | everything fine | 62 %, volume 40 | white | accent on the value or gauge |
| `low` | battery low | battery 15 % | white | amber |
| `critical` | battery almost empty | battery 4 % | white | red |
| `charging` | charging | bolt + 48 % | white bolt | green bolt and gauge |
| `muted` | muted or off | volume 40, muted | value dimmed, a "MUTED" caption | red caption |
| `offline` | offline or asleep | last value kept, `--` when nothing was read | dimmed | grey |
| `pending` | a change not yet confirmed | value shown at once | a small marker | accent marker |
| `setup` | not configured | "SET UP" | dimmed value, caption | amber caption |

These eight suit a device that is mostly read. Add the states the device or service really has; a device the
plugin writes to needed these as well:

| State | Meaning | Mono | Colour themes |
|---|---|---|---|
| `wait` | a write in flight, or a cooldown or rate limit holding the next one (a save allowed once per 10 s) | value kept, a small marker | accent marker |
| `armed` | a risky write waits for a second press to confirm | a caption ("PRESS AGAIN") | amber caption |
| `error` | the last read or write failed; the last good value is kept | value dimmed, a caption | red caption |
| `unsupported` | a model or firmware the plugin does not know: reads only, no writes | a caption | grey |
| `expired` | a cloud service's token or login stopped working | a caption, as `setup` | amber caption |

## 2. Make the candidates

1. Use `design/control-bar-a.svg` (layout A, 176x112, with `{{placeholders}}`) and `design/states.json` from
   step 3's `svg-tools.mjs init design` (run it now if you skipped step 3). For each further layout (2 to 4 in
   all), copy the file to `design/control-bar-b.svg`, ... and change the arrangement. In `states.json` replace the
   sample values with the real service's; in layout A, `gauge` is the battery fill width in pixels (0 to 21) and
   `level` the bar width in pixels (0 to 140), not percentages.
2. Render every layout x theme x state into one folder, then a sheet with one column per theme, so each row is one
   state in mono and colour side by side (the `mockup` command prints the matching `sheet` command):
   ```bash
   node $SKILL_DIR/scripts/svg-tools.mjs mockup design/control-bar-a.svg --states design/states.json --out design/knob/mockups
   node $SKILL_DIR/scripts/svg-tools.mjs sheet --size knob --columns 3 --png --title "Control bar round 1" --out specs/001-light/design/control-bar-round-1 design/knob/mockups
   ```
   Run `mockup` once per layout file into the same folder (file names start with the layout's name, so each
   layout's rows stay together). `--columns` is the number of themes in `states.json` (three in the starting
   file). Without the PNG renderer the sheet command writes the HTML and SVG and exits 3; add `--browser` to
   render the PNG with an installed browser (see step 3, "PNG renderer").
3. Look at the PNG: values fit, nothing is clipped, low and charging are tellable at a glance, the mono column
   still works without colour. If there is no PNG (no renderer and no browser), say you could not look and ask
   the user to open `sheet.html`.

More than one kind of segment, and key faces:

- A plugin whose knobs show different kinds of segments (a wallpaper browser, a queue, a heatmap) gets one
  states file and one sheet per kind: `design/states-browser.json` with `design/control-bar-browser-a.svg`,
  `...-b.svg`, and its own `mockup` folder and sheet. The eight starting states are a battery-style example:
  replace them with each kind's real states.
- Keys that draw a face (a value, a preview, a number in a corner) get mockups the same way: a 144x144 template
  with `{{placeholders}}`, `mockup` into `design/key/mockups`, then `sheet --size key` (the `mockup` command
  prints the size to use).

What templates can and cannot do:

- Values are inserted as text and XML-escaped, so `states.json` cannot carry markup. Draw picture previews and
  per-state icons in the template inside a flagged section (`{{#preview}}...{{/preview}}`) and switch it on
  with the state's `"flags"`. An effect that belongs to a theme (a glow, a gradient) goes in a section switched
  by the theme's own `"flags"`, or in a theme value used in an attribute. A caption colour other than the
  state's tone is a theme value of its own (`"caption": "#9aa0a6"`, used as `{{caption}}`).
- SVG text collapses repeated spaces: place separate parts with their own `<text>` element or `x`.
- Sheet titles wrap at the sheet's width (about 32 characters per line on a three-column knob sheet): keep them
  short.

## 3. Ask

Ask two things (`AskUserQuestion`): which layout, and which colour themes to offer besides `mono`
(multi-select, "none" allowed). Iterate until chosen.

## 4. Record and hand over

Add the control-bar part to `specs/<NNN-name>/design.md` ([../assets/speckit-design.md](../assets/speckit-design.md)): sheets,
layouts and themes shown, the choice, the state colours. Step 12 implements the renderer to match the chosen
mockup and step 11 adds the `theme` setting; keep the theme names identical in the renderer (the template's
`render.py` has `mono`, `status` and `accent`) and in the property inspector's select.

The control-bar states shown here are the states of `data-model.md` (step 5): keep the names identical.

A segment needed after the user's picks (an action the plan adds later) gets mockups in the chosen layout's style
and a sheet of its own. Until the user approves it, `design.md` lists it under "Later additions" as proposed, and
the report says so.

Done when the user chose a layout and themes and `specs/<NNN-name>/design.md` records it.
