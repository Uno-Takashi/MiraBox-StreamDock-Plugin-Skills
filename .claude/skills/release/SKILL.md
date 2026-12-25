---
name: release
description: Publishes a new version of the MiraBox Stream Dock plugin skills. Chooses the version (Semantic Versioning, still 0.x), bumps it in package.json, the Claude Code plugin manifest, the marketplace file, the SKILL.md metadata and CHANGELOG.md, merges the release pull request once CI is green, pushes the vX.Y.Z tag after asking, watches the release workflow publish to npm with provenance and create the GitHub release, and verifies both. Then goes through the directories that need the user (the Claude plugin directory, skills.sh, any other) and asks about each one separately. Use when asked to release, publish a version, cut vX.Y.Z or tag a release, or when the maintenance runbook decides to publish a patch release.
disable-model-invocation: true
metadata:
  internal: "true"
---

# release — publish vX.Y.Z

Publishing details (trusted publishing, the first publish, the directories) are in
[docs/publishing.md](../../../docs/publishing.md); read it first.

- A release is public and cannot be fully taken back: an npm version can never be reused, even after it is
  unpublished, the tag is cached, and Claude Code users receive the new `version` on their next update. **Ask**
  where this file says **ask** (`AskUserQuestion`; when running as a subagent, stop there and return the question
  as "waiting for the user"). Decide everything else yourself.
- Never push to `main` directly; the version bump goes through a pull request. Merge only when every CI check is
  green (`gh pr merge --merge`), never with a red or pending check.
- Never move or delete a pushed tag, never unpublish, never edit a published release's files. A broken release is
  fixed by the next patch version (§7).
- Never publish by hand: npm publishing happens only in `.github/workflows/release.yml` (trusted publishing, no
  token). Never ask for an npm token. Directory listings are done by the user (§6).
- Anything that runs Claude Code or installs skills uses a temporary `HOME` and `CLAUDE_CONFIG_DIR`, never the
  real `~/.claude`.
- `<V>` is the new version without the `v` (`0.2.0`), `<T>` the tag (`v0.2.0`), `<P>` the previous tag
  (`git describe --tags --abbrev=0`, none before the first release).

## 1. Prepare

1. On `main`, clean and up to date: `git status` clean (if not, **ask**; do not touch it), `git fetch origin --tags`,
   `git switch main && git pull --ff-only`, `npm ci`.
2. Nothing half-done: `gh pr list --state open` (open PRs meant for this release are merged first; **ask** if
   unsure) and the last CI run on `main` is green (`gh run list --branch main --workflow CI --limit 1`).
3. See what changed since `<P>`: `git log --oneline <P>..HEAD` and the `## [Unreleased]` section of `CHANGELOG.md`.
   What reaches users is what ships: `plugin/` (the skill, its steps, references, assets including the Python
   template, scripts, and the plugin manifest), `bin/` and `lib/` (the npm installer), and the install
   instructions in the READMEs. `.github/`, `.claude/skills/` (these runbooks), `test/`, `evals/` and the
   maintainer docs do not. If nothing user-visible changed, say so and stop: no release needed.
4. Has the package ever been published? `npm view mirabox-streamdock-plugin-skills version` (E404: never). If
   not, this is the first release: trusted publishing can only be configured for a package that exists, so the
   user publishes `<V>` by hand (docs/publishing.md). If it has, but no version has provenance yet
   (`npm view mirabox-streamdock-plugin-skills@<P> dist.attestations` prints nothing), this is the first
   release from CI: the user creates the trusted publisher right before the tag. Plan for either in §4.

## 2. Choose the version

Semantic Versioning, read for this project (still `0.x`, so a breaking change bumps the minor):

