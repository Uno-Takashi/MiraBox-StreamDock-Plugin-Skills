# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Copilot and others) working on this repository. Humans: see
[README.md](README.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## What this is

A collection of agent skills (one so far, `building-streamdock-integrations`) that teach an agent to build MiraBox
Stream Dock plugins connected to other services. It ships three ways: the Claude Code plugin in `plugin/`
(submitted to the Claude plugin directory), the `skills` CLI (which finds `plugin/skills/` through
`.claude-plugin/marketplace.json`), and the npm package `mirabox-streamdock-plugin-skills` (`bin/`, `lib/`).
Unofficial: not affiliated with MiraBox.

## Commands

```bash
npm ci
npm run check        # skill rules, plugin-directory rules, links, versions (scripts/check-skills.mjs)
npm test             # node:test, Node 24+; runs the Python template's tests when uv is installed
npm run pack:check   # npm package contents (scripts/check-pack.mjs)
```

## Layout

- `plugin/skills/building-streamdock-integrations/`: the distributable skill. `SKILL.md` (short: workflow,
  checklist, ground rules, gotchas, index), `steps/` (one file per step), `references/`, `assets/` (templates,
  including a Python plugin with tests), `scripts/` (Node.js, standard library only).
- `plugin/.claude-plugin/plugin.json`, `plugin/README.md`, `plugin/LICENSE`: the plugin folder's own files.
- `.claude-plugin/marketplace.json`: the repository's marketplace (`uno-takashi`).
- `bin/cli.mjs`, `lib/installer.mjs`: the npm installer.
- `scripts/`, `test/`, `evals/`, `docs/`: checks, tests, evaluations, documentation (not distributed).
- `.claude/skills/maintenance`, `.claude/skills/release`: runbooks for this repository (`/maintenance`,
  `/release`), marked `metadata.internal: "true"` so they are never distributed.

## Rules

- **Skill authoring.** Follow [docs/best-practices.md](docs/best-practices.md). Keep SKILL.md under 300 lines;
  every supporting Markdown file is linked from SKILL.md and sits at most one folder below it; long reference
  files start with "## Contents"; third-person description with "Use when"; only specification frontmatter
  fields; no time-sensitive wording; forward slashes. `npm run check` enforces the measurable parts.
- **Facts.** Every statement about Stream Dock is either verified on a device (say which device, OS and Stream
  Dock version) or marked upstream with its source. Do not add guesses. Never copy code from private projects;
  write fresh, generic examples.
- **Spec Kit.** The skill leaves plugin projects' documents the GitHub Spec Kit way, based on the version in
  [docs/spec-kit.md](docs/spec-kit.md) and `plugin/skills/building-streamdock-integrations/references/spec-kit.md`.
  Change the version in every file at once (`npm run check` fails while they disagree) and only after trying it
  in a temporary folder; never run `specify init` in this repository.
- **Plugin folder rules** ([docs/publishing.md](docs/publishing.md)): no symbolic links, binaries, lockfile
  installs, registry configuration, unpinned launchers, or real credentials; files under 256 KiB; the README's
  first paragraph says "unofficial" and "not affiliated with MiraBox". Do not create files inside `plugin/` while
  testing (run the Python template from a copy or with `uv run --no-project`; set `PLUGIN_LOG_DIR`).
- **Scripts** never download or install anything, never read credential files, take flags (no prompts), and have
  `--help`, helpful errors and tests in `test/`.
- **Safety.** Never install into the real `~/.claude`, `~/.agents` or other agent folders while testing: use
  temporary HOME and project directories. Never open `.env` or `credentials.env` files. Do not push, tag or publish without the user.
- **Versions** agree in `package.json`, `plugin/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`
  (metadata and entry), the SKILL.md `metadata.version` and CHANGELOG.md (`npm run check`).
- **Language.** English everywhere; "MiraBox Stream Dock" with a capital B in prose. Conventional Commits.
- **Evaluations.** When behaviour changes, update `evals/evals.json`.
