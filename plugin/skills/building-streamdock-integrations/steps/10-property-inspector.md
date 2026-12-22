# Step 10: Property inspector

Goal: a settings page per action that saves every choice, fills lists from the plugin, and keeps working when
the plugin is slow or the device is gone.

## Protocol

Stream Dock loads the page named by `PropertyInspectorPath` and calls
`connectElgatoStreamDeckSocket(port, uuid, registerEvent, appInfo, actionInfo)`. The page opens
`ws://127.0.0.1:<port>`, registers with `{"event": registerEvent, "uuid": uuid}`, asks `getSettings`, and saves
with `setSettings` (the whole object, `context` = the inspector's `uuid`). Details:
[../references/protocol.md](../references/protocol.md).

## Use the template

`../assets/property-inspector/` (`index.html`, `pi.js`, `pi.css`) has no dependencies:

- every `<select>` or `<input>` with `data-setting="name"` (and optional `data-default`) is bound to
  `settings.name` and saved on change;
- `<select data-source="devices">` is filled from the plugin: the page sends
  `sendToPlugin {"request": "listDevices"}`, the plugin answers
  `sendToPropertyInspector {"devices": [{"id", "name"}]}` or `{"error": "..."}`;
- a saved value that is not in the list stays selectable as "Saved device (not connected)";
- `data-controller="Knob"` / `"Keypad"` on a row shows it only for that placement;
- a `theme` select (`mono` default) for the control-bar themes chosen in step 4.

On the plugin side, answer `listDevices` on a worker (discovery can be slow) and reply even when it fails
(empty list or `error`), so the page never waits forever.

## Gotchas

- With the MiraboxSpace library (`static/action.js`), assigning to `$settings.x` saves immediately; deleting a
  key does not. For multi-select settings, build the new value, delete what must go, then assign: the
  assignment saves everything, including the deletion.
- Settings are per placed instance; values shared by all actions (an account, a hub address) belong in global
  settings (upstream: `setGlobalSettings` / `didReceiveGlobalSettings`) or the plugin's config file. Never put
  secrets in either.
- The plugin also receives `didReceiveSettings` after every save: redraw from it.
- Upstream: open `http://localhost:23519/` in a browser to debug the page with developer tools; reopening the
  settings panel reloads it without restarting Stream Dock.

## Test

In a browser with a stub WebSocket, or by unit-testing the binding functions: values load, changes save the
whole object, the list fills, an unknown saved value stays. On the plugin side, test the `sendToPlugin` handler
with a fake service, including the error answer.

Done when settings save and lists fill in tests and, later, on the device.
