# MiraBox Stream Dock Plugin Skills (Unofficial)

An unofficial, community-made Claude Code plugin. It is not affiliated with, endorsed by or supported by
MiraBox; "MiraBox" and "Stream Dock" are used only to say which product the plugin helps you build for.

The plugin adds one skill, `building-streamdock-integrations`, that guides a coding agent through building a
MiraBox Stream Dock plugin whose keys, knobs and N4 Pro control-bar displays connect to other services: cloud
APIs, local apps, USB/HID devices and operating-system settings. It is based on plugins that ran on a real
device, and it marks what was verified there and what comes only from upstream documentation.

## Install

In Claude Code (2.1.275 or later):

```text
/plugin install mirabox-streamdock-plugin-skills-unofficial --marketplace Uno-Takashi/MiraBox-StreamDock-Plugin-Skills
```

Then describe the Stream Dock key or knob you want; the skill starts on its own, or run
`/mirabox-streamdock-plugin-skills-unofficial:building-streamdock-integrations`.

## What the skill does

The agent follows 18 steps, one file each, and asks you at every choice:

1. **Specify** the controls with [GitHub Spec Kit](https://github.com/github/spec-kit) (a constitution with the
   safety rules, a spec you confirm), then a **feasibility check** that ends in a go / no-go you approve.
2. **Icons**: monochrome SVG candidates on a preview sheet, you pick, then colour treatments, you pick again.
3. **Control bar**: white-on-black by default (like Stream Dock's own knobs), colour themes as an option,
   every state shown side by side before anything is implemented.
4. A plan, a data model, contracts and a task list you approve, then the build: manifest, WebSocket runtime,
   service client, keys, knobs, property inspector, images.
5. Tests that never touch your real account or device, an end-to-end run against a fake Stream Dock,
   packaging per operating system and a release pipeline.
6. Documentation in your plugin's repository, kept the Spec Kit way (the constitution in `.specify/`, the
   feature's spec, research, design, plan, contracts and tasks in `specs/`) plus the README, development notes,
   AGENTS.md and changelog, and a final report in your language, with every claim checked.

Example prompt: "Make a Stream Dock knob that shows my Hue living-room brightness and changes it when I turn it."

## What it runs, reads and fetches

The skill's scripts are readable Node.js files (Node.js 24 or later, standard library only):

- `check-plugin.mjs` reads a plugin folder and reports problems in its manifest and images.
- `fake-streamdock.mjs` starts the plugin command you give it on your machine, listens on a random port on
  127.0.0.1 for that plugin's WebSocket connection, and checks what the plugin sends.
- `svg-tools.mjs` reads and writes SVG, HTML, JSON and PNG files in the folders you name. With `--browser <path>`
  it starts that browser (Chrome, Chromium or Edge, already installed) in headless mode to turn SVG into PNG: the
  only pages it opens are local files it wrote into a new folder (in the temporary folder, or in the folder
  `--work` names), with a throwaway profile and the browser's background networking off; the folder is removed
  afterwards.

The scripts themselves make no network requests, send no data anywhere, install nothing and read no credential
files. PNG rendering is optional: it uses the npm package `@resvg/resvg-js` at exactly version 2.6.2, and only if
you installed it yourself into the folder the scripts name (the skill asks you first; the repository README shows
the command), or a browser you already have (`--browser`). Without either the preview sheets are HTML and SVG.

What the workflow may download or fetch, each only after the agent asks you:

- **Web research**: the agent (or subagents it starts) reads the official documentation of the service, device
  or operating system and open-source projects about it, with the agent's own web tools.
- **Your plugin's Python environment**: in your plugin's repository, `uv lock` and `uv sync` download the
  template's dependencies from PyPI (websocket-client, Pillow; the development tools pytest, websockets,
  PyInstaller and ruff) into that project's `.venv`, and uv's own build of Python 3.12 (python-build-standalone, from
  Astral's download server or GitHub) if uv has not installed one yet.
- **A read-only probe of your device** on Windows may need the `hidapi` package in the host's Python.
- **GitHub Spec Kit** (optional): `uv tool install specify-cli==1.5.1` downloads the Specify CLI and its
  dependencies from PyPI and puts a `specify` command on your PATH. `specify init` then writes `.specify/` and
  the Spec Kit command skills (for Claude Code, `.claude/skills/speckit-*`) into your plugin's repository from
  files bundled in the package, without network access. If you decline, the agent writes the same document
  layout by hand.
- **The optional PNG renderer** above.

The skill tells the agent to ask before any action on a real service or device, before quitting Stream Dock
or copying into its plugins folder, and before tagging or publishing. The bundled templates (a Python plugin,
a property inspector, document templates) are starting points for your own Stream Dock plugin. The Python
template, when your plugin runs inside Stream Dock, reads its service address and token only from where you
configure them (environment variables, or a `credentials.env` file you create next to its executable), sends the
token only to that service as a Bearer header, and logs where they came from, never their values. Claude Code
runs that code only in your tests, which use fakes. The template's `scripts/licenses.py` runs in your plugin's
repository after a PyInstaller build: it reads the build's file lists and the licence files of the packages in that
environment and writes one text file for the release, without network access.

## Other ways to install

The same skill can also be installed for other coding agents, or without the plugin system, from the
repository linked below; its README lists the ways.

## Licence

MIT, see `LICENSE`. Source, issues and documentation: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills
