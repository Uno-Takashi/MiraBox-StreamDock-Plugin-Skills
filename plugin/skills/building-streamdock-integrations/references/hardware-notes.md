# Hardware notes and sources

## Contents

- Where the facts come from
- Verified on a real device
- Built and smoke-tested in CI only
- Upstream-only claims
- Where the two disagree
- Measurements from real services
- Sources

## Where the facts come from

1. **Plugins by the same author that ran on a real device** (MiraBox Stream Dock 3.10.206, Windows 11,
   N4 Pro E), Python 3.12 with websocket-client, Pillow and PyInstaller:
   - a Pulsar mouse plugin (HID feature reports through a USB dongle; a knob and a key; public:
     https://github.com/Uno-Takashi/MiraBox-Pulsar-Mouse-Plugin),
   - a private home-control plugin (SwitchBot cloud API with signed requests: plugs, infrared lights and an
     air conditioner; keys, a knob, a group action, a multi-select property inspector; also a headset battery
     read over HID).
   Their macOS builds were produced and smoke-tested by CI but never tried on a Mac. A third plugin by the same
   author (a headset's battery over HID and its volume through the operating system's audio API) serves only as
   a design example; no fact here rests on it.
2. **MiraboxSpace upstream**: the StreamDock-Plugin-SDK templates, the official wiki and the official
   StreamDock-Plugin-Builder skill (Node.js oriented). Facts from there are marked "upstream".

## Verified on a real device

| Fact | Detail |
|---|---|
| Start-up arguments | `-port`, `-pluginUUID`, `-registerEvent`, `-info` |
| Registration | `{"event": <registerEvent>, "uuid": <pluginUUID>}` on `ws://127.0.0.1:<port>` |
| Key image | 144x144 PNG data URL through `setImage` |
| Knob image | 176x112 PNG for one N4 Pro control-bar segment |
| Controller | `willAppear.payload.controller` is `"Keypad"` or `"Knob"` |
| Knob events | `dialRotate.payload.ticks` (signed), `dialUp` for press |
| `setImage` | no per-state picture: resend the whole picture after any change |
| Manifest | read only at start-up: new actions appear after restarting Stream Dock |
| Replacing the binary | Stream Dock must be quit first (tray app; a polite `taskkill` may not stop it) |
| Windows build | PyInstaller with `console=False`; logs to `logs/plugin.log` next to the executable |
| Plugin folder (Windows) | `%APPDATA%\HotSpot\StreamDock\plugins\` (the macOS folder is upstream, see below) |
| Placed actions | `%APPDATA%\HotSpot\StreamDock\profiles\*.sdProfile\manifest.json` shows what Stream Dock stored for the actions placed in each profile |
| App log | `%APPDATA%\HotSpot\StreamDock\logs\` |
| Images in manifest | action icons 72x72, plugin icon 144x144, category icon 56x56, knob state image 176x112 |
| Fonts | Pillow's built-in font (`ImageFont.load_default(size=...)`) works without system fonts but lacks some glyphs (em dash) |
| Image cache | a cache keyed only on the file path kept old pictures until restart; key it on path and mtime |
| Property inspector | the MiraboxSpace `$settings` proxy saves on assignment; deleting a key alone saves nothing |
| Knob writes | coalescing fast turns (last value wins while a write is in flight) keeps the device responsive |
| USB sharing | two plugin processes using one dongle mixed up replies: keep one owner per device |
| Cross-building | PyInstaller builds only for the OS it runs on (also in PyInstaller's documentation) |

## Built and smoke-tested in CI only

Never tried on a Mac: treat as likely, and leave a test procedure for the user (step 14).

| Fact | Detail |
|---|---|
| macOS build | PyInstaller one-file build on `macos-latest` (Apple silicon, arm64), end-to-end test against a fake Stream Dock passes |
| Zip | the macOS binary is stored with mode 0755 (`external_attr = 0o755 << 16`), since a plain mode would not run after unzipping |
| Console | a console build is expected to open no Terminal window when Stream Dock starts it; not observed |

## Upstream-only claims

Likely true, not exercised by the verified plugins. Confirm on the device before depending on them.

- The macOS plugin folder `~/Library/Application Support/HotSpot/StreamDock/plugins/`.
- `touchTap` for the N4 Pro screen above a knob; `touchEvent` and `Card` controllers on other devices.
- `payload.width` / `payload.height` in SDKVersion 3 events.
- `setImage` accepts URL-encoded SVG data URLs limited to SVG Tiny 1.2.
- `setImage` / `setTitle` `target` values 1 (hardware only) and 2 (app only).
- Global settings, `openUrl`, `logMessage`, `ApplicationsToMonitor`, `deviceDidConnect`, `systemDidWakeUp`.
- The property inspector can be debugged at `http://localhost:23519/` in a browser.
- Stream Dock restarts a crashed plugin, about 50 times per session at most; restart Stream Dock to reset.
- Property inspector changes need only reopening the settings panel.
- Stream Dock's built-in Node 20 runs plugins that declare `Nodejs` (Windows from 3.10.188.226, macOS from
  3.10.191.0421).

## Where the two disagree

- **Manifest reload.** Upstream notes say versions after 3.10.202.0512 reload `manifest.json` without a restart
  when the plugin process restarts. On 3.10.206 (Windows 11) new actions appeared only after restarting Stream
  Dock. Rule: restart Stream Dock after any manifest change.
- **Image sizes in the manifest.** Upstream lists 128x128 plugin icons, 48x48 category icons and 72x72 state
  images. The verified plugins used 144x144, 56x56 and 144x144 / 176x112, and Stream Dock showed them well.
- **`state` in `setImage`.** Upstream lists it; the verified plugins resend the full picture instead.

## Measurements from real services

Use these as examples of what to measure in the feasibility step, not as constants for other services.

- A cloud smart plug accepted a command at once but its status endpoint kept the old power for 1.2 to 2 seconds
  usually and over 5 seconds once. The plugin showed the new state immediately, polled every 0.5 seconds for up
  to about 10 seconds, and did not trust status reads during a 12-second window.
- Infrared devices behind a cloud hub report nothing back: the last command sent is the only state.
- A wireless mouse sleeps after a short idle time; reads then fail while its dongle still answers discovery.
  Keep the last reading on screen and mark it as stale.

## Sources

- MiraboxSpace StreamDock-Plugin-SDK: https://github.com/MiraboxSpace/StreamDock-Plugin-SDK (templates for
  JavaScript, Vue, Node.js, C++, Qt and Python).
- Official development documentation (MiraBox wiki), linked from the SDK README:
  https://wiki.mirabox.net/wiki/wiki-e7gidk72/page/page-83dfae17-6163-4a98-a372-51a778babe55?lang=en
- Official AI skills for Node.js plugins: https://github.com/MiraboxSpace/StreamDock-Plugin-Builder
- Publishing: https://space.mirabox.net/
