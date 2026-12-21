---
name: building-streamdock-integrations
description: Builds MiraBox Stream Dock plugins whose keys, knobs (dials) and N4 Pro control-bar displays connect to other services - cloud APIs, local apps, USB/HID devices and operating-system settings. Runs a step-by-step workflow from planning and a feasibility check, through icon and control-bar design choices made with the user, the manifest, the WebSocket protocol, the service client, key and knob behaviour, the property inspector, images, tests against fakes, packaging and release, to the plugin's documentation and a final report, with templates and validation scripts. Use when the user wants to create, extend or debug a Stream Dock, StreamDock or MiraBox plugin, action, key, knob, dial or property inspector that talks to an API, an app, a device or a system setting, even if they only describe the button they want.
license: MIT
compatibility: The scripts need Node.js 18 or later and nothing else. PNG rendering of SVG is optional and needs @resvg/resvg-js, installed only with the user's agreement. The Python plugin template needs Python 3.12+ with websocket-client and Pillow.
metadata:
  version: "0.1.0"
  repository: "https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills"
---

# Building MiraBox Stream Dock integrations

A plugin is a folder `<plugin-id>.sdPlugin` holding `manifest.json`, images, a property inspector (HTML)
and an executable. MiraBox Stream Dock starts the executable with `-port`, `-pluginUUID`, `-registerEvent` and
`-info`; it connects to `ws://127.0.0.1:<port>`, registers, then gets one event stream for every placed key or
knob (a "context") and answers with `setImage`, `setTitle` and friends. Everything that talks to the outside
service runs off the WebSocket thread.

The skill folder is `${CLAUDE_SKILL_DIR}` (for agents other than Claude Code: the folder this file was read
from). Commands in this skill write it as `$SKILL_DIR`: replace it with that absolute path in every command,
because each shell call starts without the variable. Links between the skill's files are relative.

## Ground rules (apply to every step)

- **Never touch the real service or the real device from tests.** Tests use fakes, a simulator and local fake
  servers. The plugin reads its credentials from the environment first, so tests never read the user's secrets.
- **Ask before anything real.** Read-only probes of the user's account or device, writes to a real device,
  copying into Stream Dock's plugins folder, quitting Stream Dock, tagging and publishing: only with the user's
  consent, and writes to hardware only with the user present.
- **The user makes every user-facing choice** (the plan, go / no-go, icons, colours, control-bar layout,
  releases). Decide engineering details yourself and say why. In Claude Code ask with `AskUserQuestion` (about
  four options per question; for more candidates, ask for a sheet letter or name as free text).
- **Secrets** are never printed, logged, committed or put into images. Never open a credentials file you did
  not create: the plugin's `credentials.env` (or the file `PLUGIN_CREDENTIALS_FILE` names), any `.env`, or
  another app's token store.
- **Default stack**: Python 3.12, websocket-client, Pillow, PyInstaller, built per OS in CI. The plugins this
  skill is based on used it and ran on a real device on Windows; their macOS builds were made and smoke-tested by
  CI only. For a Node.js plugin use the official MiraboxSpace templates instead of `assets/python/` and keep the
  rest of this workflow.
- **Leave documentation, not only code**, and finish with a report whose every claim was checked.

## Workflow

Copy this checklist into your reply and tick it off as you go. Read each step's file when you reach it.

```
Stream Dock integration progress:
- [ ] 1 Plan: what each control shows and does
- [ ] 2 Feasibility check: go / no-go approved by the user, docs/feasibility.md
- [ ] 3 Icons: monochrome SVG candidates, user picks, colour treatments, user picks
- [ ] 4 Control-bar design: layouts x states, mono and colour side by side, user picks
- [ ] 5 Scaffold: plugin folder and manifest, check-plugin passes
- [ ] 6 Connect to Stream Dock: runtime registers, fake-streamdock run passes
- [ ] 7 Service client: port, adapter, credentials, timeouts, docs/protocol.md or docs/service.md
- [ ] 8 Keys
- [ ] 9 Knobs
- [ ] 10 Property inspector
- [ ] 11 Images: render the chosen designs, PNG data URLs, resend on change
- [ ] 12 Architecture and tests: layers, fakes, end-to-end with a fake Stream Dock
- [ ] 13 Package and install (with consent)
- [ ] 14 Release: CI per OS, one zip, checksums, provenance
- [ ] 15 Debug on the device with the user
- [ ] 16 Document: README, docs/, AGENTS.md, CHANGELOG, all checked against the code
- [ ] 17 Report to the user, in the user's language, every claim verified
```

