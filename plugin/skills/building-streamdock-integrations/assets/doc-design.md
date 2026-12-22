# Design decisions

## Icons

Round 1 (monochrome, [YYYY-MM-DD]): `docs/design/icons-round-1/sheet.png`

| Label | Family | Description |
|---|---|---|
| A | [outline] | [open shapes, even strokes] |
| B | [filled] | |
| C | [rounded] | |

Chosen: **[C]**. Changes asked for: [the plug's cord from A].

Round 2 (colour, [YYYY-MM-DD]): `docs/design/colour-round-1/sheet.png`

| Label | Treatment | Colours |
|---|---|---|
| A | [flat] | [#34d399 on #111111] |
| B | [gradient] | [#34d399 to #22d3ee] |

Chosen: **[B]**. Off state: [same icon, #5a5a5a].

## Control bar

Mockups ([YYYY-MM-DD]): `docs/design/control-bar-round-1/sheet.png`; states: normal, low, critical, charging,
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

## Regenerating

- Source SVGs: `design/icons/`; control-bar layouts and states: `design/control-bar-*.svg`, `design/states.json`
- PNGs for the plugin: [command]
- Sheets: [command]
- Device pictures are rendered by [`render.py`]; screenshots for the README by [command].
