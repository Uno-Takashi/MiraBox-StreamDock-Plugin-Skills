# Step 8: Build the service client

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
  state, not an error loop; upstream `ApplicationsToMonitor` sends `applicationDidLaunch` / `...Terminate` for a
  fixed list of apps named in the manifest. A feature tied to a list the user edits, or to the app in front,
  needs the plugin's own foreground-app watcher (an adapter polling the OS for the foreground window's process,
  off the WebSocket thread).
- Finding the app's process with psutil: `psutil.process_iter(["name"])` reads only the names in one pass; ask
  just the matching processes for anything slower (`exe()`, `cmdline()`, `create_time()`) and catch
  `psutil.NoSuchProcess` and `psutil.AccessDenied` per process. `process_iter` keeps the `Process` objects of
  earlier calls and does not check whether a process id was reused (read in psutil 7.2.2): call
  `psutil.process_iter.cache_clear()` before each search, or an app restarted under an old id still looks like
  the old process (and a fake psutil in the tests should cache the same way).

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

**System metrics** (read only: CPU and GPU load, temperatures, fans, memory, disks, network)

| Metric | Default source | Notes |
|---|---|---|
| CPU load, memory, disk usage and free space, disk and network throughput | `psutil` | every OS, no elevation; one sample per poll (`cpu_percent(interval=None)` after a first call) |
| NVIDIA GPU load, memory, temperature, fan, power | NVML (`nvidia-ml-py`) | Windows and Linux with the NVIDIA driver, no elevation |
| AMD and Intel GPUs | vendor SDKs (AMD ADLX is C++) or the Windows "GPU Engine" performance counters (load only) | check per model in the feasibility step |
| Temperatures and fans on Windows | none built in for normal users: `psutil` has no sensors on Windows, and the ACPI thermal zones in WMI need administrator rights and are often not the CPU | read them from a monitoring app the user runs, such as LibreHardwareMonitor, through its JSON web server or WMI. Such apps need administrator rights and a kernel driver: older ones use WinRing0, which Microsoft Defender detects as `VulnerableDriver:WinNT/Winring0` ([Microsoft](https://support.microsoft.com/en-us/windows/security/threat-malware-protection/microsoft-defender-antivirus-alert-vulnerabledriver-winnt-winring0)); several moved to PawnIO instead ([FanControl discussion](https://github.com/Rem0o/FanControl.Releases/discussions/3017)). Upstream, not verified here: check per machine in the feasibility step |
| Temperatures and fans on macOS | the SMC through IOKit (no root on Intel Macs; Apple silicon sensors use private interfaces), or `powermetrics` (needs `sudo`) | check per model; mark as untested without a Mac |
| Disk health (SMART) | `smartctl` | needs administrator rights |

- Stream Dock starts the plugin as the signed-in user. Never ask the user to run Stream Dock or the plugin as
  administrator: when a metric needs elevation, read it from a helper the user chose to run elevated, or leave it
  out. Say which metrics need elevation, a driver or another app in `research.md`.
- Sample on one worker for all controls (one timer, one read per interval, 1 to 5 seconds), not per control;
  keep the last values when a source fails and show `--` for a metric that has no source on this machine.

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
view and send images. Serialise writes per device and setting (step 10 coalesces knob turns).

Errors: a failed user action flashes `showAlert`; a failed periodic read is logged once per distinct message
(not every poll) and the control keeps its last value, dimmed. Poll only while a control is visible. The
template polls once per placed control; when several controls show the same device, share one poller through a
registry, as the verified mouse plugin does.

## 5. Document every request

Keep the feature's `specs/<NNN-name>/contracts/<service>.md` (written in step 5 from
[../assets/speckit-contract-service.md](../assets/speckit-contract-service.md)) exact: each request or register
used, its direction (read or write), encoding, rate limits, the source it came from (with the date checked),
what was verified on the real service or device and with which versions, and the safety rules that follow.
Add every new request there in the same change that adds it to the code, and to the write gate's allow-list
only if the spec allows that write.

Done when the adapter passes its tests against a fake and every request it sends is in the contract.
