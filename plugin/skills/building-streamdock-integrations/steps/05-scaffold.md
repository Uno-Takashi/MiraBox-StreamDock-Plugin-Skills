# Step 5: Scaffold the plugin

Goal: a repository with the plugin folder, a manifest that passes `check-plugin.mjs`, and the runtime files.

## 1. Name things once

- Plugin id: lowercase reverse-DNS, for example `com.yourname.light`. The plugin folder is
  `com.yourname.light.sdPlugin`.
- Action UUIDs: `<plugin id>.<action>`, for example `com.yourname.light.toggle`, `com.yourname.light.level`.
  The last segment selects the controller class through the `ACTIONS` table in the template's `actions.py`
  (`{"toggle": ToggleKey, "level": LevelKnob}`): add an entry for every new suffix. Never rename a UUID after a
  release (placed keys lose their settings).
- Executable name: for example `Light.exe` on Windows (`CodePathWin`) and `Light` on macOS (`CodePathMac`).

## 2. Lay out the repository

Default (Python, as in the verified plugins):

```
.
├── main.py, main.spec          entry point and PyInstaller build (the binary name = CodePathWin / CodePathMac)
├── <package>/ or src/<package>/ domain, application, adapters (step 12)
├── com.yourname.light.sdPlugin/ what Stream Dock loads: manifest.json, propertyInspector/, static/img/
├── design/, docs/              design sources and documents (steps 3, 4, 16)
├── scripts/                    image generation, packaging, smoke tests
└── tests/                      unit, adapter and end-to-end tests (fakes only)
```

Copy from this skill:

- [`../assets/manifest.json`](../assets/manifest.json) into the plugin folder, then edit names, UUIDs, icons and
  code paths. Field reference: [../references/manifest.md](../references/manifest.md).
- `../assets/python/` (runtime `streamdock.py`, `actions.py`, `controls.py`, `service.py`, `render.py`,
  `main.py`, `main.spec`, `pyproject.toml`, `tests/`). It runs as is against an in-memory fake service
  (`PLUGIN_FAKE_SERVICE=1`), which makes a good first end-to-end test before the real client exists.
- `../assets/property-inspector/` into `<plugin>.sdPlugin/propertyInspector/`.

The binary is not committed into the plugin folder; packaging copies it in (step 13).

For a Node.js plugin, start from the official MiraboxSpace template instead of `../assets/python/` and keep the
manifest, checks and the rest of this workflow.

## 3. Set up Python and generate placeholder images

In the repository folder (with the template's `pyproject.toml` at its root), create the lockfile and the
environment once, then use them for every Python command:

```bash
uv lock
uv sync --frozen
uv run --frozen python render.py com.yourname.light.sdPlugin/static/img
```

`render.py` writes default PNGs at the verified sizes, under the template's file names (`plugin.png`,
`category.png`, `icon-toggle.png`, `icon-level.png`, `key.png`, `knob.png`). If you rename icons in the manifest,
rename them in `render.py`'s `write_static_images` too. Step 3's icons replace them.

## 4. Validate

```bash
node $SKILL_DIR/scripts/check-plugin.mjs com.yourname.light.sdPlugin
```

Fix every error, rerun until it reports none. Read each warning and either fix it or note why it is fine.

Done when `check-plugin.mjs` reports no errors.
