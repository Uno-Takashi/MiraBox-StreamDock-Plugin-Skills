# Stream Dock additions to spec.md

`speckit-specify` writes `specs/<NNN-name>/spec.md` from Spec Kit's spec template. Give it a description that
already holds the answers below, then check that each section of the spec contains its Stream Dock part. The
spec says what the user sees and why; endpoints, libraries and polling code belong in `plan.md`.

## Description to pass to speckit-specify

```text
[Plugin name]: a MiraBox Stream Dock plugin that [shows / controls what] on [service or device, model,
account type]. Device: [N4 Pro (keys and knobs with a control bar) / keys-only model], Stream Dock
[version], [Windows 11 / macOS]. Actions: [toggle key: shows on/off, press toggles power]; [level knob: shows
level, battery and state in the control bar, turn changes the level in steps of N and stops at the ends, press
mutes]. Never: [factory reset, firmware, schedules]. Tests must never touch the real [service / device].
```

## What each spec section must contain

| Spec section | Stream Dock content |
|---|---|
| User Scenarios & Testing | One user story per action (P1 the action the user cares most about). Each says what the key or the control-bar segment shows and what a press, a knob turn and a knob press do. Independent Test: how to show it with the fake Stream Dock and fake service. |
| Acceptance Scenarios | Given/When/Then per gesture and per state, for example: Given the light is off, When the key is released, Then the key shows "on" at once and the service receives one turn-on; Given the level is at the maximum, When the knob turns right, Then nothing is sent. |
| Edge Cases | nothing read yet (`--`), service or device offline (last value, dimmed), request failed (alert, real value restored), not configured (a hint on the key), fast knob turns (only the last value is sent), several controls showing the same value (one poller), Stream Dock restarted. |
| Functional Requirements | FR per behaviour, plus: only the writes in the allow-list are sent; the never-send list; credentials only from the environment or a file the user created; tests run without the real service or device and are written before the code (so `speckit-tasks` adds test tasks); the plugin is labelled unofficial. |
| Key Entities | the action instance (one placed key or knob), its settings, the device or account, the value shown. |
| Success Criteria | measurable: a change shows on the key within [0.2 s] and is confirmed within [N s]; calls per day below [quota]; the plugin runs [N] hours without errors in its log; every state of every control has a picture the user approved. |
| Assumptions | Stream Dock version and device, operating systems, the account type, behaviour defaults (act on key release and knob release; a knob clamps at its ends; a stepping key wraps). What the plugin will not do goes in a `### Out of Scope` under Assumptions (Spec Kit's template has no section of its own for it). |

Mark anything unknown `[NEEDS CLARIFICATION: ...]` and let `speckit-clarify` ask about it. `speckit-specify`
keeps at most three `[NEEDS CLARIFICATION: ...]` markers: leave the three most important in the spec, and record
the rest as numbered decisions in `research.md` (Decision / Rationale / Alternatives considered, the open ones
marked open). Remove a section that does not apply instead of writing "N/A", as Spec Kit's specify command
asks.
