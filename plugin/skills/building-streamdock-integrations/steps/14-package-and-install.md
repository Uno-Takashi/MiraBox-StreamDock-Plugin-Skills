# Step 14: Package and install

Goal: a binary per OS that Stream Dock can start, smoke-tested, packed into the plugin folder; installed on
the user's machine only with consent.

## Build (PyInstaller)

- PyInstaller cannot cross-build. Build the Windows binary on Windows and the macOS binary on macOS (or let CI do
  both, step 15). From WSL, run the Windows toolchain, for example the Windows `uv.exe`, on a Windows-side clone.
- The binary's name equals `CodePathWin` / `CodePathMac` in the manifest. One-file build.
- Windows: `console=False`, so no console window opens. With no console, logs go to `logs/plugin.log` next to the
  executable (the template's logger does this) and `sys.stderr` may be `None`; guard console logging.
- macOS: a one-file console build; Stream Dock is expected to start it without opening a Terminal window (CI
  only: not observed on a Mac). A binary built on Apple silicon (`macos-latest` in CI) runs on Apple silicon
  only (step 15 covers Intel Macs). An unsigned binary downloaded with a browser carries macOS's quarantine flag,
  and Gatekeeper refuses to start it: unless you sign and notarise it with an Apple Developer ID, tell users to
  run `xattr -dr com.apple.quarantine <plugins folder>/<plugin>.sdPlugin` once after unzipping (put it in the
  README's install steps).
- List lazily imported modules as hidden imports (for example `hid`, `PIL.ImageFont`). Exclude what you do not
  use (`tkinter`).
- Modules a library chooses at run time are invisible to PyInstaller's analysis unless a hook names them. keyring
  finds its backends through entry points; PyInstaller's own hook collects them and keyring's metadata (checked in
  PyInstaller 6.22.3). For other such libraries, read the build's `build/<name>/warn-<name>.txt` and list what is
  missing as hidden imports.
- HTTPS from the binary: use certifi's CA bundle (`ssl.create_default_context(cafile=certifi.where())`); the
  frozen macOS binary may not find the system's certificates. pyinstaller-hooks-contrib's certifi hook bundles
  `cacert.pem`.
- Exclude setuptools (with `pkg_resources` and `_distutils_hack`) unless the plugin uses it at run time: in one
  verified plugin PyInstaller followed version-guarded imports that never run on Python 3.12 (keyring's
  `importlib_metadata`, jaraco.context's `backports.tarfile`) into setuptools' vendored copies and bundled it.

```bash
uv run --frozen pyinstaller --noconfirm main.spec
```

(`--frozen` uses the `uv.lock` created in step 6.) Then run the end-to-end scenario against the built binary,
with the fake service (the fake Stream Dock works with any command):

```bash
PLUGIN_FAKE_SERVICE=1 node $SKILL_DIR/scripts/fake-streamdock.mjs --plugin-dir <plugin>.sdPlugin -- dist/Light.exe
```

The fake service never imports the real client, its TLS set-up or the credential store, so add a second run with
the real adapters that cannot reach anything: the base-URL variable pointing at a closed port on 127.0.0.1, and
`PYTHON_KEYRING_BACKEND=keyring.backends.fail.Keyring` when the plugin uses keyring (so it reads no real
credential). It reaches the imports the fake service skips, as far as start-up gets before the connection
fails, and the plugin should show the service's "offline" state.

## Pack

Copy the plugin folder (manifest, property inspector, images; no `logs/`), the binaries, `LICENSE` and
`THIRD_PARTY_NOTICES.md` (with the licence texts of the packages bundled in the binary) into a zip whose
top-level entry is `<plugin>.sdPlugin/`. Store the macOS binary with mode 0755
(`ZipInfo.external_attr = 0o755 << 16`), or it will not start after unzipping. Check it:

```bash
node $SKILL_DIR/scripts/check-plugin.mjs --require-binaries <unzipped>/<plugin>.sdPlugin
```

Licence texts come from what the build really bundles: PyInstaller's tables of contents
(`build/<name>/PYZ-00.toc` and `PKG-00.toc`). Trace every entry to the installed distribution that owns it, take
that distribution's licence files (`License-File` in its `*.dist-info`), and fail the build when an entry has no
owner or no text. What the verified plugins ran into:

- A namespace package (such as `jaraco`) is listed as a module whose source is `-`; it bundles no file: skip it.
- uv's Python builds ship no licence texts for the libraries linked into them (OpenSSL, expat, libffi, zlib,
  bzip2, XZ and more): keep those texts in the repository, for example in `packaging/licenses/`.
- The Visual C++ run-time (`VCRUNTIME140.dll`) that PyInstaller bundles on Windows needs its terms too: the
  "Additional Conditions" in the LICENSE.txt of CPython's Windows build.

## Install (ask first)

Ask before quitting Stream Dock or copying into its folder. Then:

1. Quit Stream Dock completely: it keeps running in the tray, and a polite `taskkill` may not stop it. Ask the
   user to quit it from the tray icon (or, with consent, `taskkill /IM StreamDock.exe /F` on Windows).
2. Copy the plugin folder into the plugins folder:
   - Windows: `%APPDATA%\HotSpot\StreamDock\plugins\`
   - macOS: `~/Library/Application Support/HotSpot/StreamDock/plugins/` (upstream: not verified on a Mac)
   When updating, replace the binary and the folder contents but keep files the user created there (their
   `credentials.env`, saved state).
3. Start Stream Dock. It reads `manifest.json` only at start-up, so new actions need this restart.
4. Ask the user to place the actions and confirm what they see (step 16).

## Platforms you cannot test here

For every operating system (or device) that you could only build for, not try (often macOS from a Windows
machine), write `docs/testing-<platform>.md` from [../assets/doc-testing-platform.md](../assets/doc-testing-platform.md):
what the tester needs, how to install, numbered steps with the expected result of each, where the logs are, what
to send back, and how to uninstall. Fill in the real action names, settings and values. Link it from the README's
"Untested" note so the user can run it later, and list it in the report as a pending test.

## Document

Write the install, update and uninstall steps (quit Stream Dock, delete the plugin folder, start Stream Dock)
into the README ([../assets/doc-readme.md](../assets/doc-readme.md)) and the build steps into
`docs/development.md` ([../assets/doc-development.md](../assets/doc-development.md)).

Done when the binary passes the smoke test and, if the user agreed, the plugin runs in their Stream Dock.
