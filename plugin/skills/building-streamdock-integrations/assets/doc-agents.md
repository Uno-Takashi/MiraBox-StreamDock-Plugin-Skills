# AGENTS.md

Guidance for AI coding agents working on this repository. Humans: see README.md and docs/development.md.
`CLAUDE.md` contains only `@AGENTS.md`. The project's rules are in `.specify/memory/constitution.md` (GitHub
Spec Kit); each feature's spec, research, design, plan, contracts and tasks are in `specs/<NNN-name>/`.

## What this is

[One paragraph: a MiraBox Stream Dock plugin in Python, packaged with PyInstaller as [Name].exe / [Name]; what it
reads and controls; which actions; which devices and OSes.]

## Commands

```bash
uv sync --frozen
uv run --frozen pytest -q       # no device, network or credentials needed
uv run --frozen ruff check . && uv run --frozen ruff format --check .
[uv run --frozen python scripts/make_images.py]   # after changing the renderer
```

## Layers

[domain, application, adapters, composition root; what lives where; enforced by tests/test_architecture.py]

## Spec Kit

- New or changed behaviour starts with a spec: a new feature folder through `speckit-specify`, then
  `speckit-plan`, `speckit-tasks`, `speckit-analyze`, the work, `speckit-converge`. In Claude Code these are
  `/speckit-<command>`. A defect or a code-only fix gets no new folder: point `.specify/feature.json` at the
  existing folder, update its affected documents (contract, research, tasks), run `speckit-analyze`, then
  change the code, run the tests and `speckit-converge`, and update README.md and CHANGELOG.md.
- A fresh clone has no `.specify/feature.json` (Spec Kit git-ignores it). Before any Spec Kit command other than
  `speckit-constitution` and `speckit-specify`, write `{"feature_directory": "specs/<NNN-name>"}` to it and
  check `bash .specify/scripts/bash/check-prerequisites.sh --json --paths-only`. Never run `speckit-specify` to
  fix it: that creates a second feature folder.
- The constitution overrides other guidance; change it only through `speckit-constitution`.
- Keep `contracts/` exact: every request and Stream Dock event the code uses is listed there.

## Rules

- **Safety.** Only the writes in `specs/[001-name]/contracts/[service].md` ("Requests used") are sent, through
  [the gate]. Never send
  [factory reset, firmware, ...]. Do not add writes without a source and tests. Never write to real hardware or
  call the real service without the user present and agreeing.
- **Tests never touch the real service or device.** Use [the fakes, the simulator, the local fake server].
  Credentials in tests come from the environment set by the test; never read `credentials.env` (or the file
  `PLUGIN_CREDENTIALS_FILE` names).
- **Secrets** are never logged, printed or committed.
- **Threads.** Service and device calls run off the WebSocket thread.
- **Pictures.** Change drawing only in [the renderer]; regenerate and commit the PNGs. Mono (white on black) is
  the default control-bar theme.
- **Versions** agree in [files] (a test checks); add a CHANGELOG entry for user-visible changes.
- **UUIDs** in manifest.json never change (placed keys would lose their settings).
- **Language.** [English] for code, comments, docs and commit messages.

## Gotchas

- Stream Dock must be quit before replacing the binary, and reads manifest.json only at start-up.
- `setImage` has no per-state picture: resend the whole picture after any change.
- The packaged Windows plugin has no console; logs are in `logs/plugin.log` next to the executable.
- [Service or device specifics: status lag, sleep, exclusive access, WSL has no USB.]
