# Skill authoring best practices, and how this repository applies them

This repository was built by reading the primary sources first and applying each practice as the skill was
written. Sources were checked on 2026-12-22; re-check them during maintenance (`.claude/skills/maintenance`).

## Contents

- Sources
- Practices and how they are applied
- Distribution: what each installer discovers
- What the automated check enforces
- What is not automated

## Sources

| Short name | Source |
|---|---|
| Anthropic best practices | [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| Anthropic overview | [Agent Skills overview](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview) |
| Claude Code skills | [Extend Claude with skills](https://code.claude.com/docs/en/skills) (frontmatter reference, listing limits, troubleshooting, evaluation) |
| Specification | [Agent Skills specification](https://agentskills.io/specification) |
| agentskills.io guides | [Best practices](https://agentskills.io/skill-creation/best-practices), [Using scripts](https://agentskills.io/skill-creation/using-scripts), [Evaluating skills](https://agentskills.io/skill-creation/evaluating-skills), [Optimizing descriptions](https://agentskills.io/skill-creation/optimizing-descriptions) |
| skill-creator | [anthropics/skills: skill-creator](https://github.com/anthropics/skills/tree/main/skills/skill-creator) and its `quick_validate.py` |
| skills CLI | [vercel-labs/skills](https://github.com/vercel-labs/skills): `docs/creating-skills.md`, `docs/agents.md`, `docs/commands.md`, `src/skills/discovery.ts`, `src/skills/plugin-manifest.ts` |
| Claude Code plugins | [Create a marketplace](https://code.claude.com/docs/en/plugin-marketplaces), [Plugin manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference), [Marketplace reference](https://code.claude.com/docs/en/plugins/marketplace-reference) |
| Plugin directory | [Submit your plugin](https://claude.com/docs/plugins/submit), [Pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist) |
| Codex | [Agent Skills in Codex](https://developers.openai.com/codex/skills) (`.agents/skills`, `~/.agents/skills`) |
| Spec Kit | [github/spec-kit](https://github.com/github/spec-kit) at v1.5.1 (README, installation, Claude Code integration, SDD reference, templates): the document layout the skill leaves in plugin projects. Details, sources and the mapping: [spec-kit.md](spec-kit.md); re-check each release |
| Prior art | [MiraboxSpace/StreamDock-Plugin-Builder](https://github.com/MiraboxSpace/StreamDock-Plugin-Builder) (official, Node.js-oriented skill) |

## Practices and how they are applied

| Practice | Source | Applied here | Enforced |
|---|---|---|---|
| Start from real expertise, not generic advice | agentskills.io best practices | Every fact comes from plugins that ran on a real device or from MiraboxSpace sources, and is marked "verified" or "upstream" (`references/hardware-notes.md`). The disagreements between the two are written down. | review |
| Evaluations before or with the content | Anthropic best practices ("Build evaluations first"), Evaluating skills | `evals/evals.json` (17 scenarios in the agentskills.io format) was written before the steps; `evals/trigger-queries.json` holds should / should-not trigger queries for description tuning. | `npm run check` (3+ evals, fields present) |
| Observe a fresh agent using the skill ("Claude B") and fix what it stumbles on | Anthropic best practices ("Develop Skills iteratively with Claude"), agentskills.io ("Refine with real execution") | A fresh agent followed the skill on the headset-knob scenario (plan, feasibility, design, scaffold, fake Stream Dock run, report). Its findings were fixed: `$SKILL_DIR` must be replaced in every shell call, the Python environment is set up in step 6, `ACTIONS` is named where UUIDs are, sheet columns match the themes, the renderer-missing path has a fallback, theme and state lists agree across files. An independent review found and fixed a device-switch bug in the template, invisible monochrome icons on sheets, and scripts that did nothing when run through a symbolic link; a second review found the chosen icons being overwritten by placeholders and unused at run time, a missing third-party notice, an installer that could lose a folder on a failed swap, unlabelled CI-only facts and Windows-only test failures, all fixed. | tests added for each |
| One coherent unit per skill | agentskills.io best practices | One skill covers the whole job; the design steps are part of it because their choices feed the build. A second skill would make two skills load for one task. | review |
| Name: lowercase, digits, hyphens, max 64, equals the folder, no reserved words; gerund form preferred | Specification, Anthropic best practices | `building-streamdock-integrations` | `npm run check` |
| Description: third person, what and when, key terms, max 1024 characters, no angle brackets, a little "pushy" | Anthropic best practices, Claude Code skills, skill-creator | The description names the product (MiraBox Stream Dock, StreamDock), the controls (keys, knobs, dials, control bar, property inspector), the kinds of services, and ends with "Use when ..., even if they only describe the button they want". | `npm run check` |
| Only specification fields in frontmatter for portability | Claude Code skills ("Using skill frontmatter outside Claude Code"), skill-creator `quick_validate.py` | The distributable skill uses `name`, `description`, `license`, `compatibility`, `metadata` (string values) only. | `npm run check` |
| SKILL.md short; progressive disclosure | Anthropic best practices (under 500 lines), Specification (under 5,000 tokens), Claude Code skills (content stays in context) | SKILL.md holds the mental model, ground rules, the checklist, the step table, feedback loops, subagent policy, gotchas and file index (under 200 lines). Each step is its own file. | `npm run check` (300-line project budget, 5,000-token estimate) |
| References one level deep | Anthropic best practices, Specification | Every step, reference and document template is linked directly from SKILL.md; Markdown files sit at most one folder below it. | `npm run check` |
| Tell the agent when to load each file | agentskills.io best practices | The step table says when each step file is read and when it is done; reference files say in which steps they are used. | review |
| Table of contents in long reference files | Anthropic best practices (over 100 lines) | `references/*.md` start with "## Contents". | `npm run check` |
| Checklist for multi-step work | Anthropic best practices, agentskills.io best practices | SKILL.md has a copyable 18-step checklist; step 17 has a document checklist (Spec Kit files and root documents). | `npm run check` (warning) |
| Feedback loops: validate, fix, repeat | Anthropic best practices, agentskills.io best practices | `check-plugin.mjs` (manifest and folder), `fake-streamdock.mjs` (registration and image sizes end to end), `svg-tools.mjs check` (icons); each step ends with "Done when". | tests |
| Scripts for deterministic work; solve, don't defer; no magic numbers | Anthropic best practices, Using scripts | Three scripts with `--help`, helpful errors, `--json`, distinct exit codes, no prompts, `--dry-run` where they change things. Constants such as the image sizes and the 10-second timeout carry their reason. | tests |
| Make clear whether to run or read a script | Anthropic best practices | Scripts are always "run"; templates are "copy". | review |
| Do not assume tools are installed; no hidden installs | Using scripts, plugin directory checklist | Scripts use the Node.js standard library only. The optional PNG renderer is an exact version the user agrees to install, and `svg-tools.mjs --browser` uses a browser the user already has instead; the scripts never download or install anything. | tests (`svg-tools` scan), `npm run check` (pinned launchers) |
| Defaults, not menus | agentskills.io best practices | Default stack Python + websocket-client + Pillow + PyInstaller (verified); Node.js only as the escape hatch. Mono control bar by default, colour as opt-in. | review |
| Gotchas in SKILL.md | agentskills.io best practices | "Gotchas (verified on a real device)" lists the non-obvious facts. | review |
| Templates for output formats | agentskills.io best practices, Anthropic best practices | Templates for the Stream Dock parts of every Spec Kit document (constitution, spec, research, design, plan, data model, contracts, quickstart), the repository documents and the final report; Spec Kit's own templates give the structure and are not copied. | review |
| Leave documents in a standard layout | user requirement; Spec Kit | Plugin projects keep the constitution in `.specify/memory/` and each feature's documents in `specs/<NNN-name>/`; Spec Kit is installed only with consent (an exact version), with a by-hand fallback in the same layout. | `npm run check` (one Spec Kit version, pinned installs), evals |
| Plan, validate, execute for risky work | Anthropic best practices | The spec, the feasibility verdict and the plan with its tasks are approved before code, and Spec Kit's analyze runs before implementation; writes to hardware go through an allow-list; real actions need consent. | review, evals |
| Consistent terminology | Anthropic best practices | "MiraBox Stream Dock", "key", "knob", "control bar", "property inspector", "context" throughout. | `npm run check` (Stream Deck, Mirabox) |
| No time-sensitive statements | Anthropic best practices | Facts are tied to versions (Stream Dock 3.10.206), not dates relative to now; nothing says what was true "when this was written" or "currently". | `npm run check` (errors: dates relative to now, "when this was written", "in development", "still being built", "was being written"; warnings to read: "currently", "for now", a bare "is being built") |
| Forward slashes in paths | Anthropic best practices | All skill-relative paths use `/`. Windows paths appear only where they describe the user's machine (`%APPDATA%\...`). | `npm run check` |
| Paths relative to the skill folder | Using scripts, Claude Code skills (`${CLAUDE_SKILL_DIR}`) | SKILL.md defines `$SKILL_DIR` as `${CLAUDE_SKILL_DIR}` (or the folder the file was read from) and every command uses it. | `npm run check` (script names exist) |
| Test with the models and surfaces you target | Anthropic best practices, plugin directory checklist | Dry run with a fresh agent; evals ready for `claude plugin eval` or skill-creator runs with and without the skill (not yet run across models: see below). | manual |

## Distribution: what each installer discovers

| Installer | Discovers | Consequence for this layout |
|---|---|---|
| Claude Code plugin (`/plugin install`) | the plugin folder named by the marketplace entry (`./plugin`); its `skills/` | Only `plugin/skills/building-streamdock-integrations` is loaded. Users get only the plugin folder, so the skill holds everything it needs. |
| `npx skills add` | a root `SKILL.md`; `skills/`, `.claude/skills/`, `.agents/skills/` and other agent folders; the `skills/` folder of every local plugin in `.claude-plugin/marketplace.json` | `plugin/skills/` is found through the marketplace entry. The repository's own runbooks in `.claude/skills/` would be found too, so they carry `metadata.internal: "true"`, which hides them unless `INSTALL_INTERNAL_SKILLS=1`. |
| `npx mirabox-streamdock-plugin-skills` | the `plugin/skills/` folder inside the npm package | The `files` whitelist publishes `bin/`, `lib/` and `plugin/skills/` only; `npm run pack:check` fails on anything else. |

Install targets of the npm installer follow documented conventions: Claude Code's personal skills folder
(`~/.claude/skills`, or `$CLAUDE_CONFIG_DIR/skills` since that variable moves the configuration folder) and
project folder (`.claude/skills`), and the shared `~/.agents/skills` / `.agents/skills` that Codex documents and
the skills CLI uses for its "universal" group of agents.

## What the automated check enforces

`npm run check` (`scripts/check-skills.mjs`), tested in `test/check-skills.test.mjs`:

- Distributable skill: name rules; description rules (length, third person, "Use when", no angle brackets);
  specification-only fields; string metadata; `metadata.version` equals the package version; body budget (300
  lines, about 5,000 tokens); a checklist; every supporting Markdown file linked from SKILL.md and at most one
  folder deep (files inside a template folder such as `assets/python/` are copied into the user's project, not
  read as instructions, and are exempt); every relative link resolves; "## Contents" in long step and reference files; script and asset
  paths named in the text exist; no Windows-style skill paths; no time-sensitive wording; "Stream Dock" and
  "MiraBox" spelled consistently.
- Internal skills (`.claude/skills/*`): name and description rules, and `metadata.internal: "true"`.
- Facts are labelled: macOS-only facts carry "upstream" or "CI only" (`test/template-files.test.mjs`), and
  platforms that cannot be tried get a written test procedure (step 14).
- Plugin folder, after the plugin directory's pre-submission checklist: manifest name format and reserved names,
  description / author / version / licence, "unofficial" in the display name and description, ASCII display name,
  no paths climbing out of the folder; a README of at least 40 words whose first paragraph says the plugin is
  unofficial and not affiliated with MiraBox; a licence; no symbolic links, system files, invalid Windows or
  macOS names, case-only name clashes, registry configuration files, `node_modules`, or `package.json` beside a
  lockfile; at most 512 files; files that are not images under 256 KiB; no binaries other than images and fonts;
  images only as Markdown images in the README; every package launcher pinned to an exact version (`npx`,
  `bunx`, `pnpm dlx`, `uvx` and `uv tool run` (never accepted), `pipx run`, `uv run` only with `--frozen` / `--locked`, installs only of exact
  versions, `uv tool install` included); no download piped into a shell; nothing that looks like a real credential.
- Repository: one version in `package.json`, `plugin.json`, `marketplace.json` (metadata and entry), the SKILL.md
  metadata and the latest CHANGELOG section; one Spec Kit version (the one `references/spec-kit.md`
  installs) in every install pin, "specify-cli x.y.z", "Spec Kit x.y.z" (any case, hyphen or "version"),
  spec-kit link or tag and "must report x.y.z" (other wordings are not recognised) in the plugin folder, README.md, `docs/publishing.md`, `docs/best-practices.md`, `docs/spec-kit.md` and
  the evaluations; the marketplace entry name equals `plugin.json`'s; `plugin/LICENSE`
  equals `LICENSE`; at least three complete evaluations naming the skill.

Also automated: `npm test` (the scripts, the installer, the Python template's own tests and a fake Stream Dock run
against it), `npm run pack:check`, actionlint, and `claude plugin validate` for the plugin and the marketplace.

## What is not automated

- Running the evaluations with and without the skill on several models (Haiku, Sonnet, Opus) and grading them.
  `evals/evals.json` is ready for skill-creator; copy it into the skill folder of a scratch install, since
  skill-creator reads `evals/evals.json` inside the skill directory.
- Trigger-rate measurement with `evals/trigger-queries.json` (skill-creator's description optimisation).
- The plugin directory's own validation, security scan and policy review, which run in the developer portal.
- Hardware facts: they come from the plugins listed in `references/hardware-notes.md`, not from this repository's
  CI.
