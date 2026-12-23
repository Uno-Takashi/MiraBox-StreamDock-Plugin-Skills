# Development

## Set-up

```bash
uv sync --frozen               # Python [3.12] and the dependencies
uv run --frozen pytest -q      # all tests; no device, no network, no credentials needed
uv run --frozen ruff check . && uv run --frozen ruff format --check .
```

## Layout

```
main.py, main.spec             entry point and PyInstaller build
[package]/domain/              pure rules
[package]/application/         use cases, ports, monitors
[package]/adapters/            service client, Stream Dock runtime and controllers, renderer, simulator
[plugin].sdPlugin/             manifest, property inspector, images (what Stream Dock loads)
.specify/, specs/              GitHub Spec Kit: constitution, per-feature spec, research, design, plan, tasks
design/, docs/                 design sources, documents
tests/                         unit, adapter and end-to-end tests
```

Dependency rule: inner layers never import outer ones (`tests/test_architecture.py`).

## Specs (GitHub Spec Kit [1.5.1])

The rules every change is checked against: `.specify/memory/constitution.md`. Each feature has a folder in
`specs/`: `spec.md`, `research.md` (feasibility and decisions), `design.md`, `plan.md`, `data-model.md`,
`contracts/`, `quickstart.md` (how to run and try it) and `tasks.md`. New or changed behaviour starts with
`speckit-specify` (a new feature folder, [or by hand in the same layout]); for a defect or a code-only fix,
point `.specify/feature.json` at the existing folder, update its documents, run `speckit-analyze`, then change
the code, run the tests and `speckit-converge`, and update README.md and CHANGELOG.md.

A fresh clone has no `.specify/feature.json` (it is local state and not committed). Before any Spec Kit command
other than `speckit-constitution` and `speckit-specify`, write it for the feature you work on, and never re-run
`speckit-specify` for that (it would create a second folder):

    echo '{"feature_directory": "specs/[001-name]"}' > .specify/feature.json
    bash .specify/scripts/bash/check-prerequisites.sh --json --paths-only   # FEATURE_DIR must name the folder

## Running without the real service or device

- `[PLUGIN_FAKE_SERVICE=1]` makes the plugin use the in-memory fake (also inside Stream Dock).
- `[tests/fake_server.py]` is the local fake [API]; the end-to-end test starts `main.py` between it and a fake
  Stream Dock.
- Smoke test with any command: `PLUGIN_FAKE_SERVICE=1 node scripts/fake-streamdock.mjs --plugin-dir [plugin].sdPlugin -- uv run --frozen python main.py`

## Talking to the real [service / device]

[How to run read-only checks by hand; on Windows from WSL use the Windows Python. Writes to the real device or
the real cloud service only with the user present and agreeing. Never from tests.]

## Building

PyInstaller does not cross-compile: build on each OS, or let CI do it.

```bash
uv run --frozen pyinstaller --noconfirm main.spec     # dist/[Name].exe on Windows, dist/[Name] on macOS
uv run --frozen python scripts/licenses.py --platform [windows-x86_64] --build build/main --out dist/THIRD_PARTY_LICENSES-[windows-x86_64].txt
[uv run --frozen python scripts/exe_smoke.py]          # end-to-end test against the binary
[uv run --frozen python scripts/package.py --win dist/Name.exe --mac dist/Name]
```

To try a build: quit Stream Dock, unzip into the plugins folder, start Stream Dock (manifest changes are read
only at start-up). Logs: `logs/plugin.log` next to the executable.

## Images

`[scripts/make_images.py]` writes `[plugin].sdPlugin/static/img` and `docs/images`. Run it after changing the
renderer and commit the PNGs; CI fails when they are out of date. Design decisions and sheets:
`specs/[001-name]/design.md`.

## Releasing

1. Bump the version in [pyproject.toml, manifest.json, the version module] (a test checks they agree) and move
   the CHANGELOG entries into a dated section.
2. Merge with green CI, then `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. The release workflow builds Windows and macOS, checks the tag, publishes the zip, `SHA256SUMS.txt` and
   provenance. Check: `sha256sum -c SHA256SUMS.txt`, `gh attestation verify [zip] --repo [owner/repo]`.
