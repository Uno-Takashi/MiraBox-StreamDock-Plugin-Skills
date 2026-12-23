# [Plugin name]

[One sentence: what it shows and controls on a MiraBox Stream Dock.] Unofficial: not affiliated with or endorsed
by MiraBox [or the service vendor].

![The key and the control bar](docs/images/overview.png)

## Actions

| Action | Where | Shows | Press | Turn |
|---|---|---|---|---|
| [Light (key)] | key | [on / off] | [toggle] | - |
| [Light level (knob)] | knob, N4 Pro control bar | [level, state] | [toggle] | [level +- step] |

### Settings

| Setting | Values | Default | Applies to |
|---|---|---|---|
| Device | [devices found] | first found | all |
| Step | 1, 2, 5 | 2 | knob |
| Theme | mono, [accent] | mono | knob |

## Requirements

- MiraBox Stream Dock [version tested] on Windows [10/11] or macOS [11+]
- [Service account / device model / app]
- [Credentials: how to create them]

## Install

1. Download `[plugin].sdPlugin.zip` from the latest release.
2. Quit Stream Dock completely (right-click the tray icon, Quit).
3. Unzip into the plugins folder:
   - Windows: `%APPDATA%\HotSpot\StreamDock\plugins\`
   - macOS: `~/Library/Application Support/HotSpot/StreamDock/plugins/`. The binary is not signed by Apple, so
     macOS keeps the download's quarantine flag and refuses to start it; clear the flag once:
     `xattr -dr com.apple.quarantine ~/Library/Application\ Support/HotSpot/StreamDock/plugins/[plugin].sdPlugin`.
     [The macOS build runs on Apple silicon (arm64) only.]
4. [Create `credentials.env` next to the executable with `PLUGIN_SERVICE_URL=...` and `PLUGIN_SERVICE_TOKEN=...`
   (or set those environment variables, or point `PLUGIN_CREDENTIALS_FILE` at another file). The plugin reads
   nothing else, sends the token only to that service, and logs where the credentials came from, never their
   values.]
5. Start Stream Dock and drag the actions from the "[Category]" group onto keys or knobs.

Update: quit Stream Dock, replace the folder (keep your credentials file), start Stream Dock.

Uninstall: quit Stream Dock, delete the `[plugin].sdPlugin` folder, start Stream Dock.

## Troubleshooting

| Problem | Fix |
|---|---|
| The actions do not appear | Restart Stream Dock; it reads new plugins only at start-up. |
| A key shows a warning triangle | [Credentials missing or device offline]; see `logs/plugin.log` in the plugin folder. |
| [...] | |

## Untested

[What has not been tried yet, for example: "macOS: built and smoke-tested by CI, not tried on a Mac. To test it,
follow docs/testing-macos.md and send back the results."]

## Safety

[What the plugin writes to the service or device, and what it never sends.] Details:
`specs/[001-name]/contracts/[service].md`; the rules: `.specify/memory/constitution.md`.

## Development

See `docs/development.md`. Coding agents: `AGENTS.md`. How it was specified, researched and designed (GitHub
Spec Kit): `specs/[001-name]/` and the constitution in `.specify/memory/constitution.md`.

## License

[MIT]. Parts of the plugin runtime are derived from the MiraboxSpace StreamDock-Plugin-SDK (MIT); its notice and
the list of the software bundled in the binary are in `THIRD_PARTY_NOTICES.md`, and the full licence texts of that
software in the zip's `THIRD_PARTY_LICENSES.txt`. Not affiliated with MiraBox or [the service vendor].