| Change since `<P>` | Bump |
|---|---|
| Fixes only: corrected facts in steps or references, template or script bug fixes, installer fixes, security updates of the template's dependency versions | patch `0.1.0 -> 0.1.1` |
| New steps, references, assets or scripts; new installer commands or options; a changed workflow the agent follows; a changed skill `description` (it changes when the skill triggers) | minor `0.1.1 -> 0.2.0` |
| Breaking: a renamed or removed skill (`building-streamdock-integrations`), plugin (`mirabox-streamdock-plugin-skills-unofficial`) or marketplace (`uno-takashi`); removed installer commands or flags; a higher Node.js minimum in `engines` | minor while `0.x` (major from `1.0.0`) |

Never rename the skill, the plugin or the marketplace without calling it breaking: installed copies and
`/plugin install mirabox-streamdock-plugin-skills-unofficial@uno-takashi` stop matching. **Ask**
"Release <T> (<patch/minor>: <one-line summary>)?" and wait for the answer.

## 3. The release pull request (`release/<T>`)

If every version field already says `<V>` and `CHANGELOG.md` already has its section (the first release, or a PR
that prepared it), skip to step 6 with that PR merged.

1. `git switch -c release/<T>` from the fresh `main`.
2. Bump `<V>` everywhere; `npm run check` fails until they all agree:
   - `package.json` `version`: `npm version <V> --no-git-tag-version` (also updates `package-lock.json`)
   - `plugin/.claude-plugin/plugin.json` `version`: Claude Code compares it with the installed copy to decide
     whether users get an update, so a release without it never reaches plugin users
   - `.claude-plugin/marketplace.json`: `metadata.version` and the plugin entry's `version`
   - `plugin/skills/building-streamdock-integrations/SKILL.md` frontmatter `metadata.version`
   - `CHANGELOG.md`, the top released section (next step)
3. `CHANGELOG.md` (Keep a Changelog): move the `## [Unreleased]` entries into a new
   `## [<V>] - <today, YYYY-MM-DD>` section below an empty `## [Unreleased]`, grouped as `Added` / `Changed` /
   `Fixed` / `Security` / `Removed`, in words a user understands. Update the links at the bottom:
   `[Unreleased]: .../compare/<T>...HEAD` and add `[<V>]: .../compare/<P>...<T>`. The release workflow copies this
   section into the release notes and fails if it is missing or empty.
4. If the install instructions (`README.md`, `plugin/README.md`), the requirements (Node.js, Python, uv) or
   docs/publishing.md changed with this release, check that they are true now.
5. Checks, all of them passing (the same as the `checks` job in `.github/workflows/ci.yml`):
   ```bash
   cc_version="$(sed -n 's/^ *CLAUDE_CODE_VERSION: *//p' .github/workflows/ci.yml)"
   al_version="$(sed -n 's/.*actionlint-py==\([0-9.]*\).*/\1/p' .github/workflows/ci.yml | head -1)"
   npm ci && npm run check && npm test && npm run pack:check   # Node 24+, with uv installed
   uvx --from "actionlint-py==$al_version" actionlint .github/workflows/*.yml
   tmp="$(mktemp -d)"
   HOME="$tmp" CLAUDE_CONFIG_DIR="$tmp/.claude" DISABLE_AUTOUPDATER=1 \
     npx -y "@anthropic-ai/claude-code@$cc_version" plugin validate ./plugin
   HOME="$tmp" CLAUDE_CONFIG_DIR="$tmp/.claude" DISABLE_AUTOUPDATER=1 \
     npx -y "@anthropic-ai/claude-code@$cc_version" plugin validate .
   ```
   Look at the file list of `npm pack --dry-run` too: only `bin/`, `lib/`, `plugin/skills/` and the standard
   files, no `.venv`, `__pycache__` or `.pytest_cache`.
6. Commit `chore(release): <T>`, push, open the PR (fill in `.github/pull_request_template.md`; list the
   user-visible changes). Wait for CI: the checks and the installer matrix (Windows, macOS, Linux on Node 24 and
   26) must pass. Then merge with `gh pr merge --merge` and `git switch main && git pull --ff-only`.
