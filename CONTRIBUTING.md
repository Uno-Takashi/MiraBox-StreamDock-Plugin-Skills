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

## Dev Container

`.devcontainer/` gives the same environment as CI (Node.js, uv for the Python template's tests, gh, Claude Code,
and rtk, which the maintainer's Claude settings use). Feature versions are locked in `devcontainer-lock.json`;
uv and rtk are pinned to exact versions, while the GitHub CLI, Node.js (LTS) and Claude Code install their current
release when the container is built.

It mounts two folders from your home folder so the tools stay signed in across rebuilds:

| Host folder | In the container | Why |
|---|---|---|
| `~/.claude` (`%USERPROFILE%\.claude` on Windows) | `/home/vscode/.claude` | Claude Code's login and settings |
| `~/.config/gh` (`%USERPROFILE%\.config\gh`) | `/home/vscode/.config/gh` | the GitHub CLI's login, also used for git push |

and keeps npm's cache in a Docker volume. If the folders do not exist, the container creates them empty before it
starts, so it starts without them; sign in inside the container if you want to use those tools. To not share your
logins, remove the two bind mounts from your local copy of `devcontainer.json`. The tests never touch these
folders: they use temporary home directories.

## Releases

Maintainers follow `.claude/skills/release/SKILL.md`.
