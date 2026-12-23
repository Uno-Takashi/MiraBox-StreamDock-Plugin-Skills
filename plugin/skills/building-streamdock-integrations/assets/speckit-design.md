# Design: [plugin name]

<!-- specs/<NNN-name>/design.md: the icon, colour and control-bar rounds (steps 3 and 4) and the user's picks.
     Sheets live next to it in specs/<NNN-name>/design/; plan.md links this file; the state names are the
     states of data-model.md. -->

## Icons

Round 1 (monochrome, [YYYY-MM-DD]): [design/icons-round-1/sheet.png](design/icons-round-1/sheet.png)

| Label | Family | Description |
|---|---|---|
| A | [outline] | [open shapes, even strokes] |
| B | [filled] | |
| C | [rounded] | |

Chosen: **[C]**. Changes asked for: [the plug's cord from A].

Round 2 (colour, [YYYY-MM-DD]): [design/colour-round-1/sheet.png](design/colour-round-1/sheet.png)

| Label | Treatment | Colours |
|---|---|---|
| A | [flat] | [#34d399 on #111111] |
| B | [gradient] | [#34d399 to #22d3ee] |

Chosen: **[B]**. Off state: [same icon, #5a5a5a].

## Control bar

Mockups ([YYYY-MM-DD]): [design/control-bar-round-1/sheet.png](design/control-bar-round-1/sheet.png); states: normal, low, critical, charging,
muted, offline, pending, not configured.

| Layout | Description |
|---|---|
| [A] | [label top left, battery top right, value large, dots below] |

Chosen layout: **[A]**. Default theme: **mono** (white on black, like Stream Dock's built-in knobs).
Colour themes offered through the `theme` setting: [accent, status].

| State | mono | [status] |
|---|---|---|
| low | white | [#f5a623] |
| critical | white | [#ef4444] |
| charging | white bolt | [#34d399] |
| muted | value dimmed | [#ef4444] |
| pending | marker | [#60a5fa] |

## Later additions

Pictures needed after the picks above (an action the plan added later), in the chosen style. Remove the section
when there are none.

| Picture | Sheet | Status |
|---|---|---|
| [volume knob, layout A] | [design/volume-round-1/sheet.png](design/volume-round-1/sheet.png) | [proposed, waiting for the user / approved YYYY-MM-DD] |

## Regenerating

- Source SVGs (repository root): `design/icons/`, `design/colour/`, the chosen ones in `design/final/`;
  control-bar layouts and states: `design/control-bar-*.svg`, `design/states.json`
- PNGs for the plugin: [`svg-tools.mjs export --plugin-dir ... design/final`, with `--browser <browser>` (and
  `--work <Windows temporary folder>` from WSL) when the PNG renderer is not installed; or "drawn by `render.py`
  from the SVGs' shapes" when neither was available. Write paths as such placeholders: a path with the user's
  name must not land in the repository]
- Sheets: [command]
- Device pictures are rendered by [`render.py`]; screenshots for the README by [command].