7. Wait for the CI run on `main` at the merge commit too (`gh run list --branch main --workflow CI --limit 1`): it is
   the last one with macOS before the tag, since the release run leaves macOS out. A macOS job cancelled because no
   runner was free (no steps, annotation "not acquired by Runner") is rerun with `gh run rerun <id> --failed`.

## 4. Tag and push (ask)

**First release only** (§1.4): **ask** the user to turn on 2FA on the npm account, to create the GitHub
environment `npm` (required reviewer, tags `v*`), and to publish `<V>` by hand from a clean checkout of the merge
commit with `npm publish --access public --provenance=false`, as docs/publishing.md describes. Do not ask for the
trusted publisher yet: a new one expires unless it publishes within 2 days, and this version never uses it. Wait
until they confirm; `npm view mirabox-streamdock-plugin-skills@<V> version` must print `<V>`.

**First release from CI** (§1.4): just before the tag, **ask** the user to create the trusted publisher on
npmjs.com with the values in docs/publishing.md (owner `Uno-Takashi`, repository, workflow `release.yml`,
environment `npm`, `npm publish` allowed) and to confirm, then push the tag in the same session.

**Ask** "Push the tag <T>? This publishes <V> to npm and creates the GitHub release." (unless the user already said
so for this version). Then, on `main` at the merge commit of §3:

```bash
git tag -a <T> -m "<T>"
git push origin <T>
```

This starts `.github/workflows/release.yml`: it runs the CI workflow on the tag, without its macOS jobs
(§3.7), then the `publish` job in the `npm` environment checks that the tag equals `v` + the package.json version,
writes the notes from `CHANGELOG.md`, packs the tarball, publishes to npm through trusted publishing with provenance (skipped when `<V>` is already on
npm, as after a first publish by hand), and creates the GitHub release with the tarball attached. If the `npm`
environment requires a reviewer, tell the user to approve the deployment on the run's page.

Watch the run until it ends: get the id from `gh run list --workflow Release --limit 1`, then
`gh run watch <id> --exit-status` (in the background).

## 5. Check the release

1. npm: `npm view mirabox-streamdock-plugin-skills@<V> version` prints `<V>`, and
   `npm view mirabox-streamdock-plugin-skills dist-tags.latest` prints `<V>`.
