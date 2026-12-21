# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-22

Not yet released.

### Added

- The `building-streamdock-integrations` skill: a 17-step workflow for MiraBox Stream Dock plugins whose keys and
  knobs connect to other services, from planning and a feasibility check through icon and control-bar design
  choices, the manifest, the WebSocket protocol, service clients, keys, knobs, the property inspector, images,
  tests against fakes, packaging and release, to the plugin's documentation and a final report.
- References for the protocol, the manifest, hardware notes (verified on a real device versus upstream-only)
  and subagent briefs; templates for the plan, the documents and the report.
- Templates: a manifest, a Python plugin (runtime, actions with coalesced knob writes and confirmed toggles, a
  service port with an HTTP adapter and a fake, a Pillow renderer, a PyInstaller spec, unit and end-to-end
  tests), a dependency-free property inspector and a release workflow.
- Scripts: `check-plugin.mjs` (manifest and plugin folder), `fake-streamdock.mjs` (end-to-end check against a
  fake Stream Dock) and `svg-tools.mjs` (icon lint, colour treatments, control-bar mockups, preview sheets, PNG
  rendering with an optional renderer).
- Three ways to install: the Claude Code plugin `mirabox-streamdock-plugin-skills-unofficial` (marketplace
  `uno-takashi`), the `skills` CLI, and the npm package `mirabox-streamdock-plugin-skills`.
- Evaluations (`evals/`), repository checks, CI, and runbooks for maintenance and releases.

[Unreleased]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/releases/tag/v0.1.0
