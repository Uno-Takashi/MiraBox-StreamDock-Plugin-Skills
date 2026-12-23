# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The npm installer and the skill's scripts need Node.js 24 or later (was 18, which reached its end of life in
  April 2025); CI tests the installer on Node.js 24 and 26.
- The skill leaves a plugin project's documents the GitHub Spec Kit way (based on Spec Kit 1.5.1): the safety
  rules, test bar, layers and constraints in the constitution (`.specify/memory/constitution.md`), and each
  feature's spec, research (the feasibility check and its go / no-go), design rounds, plan, data model,
  contracts, quickstart and tasks in `specs/<NNN-name>/`. README, CHANGELOG, AGENTS.md, the development guide
  and the platform test procedures stay at the repository root.
- The workflow has 18 steps: step 1 sets up Spec Kit (installed only after asking, at an exact version, or the
  same layout by hand) and writes the constitution and the spec; the new step 5 runs Spec Kit's plan,
  checklist, tasks and analyze; steps 6 to 17 work through `tasks.md`; step 17 runs `speckit-converge`; the
  report links the Spec Kit documents. An initialised project is recognised by `.specify/init-options.json`
  (an older recorded `speckit_version` counts as an older Spec Kit), and before every Spec Kit command except
  constitution and specify, the git-ignored `.specify/feature.json` is made to name the feature folder (written
  when missing or naming another folder) and checked with `check-prerequisites --json --paths-only`. Defects
  and code-only fixes update the existing feature folder and run analyze before the code changes; new
  behaviour gets a new one.
- One credentials rule everywhere: developers and agents never open, print or copy credentials files or token
  stores while building or testing; a run-time feature that reads another app's token store needs the research,
  the constitution and the user's opt-in. Writes to real devices and cloud services need the user present and
  agreeing.
- Spec Kit authoring details: at most three `[NEEDS CLARIFICATION]` markers (the rest go to `research.md`),
  sections that do not apply are removed, Out of Scope under Assumptions, the Sync Impact Report in the commit
  message, and `.gitignore` entries for agent settings and credentials.
- Design steps: `<family>-<subject>[-<state>].svg` icon names, ordered file lists for sheets, a headless-browser
  fallback without the PNG renderer, one states file and sheet per kind of knob segment, key-face mockups, and
  what mockup templates can do.
- Document templates: `integration-plan.md`, `doc-feasibility.md`, `doc-design.md` and `doc-protocol.md` are
  replaced by templates for the Stream Dock parts of `spec.md`, `plan.md`, `research.md`, `design.md` and
  `contracts/<service>.md`; the README, AGENTS.md and development templates point to the Spec Kit files.
- The release workflow template (`assets/release.yml`) runs the fake Stream Dock check on Node.js 26, the
  current LTS, instead of 24.

### Added

- `references/spec-kit.md` (version, install with consent, `specify init`, commands per agent, layout, the
  layout by hand) and templates for the constitution, `data-model.md`, `contracts/streamdock.md` and
  `quickstart.md`.
- `npm run check`: `uv tool install` only at exact versions (each `--with` / `-w` package too), `uv tool run`
  rejected like `uvx`, and one Spec Kit version (the one `references/spec-kit.md` installs) in every install pin,
  "Spec Kit x.y.z" (any case, hyphen or "version"), spec-kit link or tag and "must report x.y.z" it finds.
- `npm run check`: unquoted SKILL.md frontmatter values that YAML parsers such as the skills CLI's reject or
  read differently (": " or " #" inside, a trailing ":", a YAML indicator character first) are errors.
- `svg-tools.mjs`: sheet titles wrap instead of being clipped; mockup themes can switch flagged sections; the
  mockup hint names the key size for 144x144 templates.
- The `ApplicationsToMonitor` limits (a fixed list, start and quit only; upstream).
- Evaluations for the Spec Kit documents and for a user who declines the install; `docs/spec-kit.md` records
  the sources, what was tried and the mapping.
