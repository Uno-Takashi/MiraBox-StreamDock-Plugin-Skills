# Publishing

Where this repository's skill is published, what each target requires, and the steps that need the user. Nothing
here is done by an agent on its own: every step that makes something public is approved by the user first (see
`.claude/skills/release/SKILL.md`). Requirements were checked on 2026-12-22; re-check them before each first
submission.

## Contents

- Overview
- npm
- Claude plugin directory
- The repository's own marketplace
- skills.sh
- Security-scanning directories
- What stays out of the distributable skill

## Overview

| Target | What is published | How | Who acts |
|---|---|---|---|
| npm | package `mirabox-streamdock-plugin-skills` (installer + skill) | `release.yml` on a `v*` tag, with provenance | user: first publish and trusted publishing setup; then tags |
| Claude plugin directory | plugin `mirabox-streamdock-plugin-skills-unofficial` (folder `plugin/`) | submission in the developer portal | user |
| Repository marketplace | the same plugin, marketplace `uno-takashi` | `.claude-plugin/marketplace.json` on the default branch | none after merge |
| skills.sh | the skill | listed from `npx skills add` installs | none |

## npm

1. **First publish, by the user.** npm trusted publishing can only be configured for a package that already
   exists. From a clean checkout of the release commit: `npm login`, then `npm publish --access public`
   (provenance needs CI, so this first version has none; alternatively publish the first version from CI with a
   short-lived granular token stored as an environment secret, then delete the token).
2. **Configure trusted publishing** on npmjs.com (package settings, Trusted publishing, GitHub Actions):
   repository `Uno-Takashi/MiraBox-StreamDock-Plugin-Skills`, workflow `release.yml`, environment `npm`. Create
   the GitHub environment `npm` (optionally with required reviewers). After that, `release.yml` publishes with
   OIDC and provenance and no token; it needs npm 11.5.1 or later, which the workflow installs.
3. **Later versions**: the release runbook bumps the version, merges, and pushes the tag after asking. The
   workflow skips `npm publish` when the version is already on npm (the first one).

## Claude plugin directory

