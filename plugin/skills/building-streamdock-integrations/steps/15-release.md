# Step 15: Release

Goal: CI that builds and tests the plugin on every OS on every push, and on a `v*` tag publishes one zip with
all binaries, checksums and build provenance. Tag and publish only when the user asks.

## Pipeline

Start from [`../assets/release.yml`](../assets/release.yml) (actions pinned to commit SHAs; update the SHAs and
names). Copy this skill's `scripts/fake-streamdock.mjs` and `scripts/lib/images.mjs` into the repository's
`scripts/` and `scripts/lib/` (the first imports the second). It does:

1. **build** (matrix `windows-latest`, `macos-latest`): install (uv downloads its own Python 3.12: step 14), run the
   tests, build the binary with PyInstaller, run the end-to-end scenario against the binary, write its licence texts
   with `scripts/licenses.py` (step 14; the job fails when something bundled has no text), upload both.
2. **package** (Linux): download both binaries and their licence texts, assemble `<plugin>.sdPlugin.zip` with both
   binaries, `LICENSE`, `THIRD_PARTY_NOTICES.md` and `THIRD_PARTY_LICENSES.txt` inside (fail if one is missing),
   macOS binary at mode 0755, check the tag against the version, write `SHA256SUMS.txt`.
3. **publish** (tags only): `actions/attest-build-provenance` for the zip, then `gh release create` with the
   files and the `CHANGELOG.md` section as notes, `--verify-tag`.

macOS architectures: `macos-latest` builds arm64 (Apple silicon) binaries only. For Intel Macs either add a job on
an x86_64 runner (check GitHub's list of runner images for the Intel label, such as `macos-15-intel`) and ship a
second macOS zip, or build `universal2` with PyInstaller, which works only when Python and every compiled
dependency are universal2 too; otherwise state "Apple silicon only" in the README and the release notes. Unless
the binary is signed and notarised, the README must carry the quarantine command from step 14.

Keep the version in one place or test that every copy agrees (project file, `manifest.json` `Version`, the code's
version constant); the package step fails when the tag (`v1.2.3`) does not match. Run `actionlint` on the
workflows. Setting up CI is good subagent work (brief: "CI and release" in
[../references/subagents.md](../references/subagents.md)).

The template's action SHAs are only as new as the skill. Resolve each action to its latest release and that
release's commit, and keep the version comment:

```bash
gh api repos/<owner>/<action>/releases/latest --jq .tag_name
gh api repos/<owner>/<action>/commits/<tag> --jq .sha
```

A macOS job on GitHub's runners sometimes waited for a runner and was cancelled without running a step (in the
verified plugins' CI, after about 15 minutes). That is not a failure of the code: rerun only the failed jobs
with `gh run rerun <run id> --failed`.

## Releasing a version (ask first)

1. Choose the version (Semantic Versioning; while `0.x`, a breaking change bumps the minor). Renamed or removed
   action UUIDs or settings are breaking: placed keys lose their configuration.
2. Bump every copy of the version, move `CHANGELOG.md`'s Unreleased entries into a dated section
   ([../assets/doc-changelog.md](../assets/doc-changelog.md)), update the README if install steps changed.
3. Merge through a pull request with green CI.
4. Ask "Push tag vX.Y.Z and publish?" Then `git tag -a vX.Y.Z -m vX.Y.Z && git push origin vX.Y.Z`, and watch the
   workflow.
5. Check the release: download into an empty folder, `sha256sum -c SHA256SUMS.txt`,
   `gh attestation verify <zip> --repo <owner>/<repo>`, the zip has both binaries, the manifest version is right,
   the macOS binary is 0755.

Never move or delete a pushed tag and never replace a published file: fix a broken release with the next patch
version. Say in the release notes what was tested on a real device and what only in CI (for example "macOS
build smoke-tested by CI, not on a device"), and link the platform test procedure (`docs/testing-<platform>.md`,
step 14) for anything untested; update it when the release changes the steps or expected results.

Done when CI builds every OS on push; a release exists only if the user asked for one, and it passed the checks
above.
