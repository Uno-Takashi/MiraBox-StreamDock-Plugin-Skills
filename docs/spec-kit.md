# GitHub Spec Kit: research and how the skill maps onto it

The skill keeps a plugin project's documents the [GitHub Spec Kit](https://github.com/github/spec-kit) way. This
page records what was read, which version the skill is based on, what was tried, and why the skill's documents
map onto Spec Kit's as they do. Re-check it during maintenance (`.claude/skills/maintenance`, upstream review).

## Contents

- Version and sources
- Facts the skill relies on
- What was tried
- Mapping: skill step to Spec Kit command and document
- Templates: replaced, added, kept
- Decisions

## Version and sources

Based on **Spec Kit 1.5.1** (release v1.5.1, 2026-12-15; `specify-cli` 1.5.1 on PyPI). Sources checked on
2026-12-22, all at tag v1.5.1 of github/spec-kit unless noted:

| Source | Used for |
|---|---|
| [README.md](https://github.com/github/spec-kit/blob/v1.5.1/README.md) | processes, the minimal SDD flow including `converge` |
| [docs/installation.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/installation.md) | the two official channels (GitHub, PyPI `specify-cli`), pinned installs, `--script`, `--non-interactive`, PowerShell 7 |
| [docs/install/one-time.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/install/one-time.md) | the `uvx` form (not used by the skill, see Decisions) |
| [docs/install/air-gapped.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/install/air-gapped.md) | `specify init` uses bundled assets, no network |
| [docs/overview/core.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/overview/core.md) | `specify init` options, `.specify/feature.json`, `SPECIFY_FEATURE_DIRECTORY`, the git extension |
| [docs/integrations/claude.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/integrations/claude.md) | `--integration claude`, skills in `.claude/skills/speckit-<command>/SKILL.md`, `/speckit-<command>` |
| [docs/integrations/cli.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/integrations/cli.md) | invocation per agent (`/speckit-specify`, `$speckit-specify`, `/speckit.specify`) |
| [docs/reference/agentic-sdd.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/reference/agentic-sdd.md) | the nine commands, their order, the optional gates, `converge` |
| [docs/quickstart.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/quickstart.md) | the shorter and the full path; the active feature comes from `.specify/feature.json`, not the branch |
| [docs/how-to/existing-projects.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/how-to/existing-projects.md) | `specify init --here --force` in an existing repository |
| [docs/how-to/evolving-specs.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/how-to/evolving-specs.md), [persisting-specs.md](https://github.com/github/spec-kit/blob/v1.5.1/docs/how-to/persisting-specs.md) | a later change is a new feature folder or a revision; persistence is the team's choice |
| [templates/](https://github.com/github/spec-kit/tree/v1.5.1/templates) | headings of spec, plan, tasks, checklist and constitution; `commands/plan.md` (Phase 0 `research.md`, Phase 1 `data-model.md`, `contracts/`, `quickstart.md`), `commands/specify.md` (feature numbering, `feature.json`), `commands/tasks.md` (tests only when requested) |
| [CHANGELOG.md](https://github.com/github/spec-kit/blob/v1.5.1/CHANGELOG.md), [releases](https://github.com/github/spec-kit/releases) | the latest release and what changed |

## Facts the skill relies on

- Commands (dotted names in Spec Kit's references, skills `speckit-<command>`): constitution, specify, clarify,
  plan, checklist, tasks, analyze, implement, converge. Clarify, checklist and analyze are optional gates;
  analyze is read-only; converge only appends tasks.
- Layout: `.specify/memory/constitution.md`, `.specify/templates/`, `.specify/scripts/<bash|powershell|python>/`;
  per feature `specs/<NNN-name>/` with `spec.md`, `checklists/requirements.md`, `plan.md`, `research.md`,
  `data-model.md`, `contracts/`, `quickstart.md`, `tasks.md`.
- Feature folders are numbered sequentially (`001-name`) unless `feature_numbering` is `timestamp`; the active
  one is recorded in `.specify/feature.json` (git-ignored by Spec Kit, so each checkout needs its own; the core
  scripts stop without it unless `SPECIFY_FEATURE_DIRECTORY` is set). Branches belong to the optional git
  extension; folder and branch names are independent.
- `speckit-tasks` adds test tasks only when the spec or the user asks for tests.
- `specify init --here --force` merges into an existing folder and keeps an existing constitution and `specs/`.

## What was tried

In a temporary folder (temporary HOME, `UV_TOOL_DIR`, `UV_TOOL_BIN_DIR` and `UV_CACHE_DIR`; nothing in the real
home):

- `uv tool install specify-cli==1.5.1`, then `specify version --json`: `cli_version` 1.5.1.
- `specify init --here --force --non-interactive --integration claude --script sh --ignore-agent-tools` in an
  empty git repository, and again with the network cut off (`unshare -rn`): the same 30 files, among them nine
  `.claude/skills/speckit-*/SKILL.md` and `.specify/memory/constitution.md`.
- The same init in a folder with a hand-written `.specify/memory/constitution.md` and `specs/001-light/spec.md`:
  init reported "existing file preserved" and left both untouched.
- `specify init --here` in a folder holding only `.git` stops with `--non-interactive` unless `--force` is
  given ("Current directory is not empty"), and stops when the agent's command is not on PATH ("claude not
  found") unless `--ignore-agent-tools` is given. The skill's command uses `--force --non-interactive` and
  names `--ignore-agent-tools` for that case.
- A scripted dry run of the skill's flow in a temporary plugin repository: init (offline), the constitution from
  the skill's template, `create-new-feature.sh --short-name light` (it made `specs/001-light/`), `research.md`,
  `svg-tools.mjs` sheets in `specs/001-light/design/`, `setup-plan.sh` (it copied the plan template),
  `data-model.md`, `contracts/streamdock.md`, `contracts/light-api.md`, `quickstart.md` and `tasks.md` from the
  templates. `check-prerequisites.sh --require-tasks --include-tasks` listed research.md, data-model.md,
  contracts/, quickstart.md and tasks.md; `.specify/feature.json` was git-ignored. The documents were the
  unfilled templates: an agent fills them when it follows the skill.
- The layout by hand (no Spec Kit), then `specify init --here --force` as a later adoption: the constitution and
  `specs/001-mic-mute/` were byte-for-byte unchanged. `check-prerequisites.sh --json --require-tasks
  --include-tasks` then stopped with exit 1 ("Feature directory not found. Set SPECIFY_FEATURE_DIRECTORY or run
  the specify command to create .specify/feature.json"), and so did a fresh clone of the initialised dry-run
  project: `.specify/feature.json` is git-ignored. After writing `{"feature_directory": "specs/001-mic-mute"}`
  to it (or setting `SPECIFY_FEATURE_DIRECTORY`) the script found the documents. The skill therefore detects an
  initialised project by `.specify/init-options.json` and, before each later command, writes `feature.json`
  when it is missing or naming another folder (after `specs/002-*` exists it names 002, so a fix in 001 needs
  it pointed back), then confirms `FEATURE_DIR` with `check-prerequisites --json --paths-only`; never by
  running `speckit-specify` again (that would create a second folder).

## Mapping: skill step to Spec Kit command and document

| Skill step | Spec Kit | Document |
|---|---|---|
| 1 Specify | `specify init` (asked first), `speckit-constitution`, `speckit-specify`, `speckit-clarify` | `.specify/memory/constitution.md`, `spec.md`, `checklists/requirements.md` |
| 2 Feasibility | Phase 0 research, written by the skill before the plan | `research.md` (verdict, sources, probes, risks) |
| 3, 4 Design | (the skill) | `design.md` and `design/` in the feature folder, linked from `plan.md` |
| 5 Plan and tasks | `speckit-plan`, `speckit-checklist`, `speckit-tasks`, `speckit-analyze` | `plan.md`, `data-model.md`, `contracts/streamdock.md`, `contracts/<service>.md`, `quickstart.md`, `tasks.md` |
| 6 to 16 | `speckit-implement` per phase, or the skill's steps | code; `tasks.md` ticked |
| 17 Document | `speckit-converge` | the feature folder current; README, CHANGELOG, AGENTS.md, development guide, test procedures at the root |
| 18 Report | | links to the constitution and the feature folder |

## Templates: replaced, added, kept

| Before | Now | Why |
|---|---|---|
| `assets/integration-plan.md` (`docs/plan.md`) | `assets/speckit-spec.md` (what spec.md must hold) and `assets/speckit-plan.md` (technical parts) | Spec Kit separates the what (spec) from the how (plan) |
| `assets/doc-feasibility.md` (`docs/feasibility.md`) | `assets/speckit-research.md` (`research.md`) | the feasibility check is Phase 0 research; decisions in Spec Kit's Decision / Rationale / Alternatives form |
| `assets/doc-design.md` (`docs/design.md`) | `assets/speckit-design.md` (`specs/<NNN-name>/design.md`) | Spec Kit has no design artefact; the feature folder keeps it next to the plan |
| `assets/doc-protocol.md` (`docs/protocol.md`, `docs/service.md`) | `assets/speckit-contract-service.md` (`contracts/<service>.md`) plus the new `assets/speckit-contract-streamdock.md` | interfaces are Phase 1 contracts |
| | `assets/speckit-constitution.md`, `assets/speckit-data-model.md`, `assets/speckit-quickstart.md` | the safety rules as non-negotiable principles; settings and states; validation scenarios |
| `doc-readme.md`, `doc-development.md`, `doc-agents.md`, `doc-changelog.md`, `doc-testing-platform.md`, `report.md` | kept, pointing to the Spec Kit files | user documents stay where users look for them |

The skill's templates add only the Stream Dock parts and name the Spec Kit section they belong in; Spec Kit's
own templates provide the structure. For the layout by hand, `references/spec-kit.md` lists the headings of
Spec Kit 1.5.1's templates instead of copying them.

## Decisions

- **Install command.** The skill installs with `uv tool install specify-cli==1.5.1` (an exact PyPI version),
  not `uvx --from git+https://github.com/github/spec-kit.git@v1.5.1`: the Claude plugin directory does not
  accept `uvx` launchers in a plugin, `npm run check` rejects `uvx` in the plugin folder, and a PyPI version is
  immutable while a git tag can move. The install is always asked for first; the user may install Spec Kit
  another way.
- **Fallback.** Without Spec Kit the agent writes the same files by hand, so a later `specify init --here
  --force` adopts them.
- **Order.** Spec Kit's plan generates `research.md`; the skill writes the feasibility part first (the go /
  no-go must come before design work) and tells `speckit-plan` to keep it.
- **Design in the feature folder.** Sheets and choices belong to the feature, so they move from `docs/design/`
  to `specs/<NNN-name>/design/`; the SVG sources the build reads stay in `design/`.
- **Tests first.** The constitution template's principle III and a spec requirement ask for tests, so
  `speckit-tasks` puts test tasks before each story's implementation.
