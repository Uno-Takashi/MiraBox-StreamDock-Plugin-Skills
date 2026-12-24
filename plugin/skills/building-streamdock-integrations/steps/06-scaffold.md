# Step 6: Scaffold the plugin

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
├── <package>/ or src/<package>/ domain, application, adapters (step 13)
├── com.yourname.light.sdPlugin/ what Stream Dock loads: manifest.json, propertyInspector/, static/img/
├── .specify/, specs/<NNN-name>/ Spec Kit: constitution; spec, research, design, plan, tasks (steps 1 to 5)
├── design/, docs/              design sources (steps 3, 4), user and developer documents (step 17)
├── scripts/                    image generation, packaging, smoke tests
└── tests/                      unit, adapter and end-to-end tests (fakes only)
```

Copy from this skill:

- [`../assets/manifest.json`](../assets/manifest.json) into the plugin folder, then edit names, UUIDs, icons and
  code paths. Field reference: [../references/manifest.md](../references/manifest.md).
- `../assets/python/` (runtime `streamdock.py`, `actions.py`, `controls.py`, `service.py`, `render.py`,
  `main.py`, `main.spec`, `pyproject.toml`, `tests/`, `scripts/licenses.py` with `packaging/licenses/` (the
  licence texts of what the binary bundles, step 14), and `THIRD_PARTY_NOTICES.md`, which carries the MIT notice
  of the MiraboxSpace SDK that `streamdock.py` is derived from: keep it and ship it). It runs as is against an in-memory fake service
  (`PLUGIN_FAKE_SERVICE=1`), which makes a good first end-to-end test before the real client exists.
- `../assets/property-inspector/` into `<plugin>.sdPlugin/propertyInspector/`.
- `../assets/python/gitignore` to the repository root as `.gitignore` (it keeps `logs/`, `.venv/`, `build/`,
  `dist/`, `__pycache__/` and `credentials.env` out of git; it ships without the dot because npm drops files named
  `.gitignore`).

The binary is not committed into the plugin folder; packaging copies it in (step 14).

For a Node.js plugin, start from the official MiraboxSpace template instead of `../assets/python/` and keep the
manifest, checks and the rest of this workflow.

## 3. Set up Python, then the images

Ask the user once before the first set-up: `uv lock` and `uv sync` download the template's dependencies from
PyPI (websocket-client and Pillow, and the development tools pytest, websockets, PyInstaller and ruff) into the
project's `.venv`, and uv's own build of Python 3.12 if uv has not installed one yet (`pyproject.toml` allows no
other Python: step 14, "Licence texts"). In the repository folder (with the template's `pyproject.toml` at its root), create the lockfile
and the environment once, then use them for every Python command:

```bash
uv lock
uv sync --frozen
uv run --frozen python render.py com.yourname.light.sdPlugin/static/img
node $SKILL_DIR/scripts/svg-tools.mjs export --plugin-dir com.yourname.light.sdPlugin design/final
```

- `render.py` writes placeholder PNGs at the verified sizes for every template image that does not exist yet
  (`plugin.png`, `category.png`, `icon-toggle.png`, `icon-level.png`, `key.png`, `knob.png`); it never
  overwrites an existing file (`--force` does). If you rename images in the manifest, rename them in
  `render.py`'s `write_static_images` too.
- `svg-tools.mjs export` renders the icons chosen in step 3 (`design/final/<image name>.svg`) over the
  placeholders, each at the size the manifest uses. It needs the PNG renderer, or `--browser` with a Chrome,
  Chromium or Edge already installed (step 3, "PNG renderer"); with neither, make the PNGs as step 3 says, under
  the same names. Images without a chosen SVG keep their placeholder: say which in the report. A manifest image
  used at several sizes (one logo as plugin, category and action icon) is exported once, at the largest, with a
  warning: give each use its own file. If step 3 is still running (a subagent scaffolds in parallel), run
  `export` once the choice is made.

## 4. Validate

```bash
node $SKILL_DIR/scripts/check-plugin.mjs com.yourname.light.sdPlugin
```

Fix every error, rerun until it reports none. Read each warning and either fix it or note why it is fine.

Done when the chosen icons are exported (or the report says which images are still placeholders) and
`check-plugin.mjs` reports no errors.
