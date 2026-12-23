# Stream Dock protocol reference

## Contents

- Legend
- Start-up and registration (plugin)
- Events the plugin receives
- Commands the plugin sends
- Property inspector side
- Message shapes in full

## Legend

- **Verified**: used by plugins that ran on MiraBox Stream Dock 3.10.206 (Windows 11, N4 Pro E).
- **Upstream**: documented by MiraboxSpace (SDK templates, wiki, official builder skill) but not exercised by
  the verified plugins. Treat as likely; confirm on the device before you depend on it.

Every message is one JSON object per WebSocket text frame. Most carry `event`, `action` (the action UUID),
`context` (one placed instance) and `payload`.

## Start-up and registration (plugin)

Stream Dock runs the executable named by `CodePathWin` / `CodePathMac` (or `CodePath`) as:

```
<executable> -port <port> -pluginUUID <uuid> -registerEvent <event> -info <json>
```

Verified. The names have one dash. Python: `argparse` with `parser.add_argument("-port", type=int)` and so on.

1. Wait about one second (the SDK does; the verified plugins keep it), then connect to `ws://127.0.0.1:<port>`.
2. On open, send `{"event": "<registerEvent>", "uuid": "<pluginUUID>"}`. Verified.
3. Events start arriving. When the socket closes (Stream Dock quit or restarted the plugin), exit the process.

`-info` is JSON about the application and devices (upstream: includes `application.language`). The verified
plugins do not depend on it.

## Events the plugin receives

| Event | When | Payload fields used | Status |
|---|---|---|---|
| `willAppear` | an instance becomes visible (start-up, page or profile switch, newly placed) | `settings`, `controller` (`"Keypad"` / `"Knob"`) | Verified |
| `willDisappear` | it leaves the screen | `settings` | Verified |
| `deleteAction` | the user removed it | - | Verified |
| `didReceiveSettings` | its settings changed (property inspector saved) | `settings` | Verified |
| `keyUp` | key released (act here) | `settings`, `state` | Verified |
| `keyDown` | key pressed | `settings`, `state` | Dispatched by the verified runtimes, not acted on |
| `dialRotate` | knob turned | `ticks` (positive = clockwise), `pressed` (upstream) | Verified (`ticks`) |
| `dialUp` | knob pressed and released (act here) | `settings` | Verified |
| `dialDown` | knob pressed | `settings` | Dispatched, not acted on |
| `sendToPlugin` | the property inspector sent data | anything the inspector sends | Verified |
| `propertyInspectorDidAppear` / `propertyInspectorDidDisappear` | settings panel opened / closed | - | Upstream |
| `titleParametersDidChange` | the user changed the title or its style | `title`, `titleParameters` | Upstream |
| `touchTap` | tap on the N4 Pro screen above a knob (`controller: "Knob"`), or a Mira75 card | `tapPos`, `hold` | Upstream |
| `touchEvent` | touch phases on other card devices | `phase`, `position`, `touchId` | Upstream |
| `didReceiveGlobalSettings` | global settings changed or were requested | `settings` | Upstream |
| `deviceDidConnect` / `deviceDidDisconnect` | a Stream Dock device plugged or unplugged | `deviceInfo` | Upstream |
| `applicationDidLaunch` / `applicationDidTerminate` | an app listed in `ApplicationsToMonitor` started / quit | `application` | Upstream |
| `systemDidWakeUp` | the computer woke up | - | Upstream |

SDKVersion 3 adds `width` and `height` (drawable pixels) to `willAppear`, `didReceiveSettings`, `keyDown`,
`keyUp`, `willDisappear` and `titleParametersDidChange` (upstream). The verified plugins draw 144x144 for
`Keypad` and 176x112 for `Knob`; store `width` / `height` when present and prefer them, falling back to those
sizes.

Dispatch rules that kept the verified plugins stable:

- Create one controller per `context` on `willAppear`, chosen by the last segment of the action UUID through
  an explicit table (no directory scan, so PyInstaller sees every module). Ignore a second `willAppear` for a
  context you hold only while it is visible.
- On `willDisappear` mark the context hidden and stop its timers; drop the controller unless it is kept alive
  (`keep_alive_when_hidden` in the template). A kept-alive controller keeps its state but stops polling; the next
  `willAppear` for it calls `on_reappeared`, which forgets the last picture (so it is sent again) and runs
  `on_appeared` to restart polling.
