# Step 5: Plan and tasks

Goal: the feature folder holds `plan.md`, `data-model.md`, `contracts/`, `quickstart.md` and `tasks.md`,
consistent with the spec, the research and the design; `speckit-analyze` finds nothing serious; the user
approved the plan and the tasks. Steps 6 to 17 then work through `tasks.md`.

Without Spec Kit, write the same files by hand with the headings in
[../references/spec-kit.md](../references/spec-kit.md) and do each check below yourself. With Spec Kit, make
sure `.specify/feature.json` names the feature folder first (a fresh clone has none: see "The active feature" in
the reference; never run `speckit-specify` again for it).

## 1. Plan

Run `speckit-plan` with the arguments in [../assets/speckit-plan.md](../assets/speckit-plan.md) (they tell it to
keep the feasibility part of `research.md` and link `design.md`). Then make each Phase 1 document carry the
Stream Dock content of its template:

| File | Template |
|---|---|
| `plan.md` | [../assets/speckit-plan.md](../assets/speckit-plan.md) (the section table) |
| `data-model.md` | [../assets/speckit-data-model.md](../assets/speckit-data-model.md) |
| `contracts/streamdock.md` | [../assets/speckit-contract-streamdock.md](../assets/speckit-contract-streamdock.md) |
| `contracts/<service>.md` | [../assets/speckit-contract-service.md](../assets/speckit-contract-service.md) |
| `quickstart.md` | [../assets/speckit-quickstart.md](../assets/speckit-quickstart.md) |

The Constitution Check must pass; a deviation goes into Complexity Tracking with its reason, or the plan
changes. The state names in `data-model.md` are the ones in `design/states.json` and `design.md`.

## 2. Checklist (when the safety list is long)

For a device or service with many writes, run `speckit-checklist` with a focus such as "the write allow-list,
the never-send list and the credentials rules". The checklist is the user's review: show it, let the user tick
it, never tick it yourself.

## 3. Tasks

Run `speckit-tasks`. The spec and the constitution ask for tests, so every user story's phase lists its tests
before its implementation. Check that the phases cover the skill's steps and that each task names its files
and the step to follow:

| Tasks phase | Skill steps |
|---|---|
| Setup | 6 scaffold: repository layout, manifest, templates, `uv lock`, placeholder images, export of the chosen icons, `check-plugin.mjs` |
| Foundational | 7 connect (runtime registers, fake Stream Dock run), 8 service client with its fake and contract, 13 layers and the architecture test |
| One phase per user story | tests first, then 9 keys or 10 knobs, 11 the action's settings in the property inspector, 12 its pictures |
| Polish | 13 coverage and the end-to-end test, 14 package and install (consent), 15 release (only if asked), 16 debug on the device (with the user), 17 documents and `speckit-converge` |

Two habits keep the later checks quiet:

- A task that implements a constrained field of `data-model.md` (a range, an allowed set, a default) cites it as
  `data-model.md Entity.field` (for example `data-model.md KnobSettings.step`): `speckit-analyze` rated
  constrained fields that no task cites as HIGH.
- Test tasks name the test files as the suite lays them out (by layer, `tests/domain/test_<module>.py`, or one
  file per story; pick one). When the layout changes, correct the names in `tasks.md`; `speckit-converge` (step
  17) reports names that drifted.

## 4. Analyze

Run `speckit-analyze` (read-only). Fix each problem where it belongs (the spec with `speckit-specify` or
`speckit-clarify`, the plan, or the tasks) and run it again until no critical or high finding is left. It writes
no file, so record its result where it is reviewed: the findings by severity and what was fixed go into the
commit message that carries the fixes, and the final count into the summary for the user (below).

## 5. Approve

Show a short summary: the technical choices, the layout, the number of tasks per phase, the analyze result, and
the tasks that need the user (device checks, installs, release). Ask the user to approve or change them.

## How steps 6 to 17 use the tasks

Work phase by phase in `tasks.md`'s order, with the skill's step file open for each task. You may run
`speckit-implement` scoped to one phase ("implement only Phase 1: Setup"), with the matching step files as
context, or do the tasks yourself; either way tick each task in `tasks.md` when it is done and its tests pass.
A discovery that changes the behaviour goes back into `spec.md` (and the plan) first.

Done when the plan, data model, contracts, quickstart and tasks exist, `speckit-analyze` is clean and the user
approved them.