| Step | Read | Done when |
|---|---|---|
| 1 | [steps/01-plan.md](steps/01-plan.md) | the user confirmed the plan |
| 2 | [steps/02-feasibility.md](steps/02-feasibility.md) | the user approved go (or chose to stop) |
| 3 | [steps/03-icons.md](steps/03-icons.md) | icons and colours chosen, chosen SVGs in `design/final/`, choice recorded |
| 4 | [steps/04-control-bar.md](steps/04-control-bar.md) | layout and themes chosen, choice recorded |
| 5 | [steps/05-scaffold.md](steps/05-scaffold.md) | chosen icons exported, `check-plugin.mjs` reports no errors |
| 6 | [steps/06-connect.md](steps/06-connect.md) | `fake-streamdock.mjs` sees register and images |
| 7 | [steps/07-service-client.md](steps/07-service-client.md) | client tested against a fake; requests documented |
| 8 | [steps/08-keys.md](steps/08-keys.md) | press behaviour tested |
| 9 | [steps/09-knobs.md](steps/09-knobs.md) | rotate and press behaviour tested |
| 10 | [steps/10-property-inspector.md](steps/10-property-inspector.md) | settings save and lists fill |
| 11 | [steps/11-images.md](steps/11-images.md) | sizes right, identical images not resent |
| 12 | [steps/12-architecture-and-tests.md](steps/12-architecture-and-tests.md) | all tests pass without hardware or network |
| 13 | [steps/13-package-and-install.md](steps/13-package-and-install.md) | binary smoke-tested; installed if the user agreed; a test procedure for each platform not tried |
| 14 | [steps/14-release.md](steps/14-release.md) | CI builds every OS; release only if the user asked |
| 15 | [steps/15-debug.md](steps/15-debug.md) | the user saw it work on the device |
| 16 | [steps/16-document.md](steps/16-document.md) | every document, the third-party notices included, exists and matches the code |
| 17 | [steps/17-report.md](steps/17-report.md) | report delivered, claims verified |

Small change to an existing plugin? Start at the step it touches, then do steps 12, 16 and 17.

## Feedback loops

Run the scripts, fix what they report, run them again until they pass. Each has `--help`.

- `node $SKILL_DIR/scripts/check-plugin.mjs <folder>.sdPlugin` checks the manifest, UUIDs, controllers,
  referenced files and image sizes. Add `--json` for machine-readable output.
- `node $SKILL_DIR/scripts/fake-streamdock.mjs --scenario <file.json> -- <plugin command>` starts the plugin
  against a fake Stream Dock, plays events, and checks registration and every `setImage` size.
- `node $SKILL_DIR/scripts/svg-tools.mjs <init|check|treat|mockup|sheet|png|export>` writes design templates,
  lints SVG icons, makes colour treatments and control-bar mockups, builds preview sheets, renders PNGs, and
  exports the chosen icons (`design/final/`) into the plugin folder at the manifest's sizes.

The scripts read and write local files only: no network requests, no installs. `fake-streamdock.mjs` runs the
plugin command you give it and listens on 127.0.0.1.

## Subagents

Hand independent work that returns a result to subagents, in parallel where possible: researching each API,
protocol or platform for the feasibility check, drawing icon candidates per action, rendering preview sheets,
writing tests against fakes, setting up CI and release, drafting documents, and an independent code review.
Keep with the main agent: every question to the user, every approval and consent, actions on real services or
devices, merging the pieces, and checking subagent results against the code. Brief templates:
[references/subagents.md](references/subagents.md).

