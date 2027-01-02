---
name: maintenance
description: Periodic maintenance of the MiraBox Stream Dock plugin skills repository. Fixes known vulnerabilities first (npm and the Python template's locked dependencies), then updates the Dev Container features, the GitHub Actions pinned to commit SHAs, the Node.js versions and the tool versions pinned in CI, reviews the upstream sources (the MiraboxSpace SDK and Plugin Builder, GitHub Spec Kit releases, the skill authoring guidance, the Agent Skills specification, the skills CLI discovery rules and the Claude plugin directory checklist) and reports what changed without adopting it blindly, re-verifies the three install methods in temporary directories, runs every check and asks whether to publish a patch release. Use when asked for maintenance, to update the dependencies or the toolchain, for security patches or an upstream review, or when called by bulk-maintenance.
metadata:
  internal: "true"
---

# maintenance — security fixes, toolchain updates, upstream review

- Working directory `<W>` is `.maintenance/` at the repository root (git-ignored): notes, logs, worktrees.
- `<D>` is today's date (`date +%F`), used in branch names. `<TPL>` is the Python template,
  `plugin/skills/building-streamdock-integrations/assets/python`.
- **Ask** only where this file says **ask** (`AskUserQuestion`; when running as a bulk-maintenance subagent,
  stop there and return the question as "waiting for the user"). Decide everything else yourself and explain
  the decision in the pull request.
- Small pull requests, one per section below (§2–§5), Conventional Commits, never push to `main` directly.
  Always branch from a fresh `origin/main` (`git fetch origin` first).
- **Merging**: once every CI check is green, merge with `gh pr merge --merge`. Never merge red or undecided PRs.
- Only use versions published at least a day ago (Dependabot `cooldown`; for npm check
  `npm view <package> time --json`, for PyPI the upload time on the project page).
- Never use the real `~/.claude`, `~/.agents` or a real project to try installs: every install runs with a
  temporary `HOME` and `CLAUDE_CONFIG_DIR` (§6). Never touch a real Stream Dock device or service: the skill's
  tests use fakes.
- Facts added to the skill are marked as hardware-verified (device and software version) or upstream (with a link),
  as the pull request template asks.

## 1. Prepare

1. `git status` must be clean on `main`; `git pull --ff-only`. If not clean, **ask** (do not touch it).
2. `mkdir -p .maintenance` and `npm ci`.
3. Record the current state in `<W>/before.md`: `node --version`, `npm --version`, `uv --version`, `npm outdated`
   (exits 1 when something is outdated), the features in `.devcontainer/devcontainer.json`, every `uses:` line in
   `.github/workflows/*.yml`, `CLAUDE_CODE_VERSION` and the `actionlint-py==` version in `ci.yml`, the npm version
   installed by `release.yml`, the Python pins in `test/template.test.mjs`, and the date of the last
   upstream review (`git log -1 --format=%cs --grep='upstream'`, or the previous `<W>` report).
4. Open pull requests: `gh pr list --state open`. Dependabot PRs (npm, github-actions, devcontainers) are handled in
   the matching section (merge as is when CI is green; if your PR supersedes one, comment "included in #<yours>"
   and close it). Do not touch PRs opened by people.

## 2. Security first (`fix/security-<D>`)

1. npm:
   ```bash
   npm audit --omit=dev    # what the npm package ships: must be empty
   npm audit               # the development tools as well
   ```
   The installer and the skill's scripts use only the Node.js standard library, so `--omit=dev` has nothing to
   report; a finding there means a runtime dependency crept in, which is a bug of its own.
2. The Python template's dependencies. The template ships no lockfile (each plugin locks its own project); the
   versions it is tested with are the exact pins in `test/template.test.mjs` (`WITH` and `RUFF`). Audit those:
   ```bash
   node -e "const t=require('fs').readFileSync('test/template.test.mjs','utf8');console.log([...t.matchAll(/\"([\w.-]+==[\w.]+)\"/g)].map(m=>m[1]).join('\n'))" > .maintenance/template-req.txt
   uvx --managed-python --python 3.12 pip-audit -r .maintenance/template-req.txt
   ```
   Python 3.12 is the template's version. `--managed-python` makes uv use its own build: the Dev Container's system
   Python is Ubuntu's minimal one, where pip-audit stops with `ModuleNotFoundError: No module named 'http'`.
   If pip-audit stops with `PermissionError: <home>, writable by another user`, give it a private cache:
   `mkdir -p -m 700 .maintenance/xdg && XDG_CACHE_HOME=.maintenance/xdg XDG_DATA_HOME=.maintenance/xdg XDG_CONFIG_HOME=.maintenance/xdg uvx --managed-python --python 3.12 pip-audit -r .maintenance/template-req.txt`
   (and mention the home directory's permissions in the report).
3. GitHub's view: `gh api repos/{owner}/{repo}/dependabot/alerts --jq '.[] | select(.state=="open") | [.security_advisory.severity, .dependency.package.name, .dependency.manifest_path, .security_advisory.summary] | @tsv'`
   (if the API refuses, note it in the report).
4. Fix every package with a fix: npm dev dependencies with `npm install -D --save-exact <name>@<fixed version>`;
   the template by raising the lower bound in `<TPL>/pyproject.toml` to the fixed version and the pin in
   `test/template.test.mjs`. Run §7's checks and merge this PR before anything
   else. A vulnerability without a fix: write it down for the report with what it affects (plugins built from the
   template, or only this repository's development tools). A fixed template dependency reaches users: §8.

## 3. Dev Container and CI (`ci/maintenance-<D>`)

1. **Dev Container features**: keep `.devcontainer/devcontainer-lock.json` current (the Dependabot devcontainers
   PR, or `devcontainer upgrade --workspace-folder .`), and update the exact uv and rtk versions pinned in
   `devcontainer.json` to releases at least a day old (`test/devcontainer.test.mjs` checks they stay pinned). A new
   feature major: read its release notes and update `devcontainer.json`. A newer Ubuntu LTS tag of
   `mcr.microsoft.com/devcontainers/base` is a candidate too.
2. **GitHub Actions** are pinned to commit SHAs with the version in a comment. For each `uses:`, find the latest
   release (`gh api repos/<owner>/<action>/releases/latest --jq .tag_name`), resolve its commit (follow an
   annotated tag: `gh api repos/<o>/<a>/git/refs/tags/<tag>`, then `git/tags/<sha>` if the object is a tag), and
   update the SHA and the comment in every workflow. Read the release notes for renamed inputs. Run
   `uvx --from actionlint-py==<version in ci.yml> actionlint .github/workflows/*.yml`.
3. **Merging**: no CI builds the Dev Container, and a container cannot rebuild itself.
   - Lockfile-only changes, feature minor/patch updates and Actions updates: merge when CI is green (the CI
     matrix runs on Windows, macOS and Linux, so the Actions themselves are exercised; `release.yml` uses the same
     Actions and is checked by actionlint).
   - A base image or feature major goes in its own PR, merged only when `devcontainer build --workspace-folder
     <that branch's checkout>` passes on the host. If this session is inside the container, leave the PR open
     and list "rebuild the container to check, then merge" under follow-ups.

## 4. Node.js, dependencies and pinned tools (`chore/deps-<D>`)

1. **Node.js**
   - The `checks` job (`ci.yml`) and the `publish` job (`release.yml`) use the newest Node.js LTS. When a newer
     even release has become Active LTS, move both, the upper entry of the `node-compat` matrix, the skill's
     release workflow template (`node-version` in `plugin/skills/building-streamdock-integrations/assets/release.yml`,
     which reaches users: add a CHANGELOG entry and see §8) and the mentions in the READMEs, docs and runbooks in
     one PR. `npm test` runs on both entries of the `node-compat` matrix.
   - The `node-compat` matrix's lower entry is the lowest Node.js that `engines.node` in package.json allows
     (`>=24`, so `"24"`): the installer and the skill's scripts promise it. Raising it (`engines`, the SKILL.md
     `compatibility` line, the READMEs, the scripts' header comments and the matrix) breaks users on older
     Node.js: **ask** first, do it only when the user agrees, and release it as a minor version.
2. **npm dev dependencies**: `npm outdated`. `@resvg/resvg-js` is pinned exactly (it renders the SVG icons in the
   tests); update with `npm install -D --save-exact @resvg/resvg-js@<version>`, run `npm test`, and look at any
   rendering differences before accepting them.
3. **Versions pinned in CI.** Some are repeated in the docs and these runbooks: after a change, search for the
   old version (`grep -rn --exclude-dir=node_modules --exclude-dir=.git '<old>' .`) and update every hit.
   - `CLAUDE_CODE_VERSION` in `ci.yml`: the latest is `npm view @anthropic-ai/claude-code version`. Run both
     `plugin validate` commands (§7) with the new version, and once with `--profile directory --strict` on
     `./plugin`. New errors: fix `plugin/` in the same PR. New warnings or rules: note them for §5.
   - `actionlint-py` in `ci.yml`: the latest is
     `node -e "fetch('https://pypi.org/pypi/actionlint-py/json').then(r => r.json()).then(j => console.log(j.info.version))"`.
   - npm in `release.yml` (`npm install -g npm@<version>`): the latest is `npm view npm version`. Trusted
     publishing needs 11.5.1 or later; for a new major, read the changelog for publish and provenance changes.
     The `publish` job's Node.js must satisfy the new npm's engines (`npm view npm@<version> engines`; npm 12
     needs `^22.22.2 || ^24.15.0 || >=26.0.0`), and the commands the job runs (`npm ci --ignore-scripts`,
     `npm pack`, `npm view <package>@<version> version`, `npm publish --provenance --access public`) must still
     work: npm 12 rejects unknown flags and changed the `--json` output of `npm pack`, `npm publish` and
     `npm view`. Try them with the new npm from a temporary prefix and a temporary HOME
     (`npm install --prefix <tmp> npm@<version>`, then with `<tmp>/node_modules/.bin` first on `PATH`, since
     `npm run` does not put the running npm there: `npm --version`, `npm publish --dry-run --provenance --access
     public` and `node scripts/check-pack.mjs`). The `publish` job runs `npm run pack:check` with the npm it
     publishes with. Update the version in docs/publishing.md as well.
   - The Python packages of the template and its tests: the exact pins in `test/template.test.mjs` (`WITH`, and
     `RUFF`, which checks the template with ruff as a plugin project would) and the lower bounds in
     `<TPL>/pyproject.toml`. Find the latest of each
     (`node -e "fetch('https://pypi.org/pypi/<name>/json').then(r => r.json()).then(j => console.log(j.info.version))"`),
     update the pins, then `npm test` (it runs the template's pytest suite, ruff and the fake Stream Dock smoke
     run). A newer ruff can bring new default rules or format changes: fix the template, or mark a deliberate
     catch-all with `# noqa: <rule> -- <reason>`, in the same pull request.
     Raise a lower bound only when the template needs the newer version. Majors deserve care: Pillow (key images
     and control-bar rendering), websocket-client (the runtime), PyInstaller (the build steps in
     `steps/14-package-and-install.md`), pytest and websockets (the tests and the fake Stream Dock).
4. After the tests, `git status --short` shows no `.venv`, `__pycache__` or `.pytest_cache` under `plugin/`, and
   `npm run pack:check` passes (it fails on unexpected files in the package).

## 5. Upstream review (report, do not adopt blindly) (`docs/upstream-<D>`)

`<since>` is the date of the last review (§1.3). List new commits with
`gh api "repos/<owner>/<repo>/commits?since=<since>" --jq '.[] | [.sha[0:7], .commit.author.date[0:10], (.commit.message | split("\n")[0])] | @tsv'`.

1. **MiraboxSpace/StreamDock-Plugin-SDK**: new manifest keys, events or commands, changed SDK behaviour,
   `Software.MinimumVersion`, new devices or controllers (keys, knobs, the N4 Pro control bar). Describe each
   relevant change in the report. Adopting one means updating the step or reference with the upstream link,
   marked as upstream, in a PR. Behaviour only a device can confirm becomes a follow-up ("needs a hardware
   check"), never a stated fact.
2. **MiraboxSpace/StreamDock-Plugin-Builder**: packaging format, flags, supported systems; the affected step is
   usually `steps/14-package-and-install.md`.
3. **github/spec-kit** (the skill is based on the version in [docs/spec-kit.md](../../../docs/spec-kit.md)):
   `gh api repos/github/spec-kit/releases?per_page=5`. For a newer release read its CHANGELOG section and check
   what the skill relies on (docs/spec-kit.md, "Facts the skill relies on"): the `specify init` options, the
   command names, the layout under `.specify/` and `specs/`, the template headings listed in
   `references/spec-kit.md`, feature numbering and `feature.json`. Adopting a release means trying it in a
   temporary folder (temporary HOME, `UV_TOOL_DIR`, `UV_TOOL_BIN_DIR` and `UV_CACHE_DIR`;
   `uv tool install specify-cli==<x.y.z>`, then in an empty git repository `specify init --here --force
   --non-interactive --integration claude --script sh --ignore-agent-tools` and the dry runs in
   docs/spec-kit.md), then changing the version in one PR. `references/spec-kit.md`'s
   `uv tool install specify-cli==<x.y.z>` is the source; `npm run check` names the other mentions it recognises
   (install pins, "specify-cli x.y.z", "Spec Kit x.y.z", spec-kit links and tags, "must report x.y.z"), and a
   search for the old version (`grep -rn '<old x.y.z>' plugin docs README.md evals`) finds the rest. Expect
   them in `references/spec-kit.md` (the "based on", install, "must report" and init lines), SKILL.md
   (`compatibility`), the templates with a Spec Kit placeholder (`assets/doc-development.md`,
   `assets/report.md`, `assets/speckit-research.md`), `plugin/README.md`, README.md, `docs/publishing.md`,
   `docs/best-practices.md`, `docs/spec-kit.md` (its text and every `github/spec-kit/blob/v…` link) and
   `evals/evals.json`. Add a CHANGELOG entry.
4. **Skill and plugin rules** (the links are in [docs/best-practices.md](../../../docs/best-practices.md)):
   - Anthropic's skill authoring guidance (frontmatter, description style, length, progressive disclosure)
   - the Agent Skills specification at agentskills.io (fields, name rules, limits)
   - vercel-labs/skills (the `npx skills` CLI): where it looks for `SKILL.md`, how `metadata.internal` hides
     skills, which paths it skips; read its commits and README
   - the Claude plugin directory pre-submission checklist,
     https://claude.com/docs/plugins/pre-submission-checklist.md, and what `claude plugin validate --profile
     directory` reports
   When a rule changed, update docs/best-practices.md, [docs/publishing.md](../../../docs/publishing.md) and
   `scripts/check-skills.mjs` (with a test in `test/`) in one PR, then fix what the new rule flags in the skill.
5. Write the findings to `<W>/upstream-<D>.md` and the report. The PR (or an empty-diff note in the report when
   nothing changed) carries "upstream" in its title so the next review finds the date.

## 6. Re-verify the three install methods (temporary directories only)

Run as one Bash call from the repository root, so the exported variables hold for every command:

```bash
repo="$PWD"; tmp="$(mktemp -d)"
cc_version="$(sed -n 's/^ *CLAUDE_CODE_VERSION: *//p' .github/workflows/ci.yml)"
export HOME="$tmp/home" CLAUDE_CONFIG_DIR="$tmp/home/.claude" DISABLE_AUTOUPDATER=1
mkdir -p "$HOME" "$tmp/project"
cc() { npx -y "@anthropic-ai/claude-code@$cc_version" "$@"; }
# 1. npm installer
node bin/cli.mjs install --dir "$tmp/skills" && node bin/cli.mjs list --dir "$tmp/skills" \
  && node bin/cli.mjs uninstall --dir "$tmp/skills"
# 2. Claude Code plugin through the marketplace
cc plugin marketplace add "$repo"
cc plugin install mirabox-streamdock-plugin-skills-unofficial@uno-takashi
cc plugin list
# 3. skills CLI (skills.sh)
cd "$tmp/project" && npx -y skills add "$repo" --list
```

Expected: the installer lists `building-streamdock-integrations` and removes it again; `plugin list` shows
`mirabox-streamdock-plugin-skills-unofficial@uno-takashi` at the current version; the skills CLI offers
`building-streamdock-integrations` only, never `maintenance` or `release` (`metadata.internal`). Then check what
users get from the published sources the same way: `npx -y mirabox-streamdock-plugin-skills@latest` instead of
`node bin/cli.mjs`, and `Uno-Takashi/MiraBox-StreamDock-Plugin-Skills` instead of `"$repo"`, in the same Bash
call as the script above (or a new one that sets the same variables and temporary `HOME` first), every command
run from `$tmp/project` (`cd "$tmp/project"` first). Inside the repository npx takes the repository's own package
and fails with `sh: 1: mirabox-streamdock-plugin-skills: not found`. If a command or flag changed (`--help`),
update the READMEs, docs/publishing.md and this section. Remove `$tmp` afterwards.

## 7. Final checks

1. On `main` with everything merged: `git pull --ff-only && npm ci`, then:
   ```bash
   cc_version="$(sed -n 's/^ *CLAUDE_CODE_VERSION: *//p' .github/workflows/ci.yml)"
   al_version="$(sed -n 's/.*actionlint-py==\([0-9.]*\).*/\1/p' .github/workflows/ci.yml | head -1)"
   npm run check && npm test && npm run pack:check   # Node 24+, with uv installed
   uvx --from "actionlint-py==$al_version" actionlint .github/workflows/*.yml
   tmp="$(mktemp -d)"
   HOME="$tmp" CLAUDE_CONFIG_DIR="$tmp/.claude" DISABLE_AUTOUPDATER=1 \
     npx -y "@anthropic-ai/claude-code@$cc_version" plugin validate ./plugin
   HOME="$tmp" CLAUDE_CONFIG_DIR="$tmp/.claude" DISABLE_AUTOUPDATER=1 \
     npx -y "@anthropic-ai/claude-code@$cc_version" plugin validate .
   ```
2. Independent review: give the merged diffs to a `general-purpose` subagent without your conclusions and fix
   what it finds that is real (in a new PR).
3. Run §2's audits again; anything high or critical left goes in the report.

## 8. Release (ask)

If the merged changes reach users (anything under `plugin/`, `bin/` or `lib/`: a corrected step from the upstream
review, a security fix in the template's lock file, an installer fix), **ask** "Publish v<next patch> with these
updates?". Changes only in `.github/`, `.claude/`, `.devcontainer/`, `test/`, `evals/` or the maintainer docs need
no release. If yes, follow [the release skill](../release/SKILL.md) (`/release`) with the patch version already
chosen: the version bump PR, the tag, the release workflow, the checks of what was published, and the questions
about the directories. Put its report line in §9.

## 9. Report

End with this (when called by bulk-maintenance, put its summary first):

```markdown
## maintenance <D>
- Security: fixed <packages / none>; left <package, severity, what it affects, why / none>
- Merged PRs: #<n> <title> …
- Left open: #<n> <title> — <reason>
- Versions: Node.js (CI) · lowest Node in the matrix (engines) <kept / raised> · @resvg/resvg-js · CLAUDE_CODE_VERSION ·
  actionlint-py · npm in release.yml · template packages (majors only) · Actions · Dev Container features
- Upstream: StreamDock-Plugin-SDK <new commits / none> · StreamDock-Plugin-Builder <…> · Spec Kit <v… (based on
  v…) / no new release> · skill authoring /
  agentskills.io / vercel-labs/skills / plugin directory checklist <rule changes / none>
- Install methods: npm installer <PASS/FAIL> · Claude Code plugin <PASS/FAIL> · skills CLI <PASS/FAIL,
  internal runbooks hidden>
- Release: <v<x.y.z> published / not released (why)>
- Gates:
  | Check | Result |
  | --- | --- |
  | npm run check · npm test · npm run pack:check | PASS / FAIL |
  | actionlint · claude plugin validate (plugin, marketplace) | … |
  | CI matrix (Windows, macOS, Linux; Node 24 and 26) | … |
  | devcontainer build (base image / feature major only) | … / SKIP |
- Follow-ups for the user: <rebuild the container · hardware checks for upstream changes · …>
```

## 10. Clean up

- Remove worktrees under `.maintenance/wt/` (`git worktree remove`), and delete merged local branches
  (`git branch -d`).
- Keep `.maintenance/` (the next run compares against `before.md` and the logs). It is git-ignored.
