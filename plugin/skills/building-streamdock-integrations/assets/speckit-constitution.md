# Constitution for a Stream Dock plugin

Pass the principles below to `speckit-constitution` (fill the brackets first; drop what does not apply and say
why), or, without Spec Kit, write them as `.specify/memory/constitution.md` in this structure. Keep them true for
the project: they are the gates every plan is checked against.

```markdown
# [Plugin name] Constitution

## Core Principles

### I. Real devices and services are protected (NON-NEGOTIABLE)
Tests, CI and development runs never call the real [service] or write to the real [device]: they use fakes, a
simulator, a local fake server and a fake Stream Dock. Read-only probes of the user's account or device run
only with the user's consent. Writes go through one allow-list in the domain layer (the write gate) and contain
only the requests listed in `specs/*/contracts/[service].md`; [factory reset, firmware updates, schedules,
anything destructive] are never sent. Writes to real hardware and to the real cloud service happen only with
the user present and agreeing.

### II. Credentials stay private
The plugin reads credentials only from the environment or from a file the user created (`credentials.env`
next to the executable, or the file `PLUGIN_CREDENTIALS_FILE` names). Secrets are never logged, printed,
committed, sent anywhere but the service they belong to, or drawn into images. Developers and agents never open,
print or copy any credentials file or token store while building or testing (the plugin's `credentials.env`,
the file `PLUGIN_CREDENTIALS_FILE` names, any `.env`, another app's token store). A plugin feature that reads
another app's token store at run time ([for example asking `gh` for its token]) is allowed only if the research
records it, the constitution names it, and the user explicitly opts in at run time. Named here: [the feature, or
"none"].

### III. Test-first against fakes
Tests are written before the code they cover and fail first. Every user story has unit tests (domain and
application), adapter tests against the fakes, and the end-to-end test that starts the plugin between a fake
Stream Dock and a fake service. The suite passes with the network off and no device plugged in; branch
coverage stays at or above [90] %; lint and format run in CI.

### IV. Clean Architecture
`domain <- application <- adapters <- composition root`. The domain is pure (no I/O, threads or clocks);
application code reaches time and I/O only through ports; service, device and Stream Dock code lives in
adapters. A test fails when an inner layer imports an outer one. Service and device calls run off the WebSocket
thread.

### V. Verified facts only
Every statement about Stream Dock, the [service] or the [device] is verified (say the device, OS and versions)
or labelled "upstream" with its source, or "CI only". Documents and specs match the code; unverified behaviour
is written down as unverified.

## Product Constraints

- Unofficial: the README's first paragraph says the plugin is not affiliated with or endorsed by MiraBox
  [or the service vendor]; names are used only to say what it works with.
- The user makes every user-facing choice: the spec, go / no-go, icons, colours, the control-bar layout and
  releases. The control bar defaults to mono (white on black); colour themes are optional.
- Action UUIDs never change after a release; versions agree in [pyproject.toml, manifest.json, the version
  module].
- Supported: MiraBox Stream Dock [3.10.206 or later] on [Windows 11, macOS]; a platform not tried on hardware
  ships with `docs/testing-<platform>.md`.

## Development Workflow

- Spec Kit flow per feature: specify, clarify, plan, tasks, analyze, implement, converge; the feasibility
  verdict (go / no-go) is approved by the user before any design or code.
- [English] for code, comments, documents and commit messages; Conventional Commits.
- Installing anything outside the project, quitting Stream Dock, copying into its plugins folder, tagging and
  publishing happen only with the user's consent.

## Governance

This constitution overrides other practices in this repository. Amendments go through `speckit-constitution`
with a version bump (MAJOR for removing or redefining a principle, MINOR for a new one, PATCH for wording) and
a note in the pull request; plans re-check the gates after each amendment.

**Version**: 1.0.0 | **Ratified**: [YYYY-MM-DD] | **Last Amended**: [YYYY-MM-DD]
```
