---
name: building-streamdock-integrations
description: Builds MiraBox Stream Dock plugins whose keys, knobs (dials) and N4 Pro control-bar displays connect to other services - cloud APIs, local apps, USB/HID devices and operating-system settings. Runs a step-by-step workflow that keeps the project's documents the GitHub Spec Kit way (constitution, spec, research, plan, contracts, tasks), from the spec and a feasibility check, through icon and control-bar design choices made with the user, the plan and tasks, the manifest, the WebSocket protocol, the service client, key and knob behaviour, the property inspector, images, tests against fakes, packaging and release, to the plugin's documentation and a final report, with templates and validation scripts. Use when the user wants to create, extend or debug a Stream Dock, StreamDock or MiraBox plugin, action, key, knob, dial or property inspector that talks to an API, an app, a device or a system setting, even if they only describe the button they want.
license: MIT
compatibility: The scripts need Node.js 24 or later and nothing else. PNG rendering of SVG is optional and needs @resvg/resvg-js, installed only with the user's agreement, or an installed Chrome, Chromium or Edge run headless. GitHub Spec Kit (specify-cli 1.5.1, needs uv and Python 3.11+) is optional and installed only with the user's agreement; without it the same document layout is written by hand. The Python plugin template needs uv, with uv's Python 3.12, websocket-client and Pillow.
metadata:
  version: "0.2.0"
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
- **Ask before anything real.** Read-only probes of the user's account or device, installing tools outside the
  project (Spec Kit, the PNG renderer), copying into Stream Dock's plugins folder, quitting Stream Dock, tagging
  and publishing: only with the user's consent. Writes to a real device or the real cloud service: only with
  the user present and agreeing.
- **The user makes every user-facing choice** (the spec, go / no-go, icons, colours, control-bar layout, the
  plan and tasks, releases). Decide engineering details yourself and say why. In Claude Code ask with `AskUserQuestion` (about
  four options per question; for more candidates, ask for a sheet letter or name as free text).
- **Secrets** are never printed, logged, committed or put into images. Developers and agents never open, print
  or copy any credentials file or token store while building or testing: the plugin's `credentials.env` (or the
  file `PLUGIN_CREDENTIALS_FILE` names), any `.env`, another app's token store. A plugin feature that reads
  another app's token store at run time (for example asking `gh` for its token) is allowed only if the research
  records it, the constitution names it, and the user explicitly opts in at run time.
- **Default stack**: Python 3.12, websocket-client, Pillow, PyInstaller, built per OS in CI. The plugins this
  skill is based on used it and ran on a real device on Windows; their macOS builds were made and smoke-tested by
  CI only. For a Node.js plugin use the official MiraboxSpace templates instead of `assets/python/` and keep the
  rest of this workflow.
- **Leave documentation the GitHub Spec Kit way**, not only code: the project's rules in
  `.specify/memory/constitution.md`, each feature's spec, research, design, plan, data model, contracts,
  quickstart and tasks in `specs/<NNN-name>/`, user documents at the repository root. Installing Spec Kit is an
  outside install: ask first; without it, write the same layout by hand
  ([references/spec-kit.md](references/spec-kit.md)). Finish with a report whose every claim was checked.

## Workflow

Copy this checklist into your reply and tick it off as you go. Read each step's file when you reach it.

```
Stream Dock integration progress:
- [ ] 1 Specify: Spec Kit (asked first) or the layout by hand, constitution with the safety rules, spec.md confirmed
- [ ] 2 Feasibility check: go / no-go approved by the user, in research.md
- [ ] 3 Icons: monochrome SVG candidates, user picks, colour treatments, user picks, in design.md
- [ ] 4 Control-bar design: layouts x states, mono and colour side by side, user picks, in design.md
- [ ] 5 Plan and tasks: plan, data model, contracts, quickstart, tasks.md; analyze clean; user approved
- [ ] 6 Scaffold: plugin folder and manifest, check-plugin passes
- [ ] 7 Connect to Stream Dock: runtime registers, fake-streamdock run passes
- [ ] 8 Service client: port, adapter, credentials, timeouts, the service contract exact
- [ ] 9 Keys
- [ ] 10 Knobs
- [ ] 11 Property inspector
- [ ] 12 Images: render the chosen designs, PNG data URLs, resend on change
- [ ] 13 Architecture and tests: layers, fakes, end-to-end with a fake Stream Dock
- [ ] 14 Package and install (with consent)
- [ ] 15 Release: CI per OS, one zip, checksums, provenance
- [ ] 16 Debug on the device with the user
- [ ] 17 Document: Spec Kit files current, converge, README, docs/, AGENTS.md, CHANGELOG, all checked against the code
- [ ] 18 Report to the user, in the user's language, every claim verified
```

