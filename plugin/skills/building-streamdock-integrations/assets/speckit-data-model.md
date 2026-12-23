# data-model.md for a Stream Dock plugin

`specs/<NNN-name>/data-model.md` (Phase 1 of `speckit-plan`): what the plugin stores and shows, with
validation and state transitions. Names here are the names in the code, the property inspector and
`design/states.json`.

```markdown
# Data model: [plugin name]

## Action instance

One placed key or knob, identified by Stream Dock's `context`.

| Field | Type | Source | Notes |
|---|---|---|---|
| context | string | `willAppear` | unique per placed control |
| action | string | `willAppear` | `<plugin id>.<suffix>`; never renamed after a release |
| controller | `Keypad` / `Knob` | `willAppear` `payload.controller` | selects the picture size (144x144 / 176x112) |
| settings | object | `willAppear`, `didReceiveSettings` | see Settings |
| visible | bool | `willAppear` / `willDisappear` | polling runs only while visible |

## Settings (per action)

| Action | Key | Type | Default | Property inspector control | Validation |
|---|---|---|---|---|---|
| [toggle] | device | string | "" | select filled from the service | must be listed by the service |
| [level] | step | int | [5] | number | 1 to [20] |
| [level] | theme | `mono` / `status` / `accent` | `mono` | select | names match the renderer |

Credentials are not settings: they come from the environment or `credentials.env`.

## [Service / device] state

| Field | Type | Unit | Read by | Freshness |
|---|---|---|---|---|
| [power] | bool | | [GET status] | [polled every 30 s while visible] |
| [level] | int | % (0 to 100) | | [confirmed after a write] |
| [battery] | int / None | % | | None: not reported |

## View model (what a picture shows)

| Control | Fields | Text drawn | Notes |
|---|---|---|---|
| [toggle key] | power, pending | none (the title carries text) | icon from `design/final/` |
| [level knob] | label, level, battery, state | "[Living]", "[72]" | ASCII only (Pillow's default font) |

## States and transitions

| State | Entered when | Left when | Picture |
|---|---|---|---|
| not configured | no device in settings | a device is chosen | hint |
| unknown | appeared, nothing read yet | first read | `--` |
| normal | a read succeeded | | value |
| pending | a write was sent | the service confirms, or the timeout | marker |
| offline | a read failed | a read succeeds | last value, dimmed |
| [low / critical / charging / muted] | [rule] | | [as chosen in design.md] |

Knob turns: the value moves by `step`, stops at [0] and [100]; while a write is in flight only the last
requested value is kept.
```