2. Provenance: the package page (https://www.npmjs.com/package/mirabox-streamdock-plugin-skills) shows a
   provenance section for `<V>` that links to this repository's Release run for `<T>`. Check the signatures in a
   throwaway project:
   ```bash
   tmp="$(mktemp -d)" && cd "$tmp" && npm init -y >/dev/null \
     && npm install --ignore-scripts --no-audit --no-fund "mirabox-streamdock-plugin-skills@<V>" \
     && npm audit signatures; cd - >/dev/null
   ```
   It reports a verified registry signature and a verified attestation. A version the user published by hand has
   no attestation; that is expected, say so in the report. After the first version published from CI, **ask**
   the user once to set the package's Publishing access to "Require two-factor authentication and disallow
   tokens" (docs/publishing.md); trusted publishing keeps working.
3. GitHub release: `gh release view <T> --json name,isDraft,isPrerelease,assets,body` shows a release that is
   neither a draft nor a pre-release, with one asset `mirabox-streamdock-plugin-skills-<V>.tgz` and the CHANGELOG
   section as its notes.
4. Same contents: `gh release download <T> --dir <new empty dir>`, then compare `shasum <file>` (SHA-1) with
   `npm view mirabox-streamdock-plugin-skills@<V> dist.shasum`. If they differ, compare the file lists
   (`tar -tzf`) and report it; replace nothing.
5. The three install methods from what was published, each in a temporary directory with a temporary `HOME`
   (the commands are in the maintenance runbook, §6, with the published sources, run outside the repository):
   the npm installer (`npx -y mirabox-streamdock-plugin-skills@<V>`), the Claude Code plugin from
   `Uno-Takashi/MiraBox-StreamDock-Plugin-Skills` (`plugin list` shows `<V>`), and `npx skills add` (offers
   `building-streamdock-integrations` only, never `maintenance` or `release`).

## 6. Directories that need the user (ask each one separately)

These use the user's accounts, so the agent never submits anything. For each target, **ask** separately whether
to do it now, prepare what the user needs, and write the answer in the report. Details: docs/publishing.md.

1. **Claude plugin directory.** **Ask** the user whether the plugin is listed and what the listing tracks. A
   listing that tracks the default branch picks up `<V>` by itself; one that tracks a release tag stays on the
   old tag, since tags never move, so the user changes the submission's Settings, Tracked branch or tag, to
   `<T>`. With auto-publish off, the user also publishes the passing version in the portal. Either way, check
   later that the listing shows `<V>` ("pending" in the report until it does). If it is not listed yet, or the
   directory asks for a re-validation, the user submits or re-validates it in the developer portal at
   https://claude.ai/directory/manage. Before asking the user to submit, go through the pre-submission checklist
   (https://claude.com/docs/plugins/pre-submission-checklist.md) and run, with `cc_version` and the temporary
   `HOME` set as in §3.5,
   `npx -y "@anthropic-ai/claude-code@$cc_version" plugin validate ./plugin --profile directory --strict`; give the
   user the results. The listing icon is taken only once, the first time the plugin is saved or submitted.
2. **skills.sh.** Listed automatically from installs with
   `npx skills add Uno-Takashi/MiraBox-StreamDock-Plugin-Skills`; there is nothing to submit. The user may check
   the listing.
3. **Any other directory** the user names (agent skill or plugin catalogs): ask whether they want to be listed
   there. The user submits; the agent prepares the text from `plugin/README.md`, says "Unofficial; not affiliated
   with or endorsed by MiraBox", and never uses MiraBox logos.

## 7. If something went wrong

- **The release workflow failed before publishing** (a check, the tag check, the notes): nothing was published
  except the tag. Fix the cause in a PR. If the fix changes what ships, use the next patch version (new tag); do
  not move the pushed tag. A transient failure (runner, network): `gh run rerun <id> --failed`.
- **npm refused the trusted publish** (no trusted publisher, OIDC errors): the configuration on npmjs.com does not
  match this repository, the workflow file `release.yml` or the environment `npm` (all case-sensitive), it
  allows only `npm stage publish`, or it expired (created more than 2 days before its first publish). The user
  fixes it there, deleting and creating it again where needed (docs/publishing.md), then
  `gh run rerun <id> --failed`. Never add an `NPM_TOKEN` instead.
- **npm publish worked but the GitHub release failed**: `gh run rerun <id> --failed`; the publish step sees that
  `<V>` is on npm and skips to the release.
- **A published version is broken**: never unpublish. **Ask** whether the user wants to deprecate it (the user
  runs `npm deprecate mirabox-streamdock-plugin-skills@<V> "<reason>; use <next version>"` with their own npm
  login) and whether to mark the GitHub release as a pre-release or add a warning to its notes
  (`gh release edit <T> --prerelease` / `--notes-file`). Then release the next patch version.

## 8. Report

```markdown
## release <T>
- Version: <P> -> <T> (<patch/minor>), PR #<n>
- npm: mirabox-streamdock-plugin-skills@<V>, latest (provenance verified / published by hand, no provenance)
- GitHub release: <url> (tarball matches npm: yes / no)
- Install checks: npm installer <PASS/FAIL> · Claude Code plugin <PASS/FAIL> · skills CLI <PASS/FAIL>
- Directories: Claude plugin directory <picked up / tag changed by the user / submitted by the user / pending /
  not now> · skills.sh <listed / not yet> · other <name: done by the user / not now>
- Notes: <anything the user should know: follow-ups, untested parts>
```

Then clean up: delete the merged `release/<T>` branch locally (`git branch -d release/<T>`) and the temporary
directories.
