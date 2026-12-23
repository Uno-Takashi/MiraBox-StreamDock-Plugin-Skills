# Step 17: Document

Goal: the plugin repository explains itself to users, developers and coding agents, and records what was
researched, verified and decided: the Spec Kit documents for the feature, the user documents at the
repository root. Every statement matches the code as it is now.

## The document set

Copy this checklist and tick it off:

```
Spec Kit (specs/<NNN-name>/ and .specify/):
- [ ] .specify/memory/constitution.md: the safety rules, test bar, layers and constraints still hold for the code
- [ ] spec.md: the user stories, requirements and success criteria describe what was built (accepted changes flowed back)
- [ ] research.md: verdict, sources with dates, probes, verified on real hardware or service (versions), untested, risks, plan decisions
- [ ] design.md and design/: icon, colour and control-bar rounds, the user's picks, how to regenerate
- [ ] plan.md, data-model.md: match the code (layout, dependencies, settings, states)
- [ ] contracts/streamdock.md and contracts/<service>.md: exactly the events, commands and requests the code uses, with the allow-list
- [ ] quickstart.md: every scenario runs as written
- [ ] tasks.md: every task ticked, or left open with a reason; speckit-converge reports converged
Repository root:
- [ ] README.md: what it does (unofficial notice first), requirements, install / update / uninstall, each action's settings, screenshots, troubleshooting
- [ ] docs/development.md: setup, tests, fakes and simulator, build per OS, smoke tests, release, where the specs are
- [ ] AGENTS.md (and CLAUDE.md containing @AGENTS.md): commands, layers, rules pointing to the constitution, gotchas
- [ ] CHANGELOG.md: Keep a Changelog, Unreleased or the released version
- [ ] THIRD_PARTY_NOTICES.md: the MiraboxSpace SDK notice (from the template) and a table of what the binary bundles that matches the THIRD_PARTY_LICENSES-<platform>.txt files scripts/licenses.py wrote; both shipped in the zip
- [ ] docs/images/: screenshots or rendered pictures of every key and control-bar state used by the README
- [ ] docs/testing-<platform>.md for every platform or device not tried yet (install, steps with expected results, logs, what to send back), linked from the README's "Untested" note
```

Templates (one file each):

| Document | Template |
|---|---|
| `.specify/memory/constitution.md` | [../assets/speckit-constitution.md](../assets/speckit-constitution.md) |
| `spec.md` | [../assets/speckit-spec.md](../assets/speckit-spec.md) |
| `research.md` | [../assets/speckit-research.md](../assets/speckit-research.md) |
| `design.md` | [../assets/speckit-design.md](../assets/speckit-design.md) |
| `plan.md` | [../assets/speckit-plan.md](../assets/speckit-plan.md) |
| `data-model.md` | [../assets/speckit-data-model.md](../assets/speckit-data-model.md) |
| `contracts/` | [../assets/speckit-contract-streamdock.md](../assets/speckit-contract-streamdock.md), [../assets/speckit-contract-service.md](../assets/speckit-contract-service.md) |
| `quickstart.md` | [../assets/speckit-quickstart.md](../assets/speckit-quickstart.md) |
| `README.md` | [../assets/doc-readme.md](../assets/doc-readme.md) |
| `docs/development.md` | [../assets/doc-development.md](../assets/doc-development.md) |
| `AGENTS.md` | [../assets/doc-agents.md](../assets/doc-agents.md) |
| `CHANGELOG.md` | [../assets/doc-changelog.md](../assets/doc-changelog.md) |
| `THIRD_PARTY_NOTICES.md` | copied from `../assets/python/` in step 6; keep its table in step with the components `scripts/licenses.py` lists (step 14), whose output carries the full texts |
| `docs/testing-<platform>.md` | [../assets/doc-testing-platform.md](../assets/doc-testing-platform.md) |

Do not copy Spec Kit documents into `docs/`: link them (the README's "How it was built" or the development
guide points to `specs/<NNN-name>/`).

## How

1. Once every task is done (by `speckit-implement` or by hand), run `speckit-converge` (with Spec Kit; first
   check that `.specify/feature.json` names the feature folder, as "The active feature" in
   [../references/spec-kit.md](../references/spec-kit.md) says): it compares the code with the spec, plan,
   tasks and constitution and appends what is missing to `tasks.md`. Do those tasks (steps 6 to 16) and run it
   again until it reports converged. Do not treat it as a formality: in a verified plugin it found a breach of a
   safety rule in the constitution while every test passed. Without Spec Kit, compare them yourself and write
   the result the way the command does (below).
2. Drafts of the repository-root documents can be written by a subagent (brief: "Document drafts" in
   [../references/subagents.md](../references/subagents.md)), several in parallel.
3. Check every document against the code yourself: commands run as written, settings names and values match the
   manifest and the property inspector, the contracts list exactly the requests and events the code uses
   (search the code for each one), the safety rules match the allow-list in code, sizes and versions match, and
   the table in `THIRD_PARTY_NOTICES.md` names every component of the latest `THIRD_PARTY_LICENSES-<platform>.txt`
   (from CI's build artifacts).
4. Mark unverified statements as such ("not tested on macOS hardware"). Remove placeholders.
5. Write in the language the project uses (English for public open source unless the user decided otherwise).
6. Regenerate pictures for the README with the project's script; do not hand-edit them.

### Converging by hand

Without Spec Kit, or when the command cannot run, show the findings as a table and append one phase to
`tasks.md`, as Spec Kit 1.5.1's `speckit-converge` does:

```markdown
| ID | Gap Type | Severity | Source | Evidence | Remaining Work |
|----|----------|----------|--------|----------|----------------|
| F1 | missing | HIGH | FR-008 | no save limit in adapters/device.py | Limit saves to one per 10 s |
```

Gap types are `missing`, `partial`, `contradicts` and `unrequested`; a breach of the constitution is CRITICAL
and comes first. Then append `## Phase N: Convergence` (N = the highest phase + 1) with one task per finding,
numbered after the highest task ID (`- [ ] T042 Limit saves to one per 10 s per FR-008 (missing)`). Never
renumber or rewrite earlier tasks; with nothing to append, leave `tasks.md` unchanged and say it converged.

Done when every box above is ticked and each document matches the code.
