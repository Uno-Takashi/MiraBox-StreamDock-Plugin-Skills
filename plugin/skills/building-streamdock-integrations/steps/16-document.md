# Step 16: Document

Goal: the plugin repository explains itself to users, developers and coding agents, and records what was
researched, verified and decided. Every statement matches the code as it is now.

## The document set

Copy this checklist and tick it off:

```
Documents:
- [ ] README.md: what it does, requirements, install / update / uninstall, each action's settings, screenshots, troubleshooting
- [ ] docs/feasibility.md: verdict, interface and sources with dates, verified on real hardware or service (versions), untested, risks
- [ ] docs/protocol.md or docs/service.md: every request or register used, encoding, source, verification, safety rules
- [ ] docs/design.md: icon, colour and control-bar candidates shown, the user's choices, how to regenerate (sheets in docs/design/)
- [ ] docs/development.md: setup, tests, fakes and simulator, build per OS, smoke tests, release
- [ ] AGENTS.md (and CLAUDE.md containing @AGENTS.md): commands, layers, safety rules, gotchas
- [ ] CHANGELOG.md: Keep a Changelog, Unreleased or the released version
- [ ] THIRD_PARTY_NOTICES.md: the MiraboxSpace SDK notice (from the template) and the licence texts of everything bundled in the binary; shipped in the zip
- [ ] docs/images/: screenshots or rendered pictures of every key and control-bar state used by the README
- [ ] docs/testing-<platform>.md for every platform or device not tried yet (install, steps with expected results, logs, what to send back), linked from the README's "Untested" note
```

Templates (one file each):

| Document | Template |
|---|---|
| `README.md` | [../assets/doc-readme.md](../assets/doc-readme.md) |
| `docs/feasibility.md` | [../assets/doc-feasibility.md](../assets/doc-feasibility.md) |
| `docs/protocol.md` / `docs/service.md` | [../assets/doc-protocol.md](../assets/doc-protocol.md) |
| `docs/design.md` | [../assets/doc-design.md](../assets/doc-design.md) |
| `docs/development.md` | [../assets/doc-development.md](../assets/doc-development.md) |
| `AGENTS.md` | [../assets/doc-agents.md](../assets/doc-agents.md) |
| `CHANGELOG.md` | [../assets/doc-changelog.md](../assets/doc-changelog.md) |
| `THIRD_PARTY_NOTICES.md` | copied from `../assets/python/` in step 5; add the bundled packages' licence texts |
| `docs/testing-<platform>.md` | [../assets/doc-testing-platform.md](../assets/doc-testing-platform.md) |

## How

1. Drafts can be written by a subagent (brief: "Document drafts" in
   [../references/subagents.md](../references/subagents.md)), several in parallel.
2. Check every draft against the code yourself: commands run as written, settings names and values match the
   manifest and the property inspector, the protocol doc lists exactly the requests the code sends (search the
   code for each one), the safety rules match the allow-list in code, sizes and versions match.
3. Mark unverified statements as such ("not tested on macOS hardware"). Remove placeholders.
4. Write in the language the project uses (English for public open source unless the user decided otherwise).
5. Regenerate pictures for the README with the project's script; do not hand-edit them.

Done when every box above is ticked and each document matches the code.
