# manifest.json reference

## Contents

- Folder and identifiers
- Top-level fields
- Action fields
- Controllers
- States
- Image sizes
- What check-plugin.mjs enforces

"Verified" means a plugin with this value ran on MiraBox Stream Dock 3.10.206 (Windows 11, N4 Pro E).
"Upstream" means the MiraboxSpace SDK, wiki or official builder skill documents it.

## Folder and identifiers

- The plugin folder is `<plugin-id>.sdPlugin`, for example `com.example.weather.sdPlugin`. Lowercase
  reverse-DNS. Stream Dock ignores folders that do not end in `.sdPlugin` (upstream).
- Action UUIDs: `<plugin-id>.<action>`, for example `com.example.weather.key`. The last segment picks the
  controller class in the plugin (verified pattern). Upstream templates do not always prefix the plugin id;
  `check-plugin.mjs` warns when you do not.
- Never change an action UUID after a release: every key the user placed with it loses its configuration.

## Top-level fields

| Field | Example | Notes |
|---|---|---|
| `Name` | `"Weather"` | shown in the actions list |
| `Version` | `"0.1.0"` | keep equal to the project version |
| `Author` | `"Your Name"` | |
| `Description` | one sentence | |
| `URL` | repository or homepage | |
| `Icon` | `"static/img/plugin.png"` | verified 144x144 PNG; upstream says 128x128 |
| `Category` | `"Weather"` | the group in the actions list |
| `CategoryIcon` | `"static/img/category.png"` | verified 56x56 PNG; upstream says 48x48 |
| `CodePath` | `"Weather.exe"` | one executable for every OS |
| `CodePathWin` / `CodePathMac` | `"Weather.exe"` / `"Weather"` | per-OS executables; verified together with `CodePath` |
| `SDKVersion` | `3` | verified |
| `OS` | `[{"Platform": "windows", "MinimumVersion": "10"}, {"Platform": "mac", "MinimumVersion": "11"}]` | platforms are `windows` and `mac` |
| `Software` | `{"MinimumVersion": "3.10.188.226"}` | upstream marks it required; the verified plugins omit it |
| `ApplicationsToMonitor` | `{"windows": ["Spotify.exe"], "mac": ["com.spotify.client"]}` | upstream; a fixed list in the manifest (the plugin's users cannot change it) that sends `applicationDidLaunch` / `applicationDidTerminate` only when a listed app starts or quits; it says nothing about which app is in front ([StreamDock-Plugin-Builder@b8b898c manifest.md](https://github.com/MiraboxSpace/StreamDock-Plugin-Builder/blob/b8b898cdcfc9f0f1ec4ab15a8a1e168fa1197fd0/skills/streamdock-plugin-builder/references/manifest.md#L142-L152), [events.md](https://github.com/MiraboxSpace/StreamDock-Plugin-Builder/blob/b8b898cdcfc9f0f1ec4ab15a8a1e168fa1197fd0/skills/streamdock-plugin-builder/references/events.md#L110-L111)) |
| `Nodejs` | `{"Version": "20"}` | upstream; only for plugins run by Stream Dock's built-in Node |
| `PropertyInspectorPath` | `"propertyInspector/index.html"` | default for actions without their own |

## Action fields

| Field | Example | Notes |
|---|---|---|
| `UUID` | `"com.example.weather.key"` | unique; see identifiers |
| `Name` | `"Weather (key)"` | shown in the actions list |
| `Tooltip` | one sentence | |
| `Icon` | `"static/img/icon-key.png"` | verified 72x72 PNG in the actions list |
| `States` | `[{"Image": "static/img/key.png"}]` | at least one |
| `Controllers` | `["Keypad"]` or `["Knob"]` | see below |
| `PropertyInspectorPath` | `"propertyInspector/key.html"` | `./` prefix also works (verified) |
| `UserTitleEnabled` | `false` | set `false` when the plugin draws everything |
| `SupportedInMultiActions` | `true` / `false` | `false` for knobs and long-running actions |
| `DisableAutomaticStates` | `true` | upstream; stop Stream Dock flipping the state on press, set it with `setState` |
| `Settings` | `{}` | upstream; initial settings |
| `VisibleInActionsList` | `true` | upstream |

## Controllers

| Value | Meaning | Status |
|---|---|---|
| `"Keypad"` | a key (and on some devices a control-bar item) | verified |
| `"Knob"` | a dial; on the N4 Pro it owns a 176x112 control-bar segment | verified |
| `"Information"` | display-only placement | verified in a manifest, behaviour not studied |
| `"Card"` | resizable card (Mira75 and others) | upstream |
| `"SecondaryScreen"` | secondary screen | upstream |

An action may list several, for example `["Keypad", "Knob"]`; `willAppear.payload.controller` says where this
instance sits, so one controller class can draw a key face or a control-bar segment.

## States

| Field | Notes |
|---|---|
| `Image` | default picture of this state (path without or with extension) |
| `Title`, `ShowTitle`, `TitleColor`, `TitleAlignment` (`top`/`bottom`/`center`), `FontSize` (string), `FontFamily`, `FontStyle`, `FontUnderline` | title styling; verified: `TitleAlignment` and `FontSize` |

Two states give an on / off key that `setState` switches. A picture sent with `setImage` replaces what the key
shows; resend it after every change instead of relying on the state images.

## Image sizes

| Picture | Size | Status | `check-plugin.mjs` warns about |
|---|---|---|---|
| key face (`setImage` on a `Keypad` instance, state images) | 144x144 | verified | any other size (upstream's 72x72 included) |
| N4 Pro control-bar segment of one knob (state image of a knob-only action) | 176x112 | verified | any other size |
| action icon in the actions list (`Actions[].Icon`) | 72x72 | verified | any other size (upstream's 40x40 included) |
| plugin icon (`Icon`) | 144x144 (upstream: 128x128) | verified | sizes other than these two |
| category icon (`CategoryIcon`) | 56x56 (upstream: 48x48) | verified | sizes other than these two |

Other devices may report other sizes in `payload.width` / `payload.height` (SDKVersion 3, upstream).

## What check-plugin.mjs enforces

Errors (exit code 1): a folder name not ending in `.sdPlugin`; `manifest.json` missing or not valid JSON;
missing `Name`, `Version`, `Author`, `Description`, `Icon` or `SDKVersion`; no `OS` entry, or a platform other
than `windows` / `mac`; no code path at all, or none for an OS that `OS` lists; no `Actions`; an action without
`UUID`, `Name`, `Icon` or `States`; a duplicate UUID or one with characters other than letters, digits, dots and
hyphens; an unknown controller value; a referenced file (icons, state images, property inspector) that does not
exist; a `.png` file that is not a PNG; with `--require-binaries`, an executable missing from the folder.

Warnings: the plugin id or an action UUID not lowercase; an action UUID not starting with `<plugin id>.`;
`Version` not `x.y.z`; `SDKVersion` other than 3; no `Software.MinimumVersion`; an `OS` entry without
`MinimumVersion`; a knob without `"UserTitleEnabled": false`; an image size other than the table above; SVG or
non-PNG images; backslashes in paths; without `--require-binaries`, an executable not built yet.
