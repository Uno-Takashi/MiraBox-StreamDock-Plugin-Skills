# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-25

### Added

- The Python template ships `scripts/licenses.py`, which writes the full licence texts of everything a PyInstaller
  build bundles (`THIRD_PARTY_LICENSES-<platform>.txt`) from PyInstaller's tables of contents: the installed
  distributions' licence files, Python's own and CPython-incorporated texts, the libraries uv's Python builds link
  in and the Visual C++ run-time terms (the upstream texts in `packaging/licenses/`), and the PyInstaller
  bootloader. It fails, naming each entry, when something bundled has no text. Its pytest suite builds fixture tables
  of contents in a temporary folder, so it needs no PyInstaller build and none of the plugin's dependencies; plugin
  projects adapt three settings instead of copying a sibling plugin's script and tests.
- `assets/release.yml` runs it after each build and puts `THIRD_PARTY_LICENSES.txt` (both binaries' texts) into
  the zip; steps 6, 14, 15 and 17 and the README and development templates describe it.

### Changed

- The template's `main.spec` excludes setuptools, `pkg_resources` and `_distutils_hack`, and drops the Universal C
  run-time from Windows builds.
- The template's `THIRD_PARTY_NOTICES.md` lists what the binary bundles and points to the generated licence texts
  instead of asking for them to be pasted in by hand.
- The template's `pyproject.toml` asks for uv's own Python 3.12 (`requires-python = ">=3.12,<3.13"`,
  `python-preference = "only-managed"`), the Python that `scripts/licenses.py` has the texts for. Before, a CI runner's
  system Python could build the binary.

### Fixed

- The Python plugin template passes `ruff check .` and `ruff format --check .` (ruff 0.17.8, default rules), so a
  project that copies it starts with green lint in CI:
  - `pyproject.toml` sets `line-length = 120`, as the verified plugins do, and still keeps ruff out of `.specify/`;
  - the catch-all `except Exception` blocks that keep the plugin running (the poller, worker threads, the knob
    writer, confirming reads, sending to Stream Dock) are marked `# noqa: BLE001` with the reason;
  - `key_icon` declares its return type, and the end-to-end test starts the plugin with asyncio's subprocess, so
    waiting for it no longer blocks the fake Stream Dock's event loop;
  - `npm test` runs ruff on a copy of the template, pinned like the template's other test dependencies.
- `svg-tools.mjs sheet` writes the paths in `labels.json` relative to that file, or only the name of a file far from
  it. Sources given as absolute paths used to be written as they were, which put the user's home folder into sheets
  committed to a plugin's repository.

## [0.1.0] - 2026-12-23

First version. Unofficial and community-made: not affiliated with, endorsed by or supported by MiraBox.

### Added

- The `building-streamdock-integrations` skill: an 18-step workflow for MiraBox Stream Dock plugins whose keys and
  knobs connect to other services. It runs from the spec and a feasibility check (several sources and clients,
  official versus undocumented data, credentials, elevation) through icon and control-bar design choices, the plan
  and tasks, the manifest, the WebSocket protocol, service clients (including read-only system metrics), keys,
  knobs, the property inspector, images, tests against fakes, packaging and release, to the plugin's
  documentation, a written test procedure for every platform that could not be tried, and a final report.
- Plugin documents kept the GitHub Spec Kit way (based on Spec Kit 1.5.1):
  - the safety rules, test bar, layers and constraints go in the constitution (`.specify/memory/constitution.md`);
  - each feature's spec, research (the feasibility check and its go / no-go), design rounds, plan, data model,
    contracts, quickstart and tasks go in `specs/<NNN-name>/`;
  - README, CHANGELOG, AGENTS.md, the development guide and the platform test procedures stay at the repository
    root.
- How the workflow uses Spec Kit:
  - step 1 sets up Spec Kit (installed only after asking, at an exact version, or the same layout by hand) and
    writes the constitution and the spec;
  - step 5 runs Spec Kit's plan, checklist, tasks and analyze; steps 6 to 17 work through `tasks.md`; step 17
    runs `speckit-converge`; the report links the Spec Kit documents;
  - an initialised project is recognised by `.specify/init-options.json` (an older recorded `speckit_version`
    counts as an older Spec Kit);
  - before every Spec Kit command except constitution and specify, the git-ignored `.specify/feature.json` is
    made to name the feature folder and checked with `check-prerequisites --json --paths-only`;
  - defects and code-only fixes update the existing feature folder and run analyze before the code changes; new
    behaviour gets a new folder;
  - at most three `[NEEDS CLARIFICATION]` markers and five `speckit-clarify` questions per run; sections that do
    not apply are removed; tasks cite `data-model.md Entity.field`; the Sync Impact Report and the
    `speckit-analyze` results go in the commit message.
- One credentials rule everywhere: developers and agents never open, print or copy credentials files or token
  stores while building or testing. A run-time feature that reads another app's token store needs the research,
  the constitution and the user's opt-in. Writes to real devices and cloud services need the user present and
  agreeing.
- References for the protocol, the manifest (including the `ApplicationsToMonitor` limits), hardware notes
  (verified on a real device, CI only, or upstream), subagent briefs and Spec Kit (`references/spec-kit.md`:
  version, install with consent, `specify init`, commands per agent, layout, the layout by hand).
- Document templates: the Stream Dock parts of `spec.md`, `plan.md`, `research.md`, `design.md` and
  `contracts/<service>.md`; the constitution, `data-model.md`, `contracts/streamdock.md` and `quickstart.md`; the
  README, AGENTS.md, development guide, platform test procedure and report.
- Code templates:
  - a manifest;
  - a Python plugin:
    - runtime, actions with coalesced knob writes, confirmed toggles and the user's chosen key icons drawn under
      the value;
    - a service port with an HTTP adapter and a fake, and credentials only from places the user configured
      (UTF-8 with or without a byte-order mark);
    - a Pillow renderer that never overwrites existing images and can check its placeholders in CI;
    - a PyInstaller spec, unit and end-to-end tests, a .gitignore and the third-party notices of the SDK-derived
      runtime; ruff leaves `.specify/` alone;
  - a dependency-free property inspector;
  - a release workflow that runs the fake Stream Dock check on Node.js 26.
- Scripts (Node.js 24 or later):
  - `check-plugin.mjs` checks the manifest and the plugin folder;
  - `fake-streamdock.mjs` runs an end-to-end check against a fake Stream Dock;
  - `svg-tools.mjs`: icon lint, colour treatments (`treat --name` sets the output names), control-bar and
    key-face mockups, and preview sheets with wrapping titles. It also renders PNGs with an optional renderer, or
    with an installed Chrome, Chromium or Edge in headless mode (`--browser`; the browser's background networking
    is off, and blank or unloadable pictures are errors). Finally it exports the chosen icons at the manifest's
    sizes.
- Design steps:
  - `<family>-<subject>[-<state>].svg` icon names;
  - one states file and sheet per kind of knob segment;
  - states for devices the plugin writes to (wait, armed, error, unsupported) and for expired logins;
  - pictures added after the design picks stay "proposed" until the user approves them;
  - a redrawn Pillow icon is checked against its SVG.
- Lessons from building three plugins with the skill:
  - finding an app's process with psutil;
  - theme effects as theme keys;
  - picture byte comparisons on one operating system;
  - scripts that touch the local machine only with an explicit flag;
  - the suite run once where the real service is installed;
  - UTF-8 output and `Path.home()` on Windows;
  - modules chosen at run time and certifi in PyInstaller builds, a smoke run with the real adapters,
    setuptools left out, and licence texts from PyInstaller's tables of contents;
  - pinned action SHAs in the template;
  - rerunning macOS jobs that never got a runner;
  - `speckit-converge` done by hand.
- Three ways to install:
  - the Claude Code plugin `mirabox-streamdock-plugin-skills-unofficial` (marketplace `uno-takashi`, with its
    directory listing icon);
  - the `skills` CLI;
  - the npm package `mirabox-streamdock-plugin-skills` (Node.js 24 or later). Its installer stages each attempt in
    its own folder inside the skills folder, rolls back a failed swap and never deletes a folder it had to keep.
- Evaluations (`evals/`), including the Spec Kit documents and a user who declines the install.
- Repository checks: `npm run check` holds `uv tool install` and `--with` packages to exact versions, one Spec Kit
  version throughout, and SKILL.md frontmatter that YAML parsers read as written.
- CI on Linux, macOS and Windows with Node.js 24 and 26, a Dev Container with locked features, and runbooks for
  maintenance and releases.

[Unreleased]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/releases/tag/v0.1.0