## Gotchas (verified on a real device)

Verified with MiraBox Stream Dock 3.10.206 on Windows 11 and an N4 Pro E unless marked "upstream" (MiraboxSpace
documentation) or "CI only" (built and smoke-tested in CI, never tried on a Mac). Details and sources:
[references/hardware-notes.md](references/hardware-notes.md).

- Key images are 144x144. One knob's control-bar segment on the N4 Pro is 176x112.
- `willAppear` carries `payload.controller`: `"Keypad"` or `"Knob"`. Draw for the controller you got.
- Do not rely on a state in `setImage`: resend the whole picture whenever anything on it changes, and skip
  sending a picture identical to the last one.
- Stream Dock reads `manifest.json` only at start-up: new actions or manifest changes need a restart.
- Quit Stream Dock completely (it lives in the tray) before replacing the plugin binary; a polite `taskkill`
  may not stop it.
- PyInstaller cannot cross-build: Windows binaries on Windows, macOS binaries on macOS (PyInstaller documents
  it).
- A packaged Windows plugin has no console window; write logs to a file next to the executable.
- In a release zip the macOS binary needs mode 0755 (CI only).
- Plugin folders: `%APPDATA%\HotSpot\StreamDock\plugins\` (Windows),
  `~/Library/Application Support/HotSpot/StreamDock/plugins/` (macOS: upstream).
- Pillow's default font lacks some glyphs, such as the em dash: draw ASCII such as `--` instead.
- Cache static images by path and modification time, not path alone, or new pictures need a restart.
- In the MiraboxSpace property inspector library, assigning to `$settings` saves; deleting a key does not.
  Remove keys before the assignment that saves.
- Coalesce fast knob turns: keep only the last requested value while a write is in flight.
- One process owns a USB device. Two plugins sharing one dongle mixed up replies.
- WSL cannot see USB devices: probe hardware with the Windows host's Python.

## Reference files

- [references/protocol.md](references/protocol.md): every event and command with its JSON, verified or
  upstream-only. Read in steps 6 to 11.
- [references/manifest.md](references/manifest.md): manifest fields, controller values, image sizes. Read in
  step 5 and whenever `check-plugin.mjs` complains.
- [references/hardware-notes.md](references/hardware-notes.md): what was verified on which device, OS and
  version, what is upstream-only, and the sources.
- [references/subagents.md](references/subagents.md): what to delegate and brief templates.

## Templates

Copy and fill; do not leave placeholders. Code templates are tested in this skill's CI.

| Template | Use in step |
|---|---|
| [assets/integration-plan.md](assets/integration-plan.md) | 1 |
| [assets/doc-feasibility.md](assets/doc-feasibility.md) | 2 (becomes `docs/feasibility.md`) |
| [assets/doc-design.md](assets/doc-design.md) | 3, 4 (becomes `docs/design.md`) |
| `svg-tools.mjs init` (icon template, control-bar layout, states and themes) | 3, 4 |
| `assets/manifest.json` | 5 |
| `assets/python/` (runtime, actions, service port, renderer, PyInstaller spec, end-to-end test) | 5 to 13 |
| [assets/doc-protocol.md](assets/doc-protocol.md) | 7 (becomes `docs/protocol.md` or `docs/service.md`) |
| `assets/property-inspector/` (`index.html`, `pi.js`, `pi.css`) | 10 |
| `assets/release.yml` | 14 |
| [assets/doc-readme.md](assets/doc-readme.md) | 16 (becomes `README.md`) |
| [assets/doc-development.md](assets/doc-development.md) | 16 (becomes `docs/development.md`) |
| [assets/doc-agents.md](assets/doc-agents.md) | 16 (becomes `AGENTS.md`) |
| [assets/doc-changelog.md](assets/doc-changelog.md) | 16 (becomes `CHANGELOG.md`) |
| [assets/doc-testing-platform.md](assets/doc-testing-platform.md) | 13, 16 (becomes `docs/testing-<platform>.md` for each untested platform) |
| [assets/report.md](assets/report.md) | 17 |
