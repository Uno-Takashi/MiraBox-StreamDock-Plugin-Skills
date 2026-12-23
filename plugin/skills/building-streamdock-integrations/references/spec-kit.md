# GitHub Spec Kit in a Stream Dock plugin project

The plugin project keeps its documents the Spec Kit way: the project's rules in the constitution, and each
feature's specification, research, design, plan, data model, contracts, quickstart and tasks in one folder under
`specs/`. This file says how the skill uses Spec Kit. Spec Kit's own templates and command skills are the
authority for the sections of each document; the skill's templates only add what a Stream Dock plugin needs.

Based on Spec Kit **1.5.1** (`specify-cli` 1.5.1, release v1.5.1), upstream: the README, the installation guide,
the Claude Code integration page, the SDD command reference and the templates in
[github/spec-kit](https://github.com/github/spec-kit) at tag v1.5.1. The install, `specify init` (offline, from
the package's bundled files) and the layout below were tried with that version in a temporary project.

## Contents

- Is Spec Kit there already?
- Install (ask first)
- Initialise
- The active feature (every checkout)
- Commands and how to invoke them
- Layout
- Feature folders and branches
- Without Spec Kit (the user declined)
- A newer Spec Kit

## Is Spec Kit there already?

- `.specify/init-options.json` in the plugin repository: the project was initialised with `specify init`.
  Read it (`speckit_version`, `integration`) and `.specify/memory/constitution.md`. With `speckit_version` at
  Spec Kit 1.5.1 or newer, do not run `specify init` again; set the active feature (below) before the next
  command. If `speckit_version` is missing or older than Spec Kit 1.5.1, treat it as the older case below:
  init-options.json is older than `feature.json`, and older scripts find the feature by `SPECIFY_FEATURE` or
  the git branch name. Compare major, minor and patch as numbers: 1.10.0 is newer than 1.9.2.
- `.specify/scripts/` but no `init-options.json` (or an older `speckit_version`): an older Spec Kit initialised
  the project. Ask whether to upgrade it (commit first, then `specify init --here --force ...` with this
  version, as Spec Kit's upgrade guide describes) or to keep it and follow its own command skills; do not
  treat it as a layout written by hand.
- `.specify/` without `init-options.json` or `scripts/`: the layout was written by hand. Offer to initialise it
  (install first if needed); init keeps the constitution and `specs/`.
- No `.specify/`, but `specify version` works: the CLI is installed; ask before initialising (below).
- Neither: ask before installing.

## Install (ask first)

Installing Spec Kit downloads the `specify-cli` package and its dependencies from PyPI and puts a `specify`
command on the user's PATH. Ask once, with the alternatives (in Claude Code with `AskUserQuestion`):

1. Install Spec Kit 1.5.1 (recommended): needs [uv](https://docs.astral.sh/uv/) and Python 3.11+;
   on Windows also PowerShell 7 (`pwsh`), or use the Python scripts (`--script py`).
   ```bash
   uv tool install specify-cli==1.5.1
   specify version
   ```
   `specify version` must report 1.5.1. Uninstall later with `uv tool uninstall specify-cli`.
2. The user installs it themselves (another installer, a newer version): continue when `specify version` works.
3. No install: create the same layout by hand (below).

Never install into this skill's repository or into a project the user did not name.

## Initialise

In the plugin repository root, after the user agreed (and with a clean working tree, so the generated files
are one reviewable change):

```bash
specify init --here --force --non-interactive --integration claude --script sh
```

- `--integration` is the agent in use: `claude` (Claude Code), `codex`, `copilot`, `gemini`, `cursor-agent`
  and more (Spec Kit's integration directory lists the keys).
- `--script sh` on Linux and macOS, `--script ps` on Windows with PowerShell 7, `--script py` anywhere Python
  3.11+ runs.
- `--force` because the folder is not empty (a `.git` folder is enough to count): init merges, and keeps an
  existing `.specify/memory/constitution.md` and `specs/` (seen with Spec Kit 1.5.1). Without it, init stops.
- `--non-interactive` because an agent's shell cannot answer init's prompts.
- If init stops because it cannot find the agent's command-line tool (an agent used from a desktop app), add
  `--ignore-agent-tools`.

Init needs no network: it copies the templates, scripts and command skills bundled in the package. It writes
`.specify/` (`templates/`, `scripts/`, `memory/constitution.md`, `memory/.constitution-template.json`,
`init-options.json`, `integration.json`, `integrations/` (file manifests), `workflows/`, and a `.gitignore`
for local state) and, for Claude Code, one skill per command in `.claude/skills/speckit-<command>/SKILL.md`.
Commit them; they are the project's shared Spec Kit setup.

Init also warns that agents may keep credentials in their folder (`.claude/`) but changes no root `.gitignore`.
Add these lines to the project's `.gitignore` before the first commit, and keep committing
`.claude/skills/speckit-*`: `.claude/settings.local.json`, `credentials.env`, `.env`, `.env.*` (the Python
template's `gitignore`, copied in step 6, has them too). Git branches are not created: that is the optional git extension.

## The active feature (every checkout)

Spec Kit's scripts find the feature folder through `.specify/feature.json`, which is local state: Spec Kit's
`.gitignore` excludes it, so a fresh clone, another machine or a layout written by hand has none, and the
commands stop with "Feature directory not found". `speckit-specify` writes it when it creates a folder, so
after a later feature it names the newest folder. Before every Spec Kit command except `speckit-constitution`
and `speckit-specify` (clarify, plan, checklist, tasks, analyze, implement and converge all read it), make it
name the folder you work on: write it when it is missing or names another folder:

```json
{"feature_directory": "specs/<NNN-name>"}
```

Always use the file, not the environment variable: `SPECIFY_FEATURE_DIRECTORY` does not survive from one of
the agent's shell calls to the next. Never run `speckit-specify` to fix it: it creates a second feature folder
(`002-...`). Confirm that `FEATURE_DIR` in the output names the folder (these forms do not require `plan.md`,
so they work before `speckit-plan`):

- `bash .specify/scripts/bash/check-prerequisites.sh --json --paths-only`
- PowerShell: `pwsh .specify/scripts/powershell/check-prerequisites.ps1 -Json -PathsOnly`
- Python scripts: `python3 .specify/scripts/python/check_prerequisites.py --json --paths-only`

The output's `BRANCH` is the feature folder's name, not necessarily the git branch; that is expected.

## Commands and how to invoke them

Spec Kit's commands run inside the agent, one at a time, each result reviewed before the next. Claude Code
invokes them as skills: `/speckit-constitution`, `/speckit-specify`, ... Codex uses `$speckit-specify`; Spec
Kit's references write `/speckit.specify`. If the agent has not loaded the new skills yet (some agents load
skills at start-up), read `.claude/skills/speckit-<command>/SKILL.md` (or the agent's equivalent folder) and
follow it.

| Command | Writes | Skill step |
|---|---|---|
| `speckit-constitution` | `.specify/memory/constitution.md` | 1 |
| `speckit-specify` | `specs/<NNN-name>/spec.md`, `checklists/requirements.md` | 1 |
| `speckit-clarify` (optional gate; one question at a time, at most five per run) | answers into `spec.md` | 1 |
| (the skill) | `research.md` (feasibility, Phase 0), `design.md` and `design/` | 2 to 4 |
| `speckit-plan` | `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` | 5 |
| `speckit-checklist` (optional gate) | `checklists/<topic>.md`, reviewed by the user | 5 |
| `speckit-tasks` | `tasks.md` | 5 |
| `speckit-analyze` (optional gate, read-only) | a report (record it in the commit message: step 5) | 5 |
| `speckit-implement` | code; ticks `tasks.md` | 6 to 17 |
| `speckit-converge` | appends missing work to `tasks.md` | 17 |

The skill uses all three gates: clarify (the user's answers belong in the spec), analyze (before any code) and
a checklist when the safety requirements are long.

## Layout

```
.specify/
  memory/constitution.md       project rules (step 1)
  templates/, scripts/         Spec Kit's own; do not edit them for one feature
specs/001-<name>/
  spec.md                      what and why: user stories per action, requirements, success criteria (step 1)
  checklists/requirements.md   spec quality checklist (step 1)
  research.md                  feasibility, sources, probes, go / no-go (step 2), plan decisions (step 5)
  design.md, design/           icon, colour and control-bar rounds and the user's picks (steps 3, 4)
  plan.md                      technical context, constitution check, structure (step 5)
  data-model.md                settings, states, view models (step 5)
  contracts/streamdock.md      events handled and commands sent (step 5)
  contracts/<service>.md       requests to the service or device, with the write allow-list (steps 5, 8)
  quickstart.md                run, test and try it on the device (step 5)
  tasks.md                     the work for steps 6 to 17 (step 5)
.claude/skills/speckit-*/      the command skills for Claude Code
```

Repository-root documents stay where users look for them: `README.md`, `CHANGELOG.md`, `AGENTS.md` (with
`CLAUDE.md`), `THIRD_PARTY_NOTICES.md`, `docs/development.md`, `docs/testing-<platform>.md`, `docs/images/`.
Design sources the build reads stay in `design/` (`design/final/` feeds the icon export and `render.py --check`).

## Feature folders and branches

`speckit-specify` creates the next folder under `specs/`: a three-digit number and a short name
(`specs/001-light`, then `specs/002-...`), unless `.specify/init-options.json` sets `feature_numbering` to
`timestamp`. It records the active folder in `.specify/feature.json`, which is local state (see "The active
feature"). A git branch is optional: when the project uses one, name it like the folder (`001-light`).

Whether a change gets a new folder or revises the existing one is left to the team's convention by Spec Kit
(upstream: its "evolving specs" and "persisting specs" guides). This skill's convention: a new or changed
behaviour of a released plugin is a new feature folder (`speckit-specify` again); a defect against the agreed
spec or a code-only fix is fixed in place: point `.specify/feature.json` at the existing feature folder (above),
update its affected documents, run `speckit-analyze`, then change the code, run the tests and
`speckit-converge`, and finish the documents and the report (steps 13, 17 and 18), as the evolving-specs guide
does.

## Without Spec Kit (the user declined)

Keep the same files, so the project can adopt Spec Kit later:

1. Write `.specify/memory/constitution.md` from [../assets/speckit-constitution.md](../assets/speckit-constitution.md).
2. Create `specs/001-<name>/` and write each document with the headings below, filled from the skill's
   templates. Leave out `.specify/templates/` and `.specify/scripts/`: they belong to the CLI.
3. Do the commands' work by hand: the user still confirms the spec and approves the plan; check consistency
   yourself where `speckit-analyze` would.
4. Say in the report that the layout was written by hand. Running `specify init --here --force
   --non-interactive --integration <agent>` later adds the CLI's files and keeps the constitution and `specs/`;
   then write `.specify/feature.json` (above) before the first Spec Kit command.

Headings in Spec Kit 1.5.1's templates (fill each; remove a section that does not apply, as Spec Kit's
commands do, but keep the ones the template marks mandatory):

| File | Headings |
|---|---|
| `spec.md` | Feature Specification: <name> (Feature Branch, Created, Status, Input); User Scenarios & Testing (User Story N - title (Priority: PN) with Why this priority, Independent Test, Acceptance Scenarios; Edge Cases); Requirements (Functional Requirements FR-001...; Key Entities); Success Criteria (Measurable Outcomes SC-001...); Assumptions |
| `plan.md` | Implementation Plan: <name> (Branch, Date, Spec); Summary; Technical Context; Constitution Check; Project Structure (Documentation, Source Code, Structure Decision); Complexity Tracking |
| `research.md` | one entry per decision: Decision, Rationale, Alternatives considered |
| `tasks.md` | Tasks: <name>; Phase 1: Setup (Shared Infrastructure); Phase 2: Foundational (Blocking Prerequisites); one phase per user story in priority order (Tests for User Story N, then Implementation for User Story N); Polish & Cross-Cutting Concerns; Dependencies & Execution Order; task lines `- [ ] T001 [P] [US1] description with file path` |
| `constitution.md` | <Project> Constitution; Core Principles; two sections for constraints and workflow; Governance; the Version / Ratified / Last Amended line |

## A newer Spec Kit

If the project or the user has a newer version, follow its installed command skills and templates where they
differ from this file (command names, file names, sections), keep the skill's additions, and note the version
in `research.md`. If `specify init --help` has no `--integration` option, the CLI is too old for these
commands: ask the user to upgrade it.