- `svg-tools.mjs`: `--browser <path>` renders the PNGs of `png`, `sheet --png` and `export` with an installed
  Chrome, Chromium or Edge in headless mode when the PNG renderer is not installed: each picture is a local page
  of its exact size on a transparent background, shot with a throwaway profile and the browser's background
  networking off, then checked for its size and for not being blank (an SVG the browser could not load); the
  pages are removed afterwards. A macOS app bundle is resolved to its program; from WSL a Windows browser needs
  `--work` on a Windows drive. `treat --name` sets the output file names.
- Lessons from building three plugins with the skill:
  - steps 3 and 4: pictures added after the design picks stay "proposed" in `design.md` until the user approves
    them; states for devices the plugin writes to (wait, armed, error, unsupported) and expired logins; a
    redrawn Pillow icon is checked against its SVG;
  - steps 1 and 5: `speckit-clarify` asks at most five questions per run; tasks cite `data-model.md
    Entity.field` and name test files as the suite lays them out; `speckit-analyze` results go into the commit
    message and the plan summary;
  - step 8: finding an app's process with psutil (one pass over names, `process_iter.cache_clear()` before
    each search);
  - steps 12 and 13: theme effects as theme keys (a glow, the value in the state colour), byte comparisons of
    pictures on one operating system, scripts that touch the local machine only with an explicit flag,
    composition roots tested on fakes and the suite run once where the real service is installed, end-to-end
    tests that wait for the expected picture, UTF-8 output and `Path.home()` on Windows; the Python template
    keeps ruff out of `.specify/`;
  - step 14: modules chosen at run time (keyring's backends, which PyInstaller's own hook collects), certifi for
    TLS in the frozen binary, a smoke run with the real adapters, setuptools left out, and collecting licence
    texts from PyInstaller's tables of contents;
  - steps 15 and 17: resolving the template's action SHAs, rerunning macOS jobs that never got a runner, and
    the format of `speckit-converge` done by hand.

## [0.1.0] - 2026-12-22

Not yet released.

### Added

- The `building-streamdock-integrations` skill: a 17-step workflow for MiraBox Stream Dock plugins whose keys and
  knobs connect to other services, from planning and a feasibility check (several sources and clients, official
  versus undocumented data, credentials, elevation) through icon and control-bar design choices, the manifest,
  the WebSocket protocol, service clients (including read-only system metrics), keys, knobs, the property
  inspector, images, tests against fakes, packaging and release, to the plugin's documentation, a written test
  procedure for every platform that could not be tried, and a final report.
- References for the protocol, the manifest, hardware notes (verified on a real device, CI only, or upstream)
  and subagent briefs; templates for the plan, the documents, the platform test procedure and the report.
- Templates: a manifest, a Python plugin (runtime, actions with coalesced knob writes, confirmed toggles and the
  user's chosen key icons drawn under the value, a service port with an HTTP adapter and a fake, credentials only
  from places the user configured (UTF-8 with or without a byte-order mark), a Pillow renderer that never
  overwrites existing images and can check its placeholders in CI, a PyInstaller spec,
  unit and end-to-end tests, a .gitignore and the third-party notices of the SDK-derived runtime), a
  dependency-free property inspector and a release workflow.
- Scripts: `check-plugin.mjs` (manifest and plugin folder), `fake-streamdock.mjs` (end-to-end check against a
  fake Stream Dock) and `svg-tools.mjs` (icon lint, colour treatments, control-bar mockups, preview sheets, PNG
  rendering with an optional renderer, and export of the chosen icons at the manifest's sizes).
- Three ways to install: the Claude Code plugin `mirabox-streamdock-plugin-skills-unofficial` (marketplace
  `uno-takashi`, with its directory listing icon), the `skills` CLI, and the npm package
  `mirabox-streamdock-plugin-skills`, whose installer stages each attempt in its own folder inside the skills
  folder, rolls back a failed swap and never deletes a folder it had to keep.
- Evaluations (`evals/`), repository checks, CI on Linux, macOS and Windows, a Dev Container with locked
  features, and runbooks for maintenance and releases.

[Unreleased]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/releases/tag/v0.1.0
