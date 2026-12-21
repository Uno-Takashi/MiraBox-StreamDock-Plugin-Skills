# Testing on [macOS]

[Plugin name] has not been tried on [macOS] yet: it was [built and smoke-tested by CI only]. This procedure lets
you test it later on your own machine; it takes about [15] minutes and changes nothing outside Stream Dock's
plugins folder.

## What you need

- [A Mac with Apple silicon (the build is arm64 only)], [macOS 13 or later]
- MiraBox Stream Dock [version], a [N4 Pro or other device]
- [The service account / device / app the plugin talks to, and its credentials]

## Install

1. Download `[plugin].sdPlugin.zip` from [the release / the CI run's artifact: link].
2. Quit Stream Dock completely (menu bar icon, Quit).
3. Unzip into `~/Library/Application Support/HotSpot/StreamDock/plugins/`.
4. Clear the download's quarantine flag, or macOS will refuse to start the unsigned binary:
   `xattr -dr com.apple.quarantine ~/Library/Application\ Support/HotSpot/StreamDock/plugins/[plugin].sdPlugin`
5. [Create `credentials.env` next to the binary, or skip this with the fake service: see step 7 below.]
6. Start Stream Dock.

## Steps and expected results

| # | Do | Expected |
|---|---|---|
| 1 | Open Stream Dock's action list | the "[Category]" group with [n] actions is there |
| 2 | Drag "[Action (key)]" onto a key | within 5 seconds the key shows [what] |
| 3 | Press the key | [what happens on the service], the key shows [what] |
| 4 | Drag "[Action (knob)]" onto a knob (N4 Pro) | the control bar shows [what] |
| 5 | Turn the knob two ticks to the right, then press it | [expected values] |
| 6 | Open the action's settings and change [setting] | the picture follows within [n] seconds |
| 7 | [Without credentials: quit Stream Dock, start it from Terminal with the fake service] | [the controls show the fake device] |

## If something goes wrong

- The plugin's log: `~/Library/Application Support/HotSpot/StreamDock/plugins/[plugin].sdPlugin/logs/plugin.log`
- Stream Dock's own logs: look under `~/Library/Application Support/HotSpot/StreamDock/` (the exact folder is
  not verified on macOS)
- "The binary cannot be opened": repeat install step 4.

## What to send back

- macOS version, Mac model (Apple silicon or Intel), Stream Dock version and device
- For each step above: OK or not OK, and what you saw (a screenshot or photo helps)
- `logs/plugin.log` (it holds no credentials)

## Uninstall

Quit Stream Dock, delete the `[plugin].sdPlugin` folder, start Stream Dock.
