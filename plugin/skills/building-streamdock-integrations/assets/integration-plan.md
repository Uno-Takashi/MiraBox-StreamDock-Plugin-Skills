# Integration plan: [plugin name]

Confirmed by the user on [YYYY-MM-DD].

## Goal

[One or two sentences: what the user wants to see and control from Stream Dock.]

## Environment

- Service or device: [name, model, account type]
- Stream Dock device: [N4 Pro / keys-only model], Stream Dock version [x.y.z]
- Operating systems: [Windows 11, macOS 15]
- Plugin id: [com.yourname.thing]; language: [Python 3.12 (default) / Node.js]

## Actions

| UUID suffix | Controller | Shows | Press | Turn | Settings |
|---|---|---|---|---|---|
| [toggle] | Keypad | [on/off picture] | [toggle power] | - | [device] |
| [level] | Knob | [level, battery, state] | [mute / refresh] | [level +-step, clamped] | [device, step, theme] |

## Service calls

| Gesture or timer | Call | Read / write | Expected latency |
|---|---|---|---|
| [key press] | [POST /devices/{id}/commands turnOn] | write | [~1 s, status lags ~2 s] |
| [every 30 s while visible] | [GET /devices/{id}/status] | read | |

Polling budget: [controls] x 86400 / [interval s] = [calls/day] against a quota of [quota].

## Feedback

- While waiting: [target shown at once, marked pending]
- On failure: [showAlert, real value restored]
- Nothing read yet: [`--`]; offline: [last value, dimmed]

## Credentials

[What is needed, where the user gets it, where the plugin reads it (the environment, or a credentials file the
user creates: `credentials.env` next to the executable, or the file `PLUGIN_CREDENTIALS_FILE` names). Never in
settings, manifest or code.]

## Safety

- Allowed writes: [list, nothing else]
- Never send: [factory reset, firmware update, schedules, ...]
- Needs the user present: [any write to the real device, installing into Stream Dock]

## Tests

- Real service and devices are never used by tests.
- Fakes: [local fake HTTP server / simulator / in-memory fake], [fake Stream Dock]
