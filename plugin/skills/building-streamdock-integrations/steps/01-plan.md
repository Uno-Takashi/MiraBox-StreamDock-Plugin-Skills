# Step 1: Plan the integration

Goal: a short written plan the user confirmed: every action, what it shows, what each gesture does, which
service calls that makes, and what must never happen.

## 1. Gather only what changes the build

Read the conversation and the repository first. Ask (in Claude Code with `AskUserQuestion`, several questions
in one call) only for what is missing and matters:

- The service or device, the account or model, and how the user reaches it today (app, web, vendor tool).
- The Stream Dock model (keys only, or knobs with a control bar such as the N4 Pro), the Stream Dock version
  (shown in its About window) and the operating systems (Windows, macOS; Stream Dock has no Linux version).
- Per control: what it shows, what a key press does, what a knob turn and a knob press do.
- Anything the user must never risk (for example "never change the thermostat schedule").

Pick sensible defaults for everything else and state them in the plan.

## 2. Write the plan

Create the plugin's repository folder now if it does not exist (an empty git repository is enough; step 5 fills
it), so the plan and the feasibility report live in its `docs/` from the start. Copy
[../assets/integration-plan.md](../assets/integration-plan.md) to `docs/plan.md` and fill it in:

- **Action table**: UUID suffix, controller (`Keypad` / `Knob`), what it shows, press, turn, settings.
- **Service calls per gesture**: read or write, endpoint or request, expected latency.
- **Polling**: interval per value, only while a control is visible, one poller shared by all controls that
  show the same thing. Estimate calls per day: controls x 86400 / interval, compare with the quota.
- **Feedback**: what the control shows while waiting, after a failure (`showAlert`), when nothing was read
  yet (`--`), and when the device or service is offline (last value, dimmed).
- **Credentials**: what is needed, where the user gets it, where the plugin reads it (environment variables,
  then a file next to the executable). Never in the manifest, settings or code.
- **Safety**: the allow-list of writes (only what the controls need); requests that must never be sent
  (factory reset, firmware, schedules, anything destructive); what needs the user present.
- **Test policy**: real service and devices never touched by tests; which fakes or simulators replace them.

Behaviour defaults that worked on real devices:

- Act on key release (`keyUp`) and knob release (`dialUp`), not on press.
- A knob stops at its ends (clamp); a key that steps through values wraps around like a device button.
- Show a change at once, then confirm it against the service.

## 3. Confirm

Show the action table and the safety list and ask the user to confirm or change them. Do not start the
feasibility research on an unconfirmed plan unless the user asked you to explore first.

Done when the user confirmed the plan.
