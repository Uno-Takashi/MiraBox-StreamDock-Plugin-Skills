# Step 8: Keys

Goal: key presses that do what the plan says, show the result at once, confirm it against the service, and
draw a 144x144 picture that is resent whenever it changes.

## Press handling

- Act on `keyUp`. Use `payload.settings` when present: it is the key's current configuration.
- Do the work on a worker (step 7); the handler only starts it.
- Report the outcome: `showOk` for a confirmed action when there is no other visible change, `showAlert` when
  it failed or could not be done (not configured, device missing).

## Toggles: optimistic, then confirmed

For anything with real state (a plug, a light, mute):

1. Decide the target from the state shown now (`toggle`), or from the setting (`turnOn` / `turnOff`).
2. Show the target state at once and mark it pending.
3. Send the command. On error, show the previous state and `showAlert`.
4. Confirm: poll the status every 0.5 seconds for up to about 10 seconds until it matches. While pending, do not
   let a periodic read overwrite the target: cloud status can lag seconds behind the command.
5. Settle: confirmed, clear pending; not confirmed, show what the service reports; if no read succeeded at all,
   keep the target and let the next poll correct it.

Devices that cannot report state (infrared): the last command sent is the state; say so in the docs.

## What the key shows

- A key can use manifest `States` (two images) with `setState`, or draw its own picture with `setImage`.
- When you draw: render the full 144x144 picture for the current view, send it with `setImage`, and resend the
  full picture after any change. Do not rely on a state parameter in `setImage`. Remember the last picture sent
  and skip identical ones.
- Use the icon the user chose: load it from the plugin's `static/img` (for example `key-on.png` / `key-off.png`)
  through a cache keyed on the path and modification time, and draw the value on top. The template does this:
  `render.IconCache`, `render.draw_key(picture, icon)` and `actions.ToggleKey.key_icon`.
- When the picture carries the text, send `setTitle("")` once and set `UserTitleEnabled: false`.
- For several targets in one key (a group), decide from the combined state (for example "any on, so turn all
  off") and report partial failures.

## Stepping keys

A key that steps through values (next preset, next mode) wraps around at the end, like a device button. Put two
keys side by side for up and down.

## Test

With fakes: the press sends the right command, the picture shows the target before confirmation, a failure
restores the previous picture and alerts, a lagging status does not flip the picture back, identical pictures
are not resent.

Done when these tests pass.
