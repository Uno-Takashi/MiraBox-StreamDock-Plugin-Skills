# Stream Dock additions to plan.md

`speckit-plan` writes `specs/<NNN-name>/plan.md` from Spec Kit's plan template and generates `research.md`,
`data-model.md`, `contracts/` and `quickstart.md`. Pass it the technical choices below, then check each part.

## Arguments to pass to speckit-plan

```text
Python 3.12 with websocket-client and Pillow, packaged per OS with PyInstaller (built in CI: no
cross-compiling); uv with a lockfile. A MiraBox Stream Dock plugin folder <plugin id>.sdPlugin with
manifest.json, a property inspector (HTML, no framework) and images; Stream Dock [version] on [Windows 11,
macOS]. Images: keys 144x144, the N4 Pro control-bar segment 176x112, PNG data URLs, resent whole on every
change. The [service] client: [REST API / local API / HID], [auth]. Layers domain, application, adapters,
composition root. Tests: pytest with fakes (a local fake [service], a fake Stream Dock), no network or device.
research.md already holds the feasibility research and the user's go decision: keep it and add each new
decision below it. The design choices are in design.md: link it. Contracts: contracts/streamdock.md and
contracts/[service].md.
```

## What plan.md must contain

| Plan section | Stream Dock content |
|---|---|
| Summary | the go verdict and its limits (from `research.md`), the actions, the interface |
| Technical Context | Language/Version: Python 3.12. Primary Dependencies: websocket-client, Pillow, PyInstaller, [service client library]. Storage: action settings in Stream Dock; credentials from the environment or `credentials.env`. Testing: pytest, a fake Stream Dock, fakes for the [service]. Target Platform: MiraBox Stream Dock [version] on Windows [and macOS]. Project Type: desktop plugin. Performance Goals: a change shows within [0.2 s]; polling every [N s] while visible. Constraints: images 144x144 and 176x112; the manifest is read only at start-up; one process per USB device; calls per day below [quota]. Scale/Scope: [n] actions, [m] controls placed. |
| Constitution Check | one line per principle of `.specify/memory/constitution.md`, each with how the plan meets it (fakes named, the write gate's place, where credentials are read, the layer test, which facts are verified or upstream) |
| Project Structure | the repository layout of step 6 (`main.py`, the package with domain / application / adapters, `<plugin id>.sdPlugin/`, `design/`, `tests/`), plus the feature folder with `design.md` |
| Integration details (add this section) | service calls per gesture and timer (read or write, request, expected latency); the polling budget: controls x 86400 / interval against the quota; feedback while waiting, on failure (`showAlert`), before the first read (`--`) and offline (last value, dimmed); where credentials come from and when they are re-read |
| Design | a link to `design.md` (the user's icon, colour and control-bar picks) |
| Complexity Tracking | only real deviations from the constitution, each justified |

After the plan, check: `research.md` still starts with the feasibility verdict; `data-model.md`, both contracts
and `quickstart.md` follow the skill's templates (step 5); no plan statement contradicts the spec.
