# MiraBox Stream Dock Plugin Skills

[![CI](https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/actions/workflows/ci.yml/badge.svg)](https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/mirabox-streamdock-plugin-skills)](https://www.npmjs.com/package/mirabox-streamdock-plugin-skills)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Agent skills that teach a coding agent (Claude Code first, other agents too) to build MiraBox Stream Dock plugins
whose keys, knobs and N4 Pro control-bar displays connect to other services: cloud APIs, local apps, USB/HID
devices and operating-system settings.

Unofficial and community-made: not affiliated with, endorsed by or supported by MiraBox. For MiraBox's own
Node.js-oriented skill, see [MiraboxSpace/StreamDock-Plugin-Builder](https://github.com/MiraboxSpace/StreamDock-Plugin-Builder).

## Install

Pick one. All three install the same skill, `building-streamdock-integrations`.

**Claude Code plugin** (Claude Code 2.1.275 or later for the one-step form):

```text
/plugin install mirabox-streamdock-plugin-skills-unofficial --marketplace Uno-Takashi/MiraBox-StreamDock-Plugin-Skills
```

or, in two steps:

```text
/plugin marketplace add Uno-Takashi/MiraBox-StreamDock-Plugin-Skills
/plugin install mirabox-streamdock-plugin-skills-unofficial@uno-takashi
```

**The `skills` CLI** (Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot and many other agents; needs Node.js
22.20 or later):

```bash
npx skills add Uno-Takashi/MiraBox-StreamDock-Plugin-Skills
```

**This repository's npm package** (Node.js 24 or later, no dependencies):

```bash
npx mirabox-streamdock-plugin-skills install              # ~/.claude/skills (or $CLAUDE_CONFIG_DIR/skills)
npx mirabox-streamdock-plugin-skills install --project    # ./.claude/skills
npx mirabox-streamdock-plugin-skills install --agent agents   # ~/.agents/skills (Codex and others)
npx mirabox-streamdock-plugin-skills list
npx mirabox-streamdock-plugin-skills uninstall
```

`--dir <path>` installs anywhere, `--dry-run` shows what would change, `--force` replaces a folder of the same
name that the package did not install. Start a new agent session afterwards.

**Optional PNG renderer.** The skill's preview sheets are HTML and SVG; for PNG sheets and device PNGs rendered
from SVG, install `@resvg/resvg-js` 2.6.2 once into the folder the scripts look in (the agent asks before it does
this):

```bash
npm install --prefix "${XDG_CACHE_HOME:-$HOME/.cache}/mirabox-streamdock-plugin-skills/resvg" --no-save --no-package-lock @resvg/resvg-js@2.6.2
```

On Windows the folder is `%LOCALAPPDATA%\mirabox-streamdock-plugin-skills\resvg`; any other folder works when
`SVG_TOOLS_RESVG_DIR` names it. Without it, the scripts can use a Chrome, Chromium or Edge you already have
instead (`--browser <path>`): headless, on local pages only, with a throwaway profile and background networking
off.

## What the skill covers

A short `SKILL.md` holds the workflow, a checklist, the ground rules and the gotchas; each step is its own file,
read when the agent reaches it:

| Step | |
|---|---|
| 1 Specify | GitHub Spec Kit in the plugin repository (installed only if the user agrees; otherwise the same layout by hand), a constitution with the safety rules, a spec of what each key and knob shows and does, confirmed by the user |
| 2 Feasibility | the interface and its sources, auth, limits, reach per OS, Stream Dock's controls, risks; a go / no-go the user approves, kept in `research.md` |
| 3 Icons | monochrome SVG candidates on a preview sheet, the user picks; colour treatments, the user picks again |
| 4 Control bar | white on black by default, colour themes as an option, every state side by side, the user picks |
| 5 Plan and tasks | plan, data model, contracts, quickstart and `tasks.md`; Spec Kit's analyze before any code; the user approves |
| 6 to 12 | scaffold, connect to Stream Dock, service client, keys, knobs, property inspector, images, worked through `tasks.md` |
| 13 | architecture and tests against fakes, end to end with a fake Stream Dock |
| 14, 15 | package per OS and install (with consent), release with checksums and provenance |
| 16 | debug on the device with the user |
| 17, 18 | the Spec Kit documents and the user documents brought up to date, and a final report in the user's language with every claim checked |

It comes with references (Spec Kit, protocol, manifest, what was verified on a real device versus
upstream-only, subagent briefs), templates (the Stream Dock parts of each Spec Kit document, the repository
documents, the report, a manifest, a Python plugin with tests, a property inspector, a release workflow) and
three scripts the agent runs as feedback loops: `check-plugin.mjs`, `fake-streamdock.mjs` and `svg-tools.mjs`.
The facts come from plugins that ran on MiraBox Stream Dock 3.10.206 with an N4 Pro E on Windows 11, and from
MiraboxSpace's SDK and documentation. The Spec Kit flow is based on Spec Kit 1.5.1 ([docs/spec-kit.md](docs/spec-kit.md)).

Example prompt:

> Make a Stream Dock plugin with a knob that shows my Philips Hue living-room brightness and changes it when I
> turn it, and a key that switches the lights. Check first whether it is possible.

## Repository layout

```
plugin/                       the Claude Code plugin (what the plugin directory scans)
  .claude-plugin/plugin.json
  README.md, LICENSE
  skills/building-streamdock-integrations/   the skill: SKILL.md, steps/, references/, assets/, scripts/
.claude-plugin/marketplace.json   the repository's marketplace (uno-takashi)
bin/, lib/                    the npm installer
scripts/                      repository checks (skill rules, plugin directory rules, package contents)
test/                         node:test suite (scripts, installer, the Python template, the checks)
evals/                        evaluation scenarios and trigger queries
docs/                         best practices with sources, publishing
.claude/skills/               maintenance and release runbooks for this repository (not distributed)
```

## Development

```bash
npm ci
npm run check        # skill and plugin-directory rules, links, versions
npm test             # Node 24+; the Python template's tests run when uv is installed
npm run pack:check   # the npm package holds only bin/, lib/ and plugin/skills/
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [docs/best-practices.md](docs/best-practices.md)
and [docs/publishing.md](docs/publishing.md).

## Licence

[MIT](LICENSE). "MiraBox" and "Stream Dock" are used only to say which product the skill helps you build for.
