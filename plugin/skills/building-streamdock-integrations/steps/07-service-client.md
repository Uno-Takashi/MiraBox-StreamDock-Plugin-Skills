# Step 7: Build the service client

Goal: one adapter per outside system behind a small interface (a port) that the controls use, with a fake
for tests, explicit timeouts, safe credentials, and every request documented.

## 1. Define the port first

Write down the few operations the controls need, in the service's own terms, for example
`read_state() -> State`, `set_power(on)`, `set_level(percent)`, `list_devices()`. The template
`../assets/python/service.py` shows the shape: a `typing.Protocol`, one `ServiceError` for every failure, a real
adapter and an in-memory fake. Controls and use cases depend on the port, never on the adapter.

## 2. Write the adapter for the kind of system

**Cloud or local HTTP API**
- Always pass a timeout (the verified plugin used 10 seconds); map network errors, HTTP status and the API's own
  status codes to `ServiceError` with a short readable message.
- Signed requests: build the signature per request (fresh timestamp and nonce). For example HMAC-SHA256 over
  `token + timestamp_ms + nonce`, base64-encoded, as some smart-home clouds require. Unit-test the signer with
  fixed inputs.
- Make the base URL configurable through an environment variable so tests point the real adapter at a local
  fake server.

**Local application**
- Prefer the app's documented local API (HTTP or WebSocket on 127.0.0.1). Handle "app not running" as a normal
  state, not an error loop; upstream `ApplicationsToMonitor` sends `applicationDidLaunch` / `...Terminate`.

**USB / HID device**
- Use hidapi; open the exact interface the protocol documents. One request at a time per process (a lock), and
  one process per device: two plugins sharing one dongle mixed up replies. If vendor software must keep running,
  say so in the docs and keep your traffic to reads where possible.
- Put every write behind an allow-list (a "gate") checked in one place; never send factory resets, firmware or
  undocumented frames. Test against a simulator that raises on any request the protocol does not define.
- Devices sleep: a failed read keeps the last reading on screen, marked stale.

**Operating-system setting** (volume, audio output, display)
- Use the OS's own API through one adapter per OS (Windows and macOS) and change the OS setting, not the device:
  a headset's volume is the OS output volume of its endpoint.

## 3. Credentials

- Read credentials only from places the user configured and the README documents: the environment, or a
  credentials file the user created (the template: `PLUGIN_CREDENTIALS_FILE`, else `credentials.env` next to the
  executable). Never read another tool's files such as a generic `.env`. Log where they came from, never the
  values. When the environment already sets every key, read no file: end-to-end tests rely on it to stay away
  from the user's real secrets. (The template does all of this in `service.py`.)
- The template builds the client at start-up, so new credentials need a plugin restart; one verified plugin
  rebuilt the client for every job instead, so new credentials worked at once. Choose one and say so in the
  README.
- Never log, display or commit secrets. Non-secret choices (which device, which room) go into the action's
  settings through the property inspector.

## 4. Run it off the WebSocket thread

Every call runs on a worker (a thread per job, or a small pool). Results come back as callbacks that update the
view and send images. Serialise writes per device and setting (step 9 coalesces knob turns).

Errors: a failed user action flashes `showAlert`; a failed periodic read is logged once per distinct message
(not every poll) and the control keeps its last value, dimmed. Poll only while a control is visible. The
template polls once per placed control; when several controls show the same device, share one poller through a
registry, as the verified mouse plugin does.

## 5. Document every request

Create `docs/protocol.md` (devices) or `docs/service.md` (APIs) from
[../assets/doc-protocol.md](../assets/doc-protocol.md): each request or register used, its direction (read or
write), encoding, rate limits, the source it came from (with the date checked), what was verified on the real
service or device and with which versions, and the safety rules that follow. Add every new request there in
the same change that adds it to the code.

Done when the adapter passes its tests against a fake and every request it sends is in the doc.
