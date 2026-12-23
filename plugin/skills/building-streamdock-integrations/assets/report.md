# Report template

Write the report in the user's language. Keep identifiers, file names and commands as they are. Link to the
documents; do not repeat them. Leave out a section only when it does not apply, and write "not verified" or
"not run" instead of guessing.

```markdown
## [Plugin name]: summary

### What was built
- [Action (key)]: shows [..]; press [..]
- [Action (knob)]: shows [..] in the control bar; turn [..]; press [..]
- Devices: [N4 Pro (keys and knobs), keys-only models]; OS: [Windows (verified), macOS (CI only)]

### Feasibility and research
- Verdict: [Go with limits: limit]. Details: [specs/001-name/research.md]
- Interface: [name] ([source], checked [date]). Requests used: [specs/001-name/contracts/service.md]
- Verified on real hardware / the real service: [what, versions, date]. Untested: [what]

### Design
- Icons: [n] families shown, the user chose [family]; colour: [treatment] ([specs/001-name/design.md])
- Control bar: layout [A]; default mono (white on black); colour themes offered: [accent]

### Spec Kit documents
- Spec Kit [1.5.1 / layout written by hand]; constitution: [.specify/memory/constitution.md]
- Feature [specs/001-name/]: spec, research, design, plan, data model, contracts, quickstart, tasks
- Tasks: [n done, m open (why)]; converge: [converged / not run]

### Install, use, uninstall
- [Three-line install]; settings per action: [README.md#settings]
- Uninstall: quit Stream Dock, delete [plugin].sdPlugin, start Stream Dock
- Docs: [README.md], [docs/development.md], [CHANGELOG.md], [AGENTS.md]

### Checks
| Check | Result |
|---|---|
| Tests (coverage) | [123 passed, 94 % branch] |
| Lint | [clean] |
| check-plugin / fake Stream Dock | [no errors / all images 144x144 and 176x112] |
| Builds per OS | [Windows, macOS: CI run link / not run] |
| On the device with the user | [what was tried and seen / not done] |
| Pending platform tests | [macOS: docs/testing-macos.md, to be run by the user / none] |

### Safety
- Never sent: [..]. Writes only: [..]
- Credentials: [where they are read from; never logged or committed]. Rules: [constitution], [contract]

### Left for you
- [Decide / publish / test on macOS hardware / open questions]
```