| Step | Read | Done when |
|---|---|---|
| 1 | [steps/01-specify.md](steps/01-specify.md) | the constitution holds the safety rules; the user confirmed `spec.md` |
| 2 | [steps/02-feasibility.md](steps/02-feasibility.md) | the user approved go (or chose to stop); `research.md` records it |
| 3 | [steps/03-icons.md](steps/03-icons.md) | icons and colours chosen, chosen SVGs in `design/final/`, recorded in `design.md` |
| 4 | [steps/04-control-bar.md](steps/04-control-bar.md) | layout and themes chosen, recorded in `design.md` |
| 5 | [steps/05-plan-and-tasks.md](steps/05-plan-and-tasks.md) | plan, data model, contracts, quickstart and tasks approved; analyze clean |
| 6 | [steps/06-scaffold.md](steps/06-scaffold.md) | chosen icons exported, `check-plugin.mjs` reports no errors |
| 7 | [steps/07-connect.md](steps/07-connect.md) | `fake-streamdock.mjs` sees register and images |
| 8 | [steps/08-service-client.md](steps/08-service-client.md) | client tested against a fake; every request in the contract |
| 9 | [steps/09-keys.md](steps/09-keys.md) | press behaviour tested |
| 10 | [steps/10-knobs.md](steps/10-knobs.md) | rotate and press behaviour tested |
| 11 | [steps/11-property-inspector.md](steps/11-property-inspector.md) | settings save and lists fill |
| 12 | [steps/12-images.md](steps/12-images.md) | sizes right, identical images not resent |
| 13 | [steps/13-architecture-and-tests.md](steps/13-architecture-and-tests.md) | all tests pass without hardware or network |
| 14 | [steps/14-package-and-install.md](steps/14-package-and-install.md) | binary smoke-tested; installed if the user agreed; a test procedure for each platform not tried |
| 15 | [steps/15-release.md](steps/15-release.md) | CI builds every OS; release only if the user asked |
| 16 | [steps/16-debug.md](steps/16-debug.md) | the user saw it work on the device |
| 17 | [steps/17-document.md](steps/17-document.md) | Spec Kit files and root documents match the code; converge reports converged |
| 18 | [steps/18-report.md](steps/18-report.md) | report delivered, claims verified, the Spec Kit documents linked |

Steps 6 to 17 work through `tasks.md` phase by phase and tick each task (step 5 maps the phases to the steps).
A new or changed behaviour for an existing plugin is a new feature folder: steps 1 and 5 (with step 2 if the
interface changes, 3 or 4 if the look changes), the steps its tasks touch, then 13, 17 and 18. A defect against
the agreed spec, or a code-only fix, needs no new folder: point `.specify/feature.json` at the feature folder
whose spec it fixes ([references/spec-kit.md](references/spec-kit.md), "The active feature"), update its affected
files (contract, research, tasks), run `speckit-analyze`, then work from the step the fix touches and finish
with steps 13, 17 and 18.

## Feedback loops

Run the scripts, fix what they report, run them again until they pass. Each has `--help`.

- `node $SKILL_DIR/scripts/check-plugin.mjs <folder>.sdPlugin` checks the manifest, UUIDs, controllers,
  referenced files and image sizes. Add `--json` for machine-readable output.
- `node $SKILL_DIR/scripts/fake-streamdock.mjs --scenario <file.json> -- <plugin command>` starts the plugin
  against a fake Stream Dock, plays events, and checks registration and every `setImage` size.
- `node $SKILL_DIR/scripts/svg-tools.mjs <init|check|treat|mockup|sheet|png|export>` writes design templates,
  lints SVG icons, makes colour treatments and control-bar mockups, builds preview sheets, renders PNGs, and
  exports the chosen icons (`design/final/`) into the plugin folder at the manifest's sizes.

