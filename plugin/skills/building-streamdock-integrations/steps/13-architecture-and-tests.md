# Step 13: Architecture and tests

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
and are run only with the user present. A script that reads or drives the machine it runs on (processes, the
registry, audio, the real app; never a device) uses fakes by default and touches the machine only with an explicit
flag such as `--this-pc`; CI may pass that flag on its own runners, where no device and no user data are.

Composition roots and self-checks (a `doctor` command) build the real adapters: test them with the fakes
selected, never by letting them build the real ones. One verified plugin's first suite reached the real machine
that way (a test built the real services and called the real psutil and registry), and it showed only when the
suite ran on a PC with the real app installed. Run the whole suite once on such a machine, with the user's
agreement: a test that behaves differently there is reaching the real thing.

## The test suite

- domain and application: unit tests with in-memory fakes (fast, most of the coverage);
- adapters: against the local fake server or simulator;
- end to end: start the real `main.py` between a fake Stream Dock and a fake service, play `willAppear`, a key
  press and a knob turn, assert the commands the service received and the pictures sent back. The template has
  one: `../assets/python/tests/test_e2e.py`. Wait for a picture that shows what the test expects, not for "the
  next picture": a control that joins a poller which already has data draws at once, so a test waiting for a
  second picture can wait forever;
- the packaged binary: the same end-to-end scenario against the built executable in CI (step 14);
- versions agree (project, manifest, version module) and the images are up to date.

Aim for 90 % branch coverage as the verified plugins do. Lint and format in CI (`ruff check .` and
`ruff format --check .`) with the template's `pyproject.toml`: line length 120 as in the verified plugins, and ruff
kept out of `.specify/` (`ruff format` rewrote a script Spec Kit ships). The template passes ruff's default rules;
its catch-all `except Exception` blocks, which keep the plugin running, carry `# noqa: BLE001` and the reason.

## Windows pitfalls (seen in the verified plugins' CI)

- Text output: on Windows with Python 3.12 to 3.14 a pipe or a file uses the ANSI code page (cp1252 on GitHub's
  runners; Python 3.15 makes UTF-8 the default, PEP 686), and printing a name outside it raised
  `UnicodeEncodeError`. A command line or smoke script that prints service data
  reconfigures its streams (`sys.stdout.reconfigure(encoding="utf-8", errors="replace")`, the same for
  `sys.stderr`), tests decode child output as UTF-8, and the README tells PowerShell users to set
  `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` before piping the output.
- Home folder: `Path.home()` reads `USERPROFILE` on Windows and ignores `HOME`, so a test that sets only `HOME`
  still sees the real profile. Patch `Path.home` (or set both variables).
- Pictures compared byte for byte: on one operating system only (step 12).

Writing tests against fakes is good subagent work (brief: "Tests against fakes" in
[../references/subagents.md](../references/subagents.md)); review what comes back.

Done when the whole suite passes with the network off and no device plugged in.
