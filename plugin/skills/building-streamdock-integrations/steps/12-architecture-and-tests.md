# Step 12: Architecture and tests

Goal: code split so the rules can be tested without hardware or network, and a test suite that proves the
plugin works end to end against fakes.

## Layers

```
domain  <-  application  <-  adapters  <-  composition root (main.py)
```

- **domain**: pure rules, no I/O, threads or clocks: value tables, stepping and clamping, the write
  allow-list, how a request is encoded.
- **application**: use cases and ports (`typing.Protocol`): read, change, confirm; the shared monitor that polls
  once per device and coalesces writes. Threads allowed; time and I/O only through ports.
- **adapters**: the service client, the Stream Dock runtime and controllers, the renderer, simulators.
- **composition root**: wires concrete adapters (or fakes, selected by an environment variable) into the
  application.

Enforce the rule with a test that parses every module's imports and fails when an inner layer imports an outer
one (the verified plugins have `tests/test_architecture.py`). Register controllers in an explicit table (no
directory scanning) so PyInstaller sees them.

## Fakes, never the real thing

| Real | Replace with |
|---|---|
| cloud or local API | a local HTTP server in the test (`http.server` in a thread) that checks auth or signatures and records calls; point the adapter at it with the base-URL variable |
| HID device | a simulator with the library's shape (`enumerate()`, `open()`) that raises on any request the protocol does not define |
| OS API | an in-memory fake implementing the port |
| Stream Dock | a WebSocket server in the test (`websockets`), or `$SKILL_DIR/scripts/fake-streamdock.mjs` |
| time | a fake clock port, so confirmation and polling tests do not sleep |

Credentials in tests come from the environment set by the test, so the plugin never reads the user's
`credentials.env` (or the file `PLUGIN_CREDENTIALS_FILE` names).
Scripts that do touch real hardware live apart (for example `scripts/hardware_check.py`), are never run by CI,
and are run only with the user present.

## The test suite

- domain and application: unit tests with in-memory fakes (fast, most of the coverage);
- adapters: against the local fake server or simulator;
- end to end: start the real `main.py` between a fake Stream Dock and a fake service, play `willAppear`, a key
  press and a knob turn, assert the commands the service received and the pictures sent back. The template has
  one: `../assets/python/tests/test_e2e.py`;
- the packaged binary: the same end-to-end scenario against the built executable in CI (step 13);
- versions agree (project, manifest, version module) and the images are up to date.

Aim for 90 % branch coverage as the verified plugins do. Lint and format in CI.

Writing tests against fakes is good subagent work (brief: "Tests against fakes" in
[../references/subagents.md](../references/subagents.md)); review what comes back.

Done when the whole suite passes with the network off and no device plugged in.
