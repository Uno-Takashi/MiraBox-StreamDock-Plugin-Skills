# Step 16: Debug and troubleshoot

Goal: find the cause quickly, on the device with the user, without guessing.

## Where to look

| What | Where |
|---|---|
| plugin log | `logs/plugin.log` next to the plugin executable (template default) |
| Stream Dock's log | Windows `%APPDATA%\HotSpot\StreamDock\logs\` |
| what Stream Dock stored for placed actions | Windows `%APPDATA%\HotSpot\StreamDock\profiles\*.sdProfile\manifest.json` |
| plugin folder | Windows `%APPDATA%\HotSpot\StreamDock\plugins\`; macOS `~/Library/Application Support/HotSpot/StreamDock/plugins/` (upstream) |
| property inspector | upstream: `http://localhost:23519/` in a browser, with developer tools |

The macOS locations of the logs and profiles are not verified; look under
`~/Library/Application Support/HotSpot/StreamDock/`.

## Symptoms

| Symptom | Likely cause | Check or fix |
|---|---|---|
| plugin or a new action missing from the list | Stream Dock not restarted after a manifest change; folder not named `*.sdPlugin`; invalid manifest | quit Stream Dock fully and start it; `check-plugin.mjs` |
| action placed but nothing happens | process crashed at start; unknown action suffix in the controller table; exception in a handler | plugin log; run `fake-streamdock.mjs` against the same binary |
| blank key or segment | `setImage` value not a data URL, wrong size, unsupported SVG; state image path wrong | `fake-streamdock.mjs` reports sizes; `check-plugin.mjs` checks paths |
| picture does not change | identical-picture check compares the wrong thing; a cached static image (key the cache on mtime); relying on a `setImage` state | log every `setImage` with a hash |
| picture flips back after a press | a periodic read overwrote a pending change | distrust reads while pending (step 9) |
| knob lags behind fast turns | every tick is written | coalesce (step 10) |
| replies from a device are mixed up | two processes talk to the same device | one owner per device |
| a console window flashes on Windows | built with a console | `console=False` (step 14) |
| copying the new binary fails | Stream Dock still running | quit it from the tray first |
| plugin stops restarting after many crashes | upstream: about 50 restarts per session | fix the crash, restart Stream Dock |
| device not found from WSL | WSL has no USB access | use the Windows host's Python |
| settings removal not saved | `$settings` deletion without assignment | delete, then assign (step 11) |

## On the device with the user

1. Ask before installing a build, quitting Stream Dock, or writing to a real device.
2. Agree on what to try and what "works" looks like (for example "turn two ticks: volume 40 to 44 within a
   second").
3. Read logs yourself; ask the user only for what they see or do.
4. Writes to hardware: only the agreed change, then put the old value back if asked.
5. Record what was verified (device, firmware, Stream Dock version, OS) in the feature's `research.md`
   ("Verified and unverified") and the contract, and what was not; tick the device tasks in `tasks.md`.

Done when the user saw each action work on their device, or the remaining problems are written down.