- Wrap every handler: an exception is logged, never allowed to close the WebSocket.
- Use the key's `payload.settings` on `keyUp` when present: it is the current configuration.

## Commands the plugin sends

| Command | JSON payload | Status |
|---|---|---|
| `setImage` | `{"target": 0, "image": "data:image/png;base64,..."}` | Verified (PNG data URL) |
| `setTitle` | `{"title": "...", "target": 0}` | Verified |
| `setState` | `{"state": 0}` (index into `States`) | Verified |
| `setSettings` | the whole settings object | Verified |
| `showOk` / `showAlert` | no payload: a check mark / warning flash on the key | Verified |
| `sendToPropertyInspector` | anything; include `action` and `context` | Verified |
| `getSettings` | no payload; answered with `didReceiveSettings` | Upstream (the inspector side is verified) |
| `setGlobalSettings` / `getGlobalSettings` | settings object / none; `context` is the plugin UUID | Upstream |
| `openUrl` | `{"url": "https://..."}` | Upstream |
| `logMessage` | `{"message": "..."}` | Upstream |

Notes:

- `target`: `0` hardware and app, `1` hardware only, `2` app only (upstream). The verified plugins send `0`.
- Upstream lists an optional `state` in `setImage` and `setTitle`. The verified plugins never rely on it: a
  dynamic picture is resent in full whenever anything on it changes.
- Upstream says `setImage` also accepts `data:image/svg+xml;charset=utf8,<URL-encoded SVG>` limited to SVG Tiny
  1.2 (no filters, CSS or shadows). Not verified here. Ship PNG unless the feasibility step proved SVG works on
  the user's device.
- Titles and pictures overlap; when the picture carries everything, send `setTitle` with `""` and set
  `UserTitleEnabled: false` in the manifest.

## Property inspector side

Stream Dock loads the page named by `PropertyInspectorPath` and calls this global function:

```js
function connectElgatoStreamDeckSocket(port, uuid, registerEvent, appInfo, actionInfo) { ... }
```

Verified (the name is kept for Elgato compatibility). `actionInfo` is JSON with `action`, `context` and
`payload.settings`. Then:

1. Open `ws://127.0.0.1:<port>`; on open send `{"event": registerEvent, "uuid": uuid}` and
   `{"event": "getSettings", "context": uuid}`.
2. Receive `didReceiveSettings` (`payload.settings`) and `sendToPropertyInspector` (`payload` from the plugin).
3. Save with `{"event": "setSettings", "context": uuid, "payload": <whole settings object>}`. The plugin then
   gets `didReceiveSettings` for that context.
4. Talk to the plugin with `{"event": "sendToPlugin", "action": <action UUID>, "context": uuid, "payload": {...}}`.

The MiraboxSpace inspector library (`action.js`) wraps this as `$websocket` and a `$settings` proxy that sends
`setSettings` on every assignment. See step 11 for the deletion gotcha.

## Message shapes in full

Plugin registration and a key appearing:

```json
{"event": "registerPlugin", "uuid": "a1b2c3"}
{"event": "willAppear", "action": "com.example.weather.key", "context": "ctx1",
 "payload": {"settings": {"city": "Tokyo"}, "controller": "Keypad", "coordinates": {"column": 0, "row": 0}}}
```

A knob turned two ticks counter-clockwise, then pressed:

```json
{"event": "dialRotate", "action": "com.example.weather.knob", "context": "ctx2", "payload": {"ticks": -2, "pressed": false}}
{"event": "dialUp", "action": "com.example.weather.knob", "context": "ctx2", "payload": {"settings": {}}}
```

The plugin's answers:

```json
{"event": "setImage", "context": "ctx2", "payload": {"target": 0, "image": "data:image/png;base64,iVBORw0..."}}
{"event": "setTitle", "context": "ctx1", "payload": {"title": "", "target": 0}}
{"event": "showAlert", "context": "ctx1"}
{"event": "sendToPropertyInspector", "action": "com.example.weather.key", "context": "ctx1",
 "payload": {"devices": [{"id": "d1", "name": "Living room"}]}}
```
