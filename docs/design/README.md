# Design decisions

## Claude plugin directory listing icon

The directory reads `plugin/.claude-plugin/icon.png` once, when the plugin is first saved or submitted: a square
PNG of 512 to 2048 px. MiraBox's logo is not used (the plugin is unofficial).

The icon was made with this repository's own skill, following
[step 3](../../plugin/skills/building-streamdock-integrations/steps/03-icons.md): monochrome SVG candidates first,
colour treatments second, the user choosing at each stage. Sources are in [`design/listing-icon/`](../../design/listing-icon/).

| Round | Sheet | Shown | Chosen |
|---|---|---|---|
| 1, shape (monochrome) | [listing-icon-round-1](listing-icon-round-1/sheet.png) | A device (keys and a knob), B dial with a spark, C key with a plug, D device with a pencil, E knob linked to a cloud, a device and a setting | **A** device |
| 2, colour | [listing-icon-round-2](listing-icon-round-2/sheet.png) | A in six treatments (duotone, flat, gradient, mono, neon, pastel), each with cyan + violet and with amber + pink | **C** gradient, cyan `#22d3ee` to violet `#a78bfa` on `#111418` |

Export: `design/listing-icon/colour-1-cyan-violet/a-device-gradient.svg` rendered at 1024x1024. The optional
renderer of `svg-tools.mjs` (`@resvg/resvg-js`) was not installed; the sheets and the icon were rendered with a
headless browser from the HTML / SVG files the tool wrote.
