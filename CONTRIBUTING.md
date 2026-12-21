# Contributing

Thank you for helping. Issues and pull requests are welcome, in English.

## Propose a step or fix a fact

Open an issue with the "Step proposal" template, or a pull request. Say which step or reference file it touches
and give the evidence:

- **Verified on a device**: the Stream Dock model, the Stream Dock version, the OS, and what you saw (a log line,
  a screenshot, the plugin code that did it).
- **Upstream**: a link to the MiraboxSpace SDK, wiki or skill that says so.

Facts are marked "verified" or "upstream" in `references/hardware-notes.md`; keep that distinction. If upstream
and a device disagree, write down both and the rule that follows.

## How the skill is written

Read [docs/best-practices.md](docs/best-practices.md) first. In short:

- `SKILL.md` stays short (under 300 lines): workflow, checklist, ground rules, gotchas and the file index.
- One file per step in `steps/`, lookup material in `references/`, templates in `assets/`; every one of them is
  linked from `SKILL.md`, and Markdown files sit at most one folder below it.
- Third-person, specific frontmatter description; only Agent Skills specification fields.
- No time-sensitive wording, forward slashes in skill paths, consistent terms ("MiraBox Stream Dock", key, knob,
  control bar, property inspector).
- Scripts use the Node.js standard library only, never install or download anything, take flags (no prompts),
  print helpful errors and have `--help`.
- The `plugin/` folder follows the Claude plugin directory's rules: see [docs/publishing.md](docs/publishing.md).
- When behaviour changes, update `evals/evals.json` (and add a scenario for new behaviour).

## Checks

Run before every pull request:

```bash
npm ci
npm run check        # skill and plugin-directory rules, links, versions
npm test             # needs Node.js 22+; install uv to include the Python template's tests
npm run pack:check   # the npm package contents
```

CI also runs actionlint and `claude plugin validate`. Add a `CHANGELOG.md` entry under "Unreleased" for
user-visible changes. Commit messages follow Conventional Commits.

## Releases

Maintainers follow `.claude/skills/release/SKILL.md`.