The scripts read and write local files only: no network requests, no installs. `fake-streamdock.mjs` runs your plugin
and listens on 127.0.0.1; `svg-tools.mjs --browser` runs your browser headless on local pages, background traffic off.

## Subagents

Hand independent work that returns a result to subagents, in parallel where possible: researching each API,
protocol or platform for the feasibility check, drawing icon candidates per action, rendering preview sheets,
writing tests against fakes, setting up CI and release, drafting documents, and an independent code review.
Keep with the main agent: every question to the user, every approval and consent, the Spec Kit commands (each
ends in a user review), actions on real services or devices, merging the pieces, and checking subagent results
against the code. Brief templates:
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
- `ApplicationsToMonitor` is a fixed manifest list that reports only start and quit (upstream): for a
  user-edited list or "the app in front", the plugin watches the foreground app itself.
- WSL cannot see USB devices: probe hardware with the Windows host's Python.

## Reference files

- [references/spec-kit.md](references/spec-kit.md): the Spec Kit version the skill is based on, how to detect,
  install (with consent) and initialise it, the active feature in a fresh checkout, its commands, the folder
  layout, and the layout by hand. Read in steps 1, 5 and 17, and before any Spec Kit command when
  `.specify/feature.json` is missing or names another feature.
- [references/protocol.md](references/protocol.md): every event and command with its JSON, verified or
  upstream-only. Read in steps 7 to 12.
- [references/manifest.md](references/manifest.md): manifest fields, controller values, image sizes. Read in
  step 6 and whenever `check-plugin.mjs` complains.
- [references/hardware-notes.md](references/hardware-notes.md): what was verified on which device, OS and
  version, what is upstream-only, and the sources.
- [references/subagents.md](references/subagents.md): what to delegate and brief templates.

## Templates

Copy and fill; do not leave placeholders. Code templates are tested in this skill's CI. The Spec Kit templates
add the Stream Dock parts to Spec Kit's own documents; they do not replace Spec Kit's templates.

| Template | Use in step |
|---|---|
| [assets/speckit-constitution.md](assets/speckit-constitution.md) | 1 (`.specify/memory/constitution.md`) |
| [assets/speckit-spec.md](assets/speckit-spec.md) | 1 (`spec.md`) |
| [assets/speckit-research.md](assets/speckit-research.md) | 2, 5 (`research.md`) |
| [assets/speckit-design.md](assets/speckit-design.md) | 3, 4 (`design.md`, sheets in `design/` beside it) |
| `svg-tools.mjs init` (icon template, control-bar layout, states and themes) | 3, 4 |
| [assets/speckit-plan.md](assets/speckit-plan.md) | 5 (`plan.md`) |
| [assets/speckit-data-model.md](assets/speckit-data-model.md) | 5 (`data-model.md`) |
| [assets/speckit-contract-streamdock.md](assets/speckit-contract-streamdock.md) | 5 (`contracts/streamdock.md`) |
| [assets/speckit-contract-service.md](assets/speckit-contract-service.md) | 5, 8 (`contracts/<service>.md`) |
| [assets/speckit-quickstart.md](assets/speckit-quickstart.md) | 5 (`quickstart.md`) |
| `assets/manifest.json` | 6 |
| `assets/python/` (runtime, actions, service port, renderer, PyInstaller spec, licence script, end-to-end test) | 6 to 14 |
| `assets/property-inspector/` (`index.html`, `pi.js`, `pi.css`) | 11 |
| `assets/release.yml` | 15 |
| [assets/doc-readme.md](assets/doc-readme.md) | 17 (`README.md`) |
| [assets/doc-development.md](assets/doc-development.md) | 17 (`docs/development.md`) |
| [assets/doc-agents.md](assets/doc-agents.md) | 17 (`AGENTS.md`) |
| [assets/doc-changelog.md](assets/doc-changelog.md) | 17 (`CHANGELOG.md`) |
| [assets/doc-testing-platform.md](assets/doc-testing-platform.md) | 14, 17 (`docs/testing-<platform>.md` for each untested platform) |
| [assets/report.md](assets/report.md) | 18 |
