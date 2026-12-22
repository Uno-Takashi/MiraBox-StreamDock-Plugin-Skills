# Step 7: Connect to Stream Dock

Goal: the plugin process starts from Stream Dock's arguments, registers, routes events to one controller per
placed instance, and sends commands back, without ever blocking the WebSocket thread.

The template `../assets/python/streamdock.py` implements all of this (derived from the MiraboxSpace Python
SDK, MIT, as the verified plugins are). Event and command shapes:
[../references/protocol.md](../references/protocol.md).

## What the runtime must do

1. **Parse** `-port`, `-pluginUUID`, `-registerEvent`, `-info` (single dash). When they are missing, exit with a
   clear message, and write it to the log file too: a windowed executable has no console to show it.
2. **Wait about one second**, connect to `ws://127.0.0.1:<port>`, send
   `{"event": <registerEvent>, "uuid": <pluginUUID>}` on open.
3. **Run the socket on a daemon thread**; the main thread waits until the socket closes, then the process exits.
4. **Dispatch**:
   - `willAppear`: create the controller for `context` from an explicit table keyed by the last UUID segment
     (`ACTIONS` in the template);
     store `payload.controller` (`"Keypad"` / `"Knob"`), `settings`, and `width` / `height` when present; then
     call its "appeared" hook. Ignore a repeated `willAppear` only while the context is visible. A kept-alive
     controller (`keep_alive_when_hidden` in the template) is hidden, not dropped, by `willDisappear`; its next
     `willAppear` marks it visible and calls its "reappeared" hook (`on_reappeared`), which forgets the last
     picture so it is sent again and runs the "appeared" hook to restart polling.
   - `willDisappear`: mark the context hidden and stop its timers and subscriptions; drop the controller unless it
     is kept alive, which keeps its state (settings, pending values) but not its polling.
   - `deleteAction`: same, for good.
   - `didReceiveSettings`: hand the new settings over; redraw.
   - `keyUp`, `keyDown`, `dialRotate`, `dialUp`, `dialDown`, `sendToPlugin` (and `touchTap` if you support the
     N4 Pro screen): call the handler with `payload`.
   - Unknown action UUID: log it, ignore it.
   - Catch and log every handler exception: one bad event must not close the connection.
5. **Send** through one method that serialises JSON; `setImage`, `setTitle`, `setState`, `setSettings`,
   `showOk`, `showAlert`, `sendToPropertyInspector`.
6. **Log** to a rotating file next to the executable when packaged (`logs/plugin.log`) and to stderr when a
   console exists. Log events at debug level only; never log settings that may hold secrets.

## Threads

The WebSocket callback thread only routes events. Anything that can take time (HTTP, HID, OS calls, image
rendering of many frames) runs on a worker thread, and the worker calls `setImage` when done. Sending from a
worker is fine with websocket-client; keep one lock around `send` if several workers send.

## Check it

Run the plugin against the fake Stream Dock, which plays `willAppear` for every action in the manifest and
checks registration, that each action sends a picture, and the picture sizes. Point the plugin at its fake
service (`PLUGIN_FAKE_SERVICE=1` for the template) so the check never reaches the real one:

```bash
PLUGIN_FAKE_SERVICE=1 node $SKILL_DIR/scripts/fake-streamdock.mjs --plugin-dir com.yourname.light.sdPlugin -- uv run --frozen python main.py
```

Add `--scenario <file.json>` for your own event sequence (presses, turns, settings changes); run
`node $SKILL_DIR/scripts/fake-streamdock.mjs --help` for the format. Fix and rerun until it passes.

Done when the fake Stream Dock run passes.