The plugin folder is `plugin/`: it holds `.claude-plugin/plugin.json`, `README.md`, `LICENSE` and the skill. The
directory reads and scans only that folder ([Submit your plugin](https://claude.com/docs/plugins/submit),
[Pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist)).

What the repository already does for the checks:

- `claude plugin validate ./plugin` passes (CI runs it with a pinned Claude Code version), and `npm run check`
  enforces the measurable rules of the checklist: name format, description / author / version / licence, a
  README of at least 40 words, a licence, no symbolic links, system files, registry files or lockfile installs,
  at most 512 files, files under 256 KiB, no binaries, every package launcher pinned, no real credentials.
- The plugin installs nothing and runs nothing on its own (no hooks, no MCP servers). Its scripts are readable
  Node.js files that the agent runs when the skill says so; the plugin README describes everything they run, read
  and fetch, as the security scan expects.
- **Name and brand.** The name `mirabox-streamdock-plugin-skills-unofficial` and the display name "MiraBox Stream
  Dock Plugin Skills (Unofficial)" contain another company's brand. The checklist holds such names for a reviewer
  ("Name matches a known brand"); that is a review, not a block. The word "unofficial" in the name, the display
  name, every description and the README's first paragraph ("not affiliated with or endorsed by MiraBox") is
  there to meet the rule "nothing that presents the plugin as official".

What the user does (a paid claude.ai plan and a role that can submit; GitHub connected on claude.ai with push
access to the repository):

1. **The listing icon** is chosen: `plugin/.claude-plugin/icon.png` (1024x1024), referenced by `"icon"` in
   `plugin.json`; how it was chosen is in [design/README.md](design/README.md). The directory takes the icon only
   once, the first time the plugin is saved or submitted (a square PNG, 512 to 2048 px, under 2 MB), so change it
   before then if at all; `npm run check` checks its shape. Do not use MiraBox's logo.
2. Open [claude.ai/directory/manage](https://claude.ai/directory/manage), **Submit new**, **Plugin bundle**.
3. **Source**: repository `Uno-Takashi/MiraBox-StreamDock-Plugin-Skills`, plugin path `plugin`, branch or tag to
   track (the default branch, or a release tag such as `v0.1.0` that is moved only by a new release).
4. **Validate**; fix anything marked Blocking in a pull request, push, **Re-validate**.
5. **Listing details** come from `plugin.json` and the README; change them in the repository, not in the portal.
6. **Data handling**: the plugin reads no personal data, stores nothing, sends nothing to any service, keeps no
   data, and is not aimed at people under 18. (Plugins the user builds with the skill may talk to the user's own
   services; that happens in their code, not in this plugin.) Note for the reviewer, about credentials: the
   bundled Python template (`assets/python/service.py`) is example code for the user's own Stream Dock plugin.
   When that plugin runs inside Stream Dock it reads a service token only from where the user configured it (the
   environment variables `PLUGIN_SERVICE_URL` / `PLUGIN_SERVICE_TOKEN`, or a credentials file the user created:
   `PLUGIN_CREDENTIALS_FILE`, else `credentials.env` next to its executable), sends it only to that service URL
   as an `Authorization: Bearer` header, and logs the source, never the value. Claude Code runs it only in the
   user's tests, which use fakes; the plugin README discloses this.
7. **Compliance**: contact email and the four acknowledgements.
8. **Review and submit**: choose GitHub push webhook or scheduled checks, the auto-publish setting, then
   **Submit for review**. When the first version passes, select **Publish**.
9. Later versions: raise `version` in `plugin.json` with every release (the release runbook does); the directory
   picks up the tracked branch or tag.

## The repository's own marketplace

Works as soon as the default branch has `.claude-plugin/marketplace.json`:

```text
/plugin marketplace add Uno-Takashi/MiraBox-StreamDock-Plugin-Skills
/plugin install mirabox-streamdock-plugin-skills-unofficial@uno-takashi
```

## skills.sh

[skills.sh](https://skills.sh) lists skills from the anonymous telemetry of `npx skills add` installs; there is
nothing to submit. The `skills` CLI finds the skill through the plugin entry in `.claude-plugin/marketplace.json`
(it searches the `skills/` folder of every local plugin listed there). A `skills.sh.json` at the repository root
is documented only for grouping skills on the repository page ([Customize pages](https://skills.sh/docs/customize))
and, in the CLI's docs, for extra discovery paths; with one skill and working discovery, none is needed.

## Security-scanning directories

Some directories (for example skillsdirectory.com) grade skills and lower the grade for prompt-injection
patterns, credential reads, unsafe commands, hidden helper downloads and installs at run time. The distributable
skill is kept free of those signals:

- the scripts use the Node.js standard library only, make no network requests and never install anything;
- the optional PNG renderer is an exact npm version that the agent installs only after asking the user;
- GitHub Spec Kit is optional too: the skill asks before `uv tool install specify-cli==1.5.1` (an exact PyPI
  version; not `uvx`, which the directory does not accept) and before `specify init`, which writes into the
  user's plugin repository from files bundled in the package; the plugin README discloses both;
- no script reads `.env` or other credential files; the skill tells developers and agents to never open, print
  or copy any credentials file or token store while building or testing (the plugin's `credentials.env`, a
  `.env`, another app's token store). A plugin feature that reads another app's token store at run time is
  allowed only if the research records it, the constitution names it, and the user explicitly opts in at run
  time (the Python template reads its own credentials only when the user's Stream Dock plugin runs);
- no `curl | sh`, no `uvx` or `uv tool run`, no unpinned `npx`, `pip install` or `uv tool install`; `npm run
  check` enforces this for the plugin folder.

## What stays out of the distributable skill

The repository's runbooks (`.claude/skills/maintenance`, `.claude/skills/release`) are marked
`metadata.internal: "true"` (hidden from `npx skills add`), are outside the plugin folder (not part of the plugin)
and outside the npm `files` list (not in the package). Tests, CI, evaluations and these documents are not
distributed either.
