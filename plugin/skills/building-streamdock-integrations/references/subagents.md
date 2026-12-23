# Subagents: what to delegate and how

## Contents

- Rules
- Delegate or keep
- Brief template
- Briefs by task

## Rules

- Delegate work that is independent and returns a result you can check: research, drawing candidates,
  rendering, tests against fakes, CI files, document drafts, an independent review. Start independent
  subagents in the same turn so they run in parallel (in Claude Code: several `Agent` calls in one message).
- Keep with the main agent: every question to the user, every approval or consent, anything that touches the
  real service, the real device or Stream Dock itself, merging the results, and the final report.
- A subagent knows only its brief. Give it the goal, the files to read, what is already decided, the limits,
  and the exact shape of the answer you want back.
- Check what comes back against the code or the sources before you rely on it. A subagent's claims arrive in
  the same confident tone whether they are right or wrong.
- Never give a subagent credentials, and never let it run probes against the user's account or hardware.

## Delegate or keep

| Work | Who | Why |
|---|---|---|
| Install Spec Kit, `specify init`, run the Spec Kit commands, confirm the spec (steps 1, 5) | main agent | consent, and every command ends in a user review |
| Research the service API or protocol, each OS's access, the Stream Dock device (step 2) | one subagent per question, in parallel | independent, returns sourced findings for `research.md` |
| Read-only probe of the real service or device (step 2) | main agent, with consent | real account / hardware |
| Draw SVG icon candidates (step 3) | one subagent per action, in parallel | independent, checked by `svg-tools.mjs check` |
| Render preview sheets (steps 3, 4) | a subagent or a script run | deterministic |
| Show sheets and ask the user (steps 3, 4) | main agent | user-facing choice |
| Scaffold while the user is choosing designs (step 6) | a subagent | independent of the design choice; it keeps placeholder images, and the main agent runs `svg-tools.mjs export` after the choice |
| Service client and its fake, tests against fakes (steps 8, 13) | a subagent per adapter | bounded, verified by tests |
| CI and release workflow (step 15) | a subagent | bounded, verified by actionlint and a CI run |
| Install into Stream Dock, hardware test (steps 14, 16) | main agent, with the user | real device |
| Draft documents, and the Phase 1 files from their templates (steps 5, 17) | a subagent | main agent checks them against the spec and the code |
| Independent review before the report | a fresh subagent given the diff, not your conclusions | unanchored second opinion |
| Final report (step 18) | main agent | it owns the verified facts |

## Brief template

```
Goal: <one sentence: what to produce>
Context: <plugin purpose, the spec's user stories (specs/<NNN-name>/spec.md), decisions already made>
Read: <files or URLs to start from>
Do not: <touch real services/devices, open, print or copy credentials files or token stores (credentials.env,
the file PLUGIN_CREDENTIALS_FILE names, any .env, another app's token store), change files outside <dir>,
ask the user>
Done when: <checks that must pass, for example `node <skill>/scripts/svg-tools.mjs check <dir>`>
Return: <exact shape: a table, file paths, a JSON list; sources with URLs and the date checked>
```

## Briefs by task

### Feasibility research (one per question)

```
Goal: Answer one question of the feasibility table for a MiraBox Stream Dock plugin that will <what the
controls do> with <service/device>: <the question, for example "Interface" or "Reach on macOS">.
Context: the spec's user stories (specs/<NNN-name>/spec.md); Windows and macOS desktop program.
Read: official docs first; then credible open-source projects (license, last commit, models covered).
Do not: run anything against a real account or device; guess - mark unknowns as unknown.
Done when: every part of the question has an answer with a source, or is marked unknown.
Return: a table (question | answer | source URL | date checked) and a list of open questions.
```

### Icon candidates (one per action)

```
Goal: Draw <3-6> monochrome SVG candidates for the <action> icon, one file per state (<states>).
Context: style families to cover: <outline, filled, rounded, geometric, ...>; same family names across actions.
Rules: viewBox="0 0 144 144", stroke/fill="currentColor" only, accent parts marked class="accent",
no text, no <style>, <script>, filters or raster images, at least 12 px margin, strokes >= 6 px.
Write to: <design/icons/<action>/<family>-<subject>[-<state>].svg>, for example outline-plug-on.svg
Done when: node <skill>/scripts/svg-tools.mjs check <dir> reports no errors, and every warning is fixed or
explained (margins and balance: look at the sheet).
Return: the file list grouped by family, one line per family describing it.
```

### Preview sheet

```
Goal: Build the preview sheet for <icons|knob mockups> and check it looks right.
Run: node <skill>/scripts/svg-tools.mjs sheet --size <key|knob> [--columns <themes>] --out <dir> --png <folder>
(exit 3 means no PNG renderer: the HTML and SVG were written; run it again with --browser <installed Chrome, Chromium
or Edge> [--work <dir>], see step 3 "PNG renderer"; with no browser either, report that you could not look)
Then look at <dir>/sheet.png and report problems (clipped strokes, unreadable text, uneven weights).
Return: the sheet paths and the list of problems (or "none").
```

### Tests against fakes

```
Goal: Write tests for <module> using only fakes: <fake port / local fake server / simulator>.
Context: <the port interface>, <behaviour to cover: success, timeout, HTTP error, API error, retries>.
Do not: call the real service, read real credentials, add sleeps longer than needed.
Done when: <test command> passes and coverage of <module> is at least <n> %.
Return: the test files and the coverage line.
```

### CI and release

```
Goal: Add GitHub Actions: build the plugin binary on windows-latest and macos-latest, run the end-to-end test
against each binary, assemble one zip with both, checksums and provenance on a v* tag.
Start from: <skill>/assets/release.yml. Pin every action to a commit SHA with the version in a comment.
Done when: actionlint passes. Do not push, tag or publish.
Return: the workflow files and anything the user must set up (secrets, permissions).
```

### Document drafts

```
Goal: Draft <README.md|docs/development.md|AGENTS.md|CHANGELOG.md|data-model.md|contracts/<name>.md|quickstart.md>
from <template path>.
Read: the code in <dirs>, .specify/memory/constitution.md, specs/<NNN-name>/ (spec.md, research.md, design.md,
plan.md), the test commands that pass.
Rules: describe only what the code does now; mark anything unverified; no placeholders left.
Return: the draft and a list of statements you could not confirm from the code.
```

### Independent review

```
Goal: Review this plugin for bugs and for breaking the rules below. Report only real problems.
Read: <the diff or the repository>; the rules in AGENTS.md and .specify/memory/constitution.md.
Look for: blocking I/O on the WebSocket thread, missing timeouts, secrets in logs, writes outside the allow-list,
images of the wrong size, a picture not resent after a change, tests that could reach the real service.
Return: a list (file:line | problem | why it matters | suggested fix).
```
