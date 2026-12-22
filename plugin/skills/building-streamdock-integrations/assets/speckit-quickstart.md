# quickstart.md for a Stream Dock plugin

`specs/<NNN-name>/quickstart.md` (Phase 1 of `speckit-plan`): runnable scenarios that prove the feature works,
from the tests to the device. It links `docs/development.md` for set-up and building instead of repeating it,
and contains no implementation code.

```markdown
# Quickstart: [plugin name]

## Prerequisites

- uv and Python 3.12; Node.js 18+ for the skill's checks; set-up in `docs/development.md`.
- No credentials, network or device for scenarios 1 to 3.

## 1. Tests (no device, no network)

    uv run --frozen pytest -q

Expected: all pass, branch coverage at least [90] %.

## 2. The plugin folder

    node <skill folder>/scripts/check-plugin.mjs [com.yourname.thing].sdPlugin

Expected: no errors.

## 3. Against a fake Stream Dock and the fake service

    PLUGIN_FAKE_SERVICE=1 node <skill folder>/scripts/fake-streamdock.mjs --plugin-dir [com.yourname.thing].sdPlugin -- uv run --frozen python main.py

Expected: the plugin registers; every image is 144x144 (keys) or 176x112 (knobs); [the toggle shows on after
keyUp].

## 4. On the device (with the user)

1. Quit Stream Dock completely (tray icon, Quit).
2. Install the build: [unzip into the plugins folder].
3. Start Stream Dock, place [the actions], set [the settings].
4. Check each user story's acceptance scenarios in `spec.md`: [press the toggle: the light turns on within
   1 s; turn the knob: the level follows, stops at 100].

Record what was seen (device, Stream Dock version, OS, date) in `research.md`, "Verified and unverified".
Platforms not tried: `docs/testing-<platform>.md`.
```
