# Step 10: Knobs

Goal: turns and presses that feel immediate, never flood the service, and a control-bar picture that matches
the design chosen in step 4.

## Events

- `dialRotate`: `payload.ticks` is signed (positive = clockwise); several ticks can arrive in one event.
- `dialUp`: the knob was pressed and released. Act here (refresh, toggle, mute).
- `touchTap` (upstream, N4 Pro screen above the knob): if you support it, call the same method as `dialUp`.
- Draw for `payload.controller == "Knob"`: 176x112 on the N4 Pro, or `payload.width` / `payload.height` when
  Stream Dock sends them.

## Turning: show at once, write the last value

1. Compute the target from the value shown now (including a pending one): `target = step(value, ticks)`.
2. Clamp at the ends: a knob does not jump from the maximum back to the minimum.
3. Show the target immediately (pending).
4. Coalesce: if no write is running, start one; if one is running, only replace the pending target. When a
   write finishes, write the latest target if it changed; stop when it is reached. The template's
   `controls.LatestValueWriter` does this.
5. When the write succeeds, show the written value and clear pending (read back first if the service applies
   changes late); on failure, show the real value and `showAlert`.

For services that only take "one step up / one step down" commands (infrared brightness), queue the steps
instead, cap the queue (for example 10) so a fast spin does not keep changing things after the knob stops, keep
a pause between commands (for example 0.5 seconds) so each registers, and drop what is left after an error.

Step sizes: align to multiples of the step (from 46 with a step of 5, one tick up is 50, not 51). Offer the
step as a setting when users differ (1, 2, 5).

## What the segment shows

Implement the layout and themes chosen in step 4 (rendering: step 12). Send `setTitle("")` once; the picture
carries everything. Redraw on every change of value, pending state, battery, connection or settings, and skip
identical pictures.

## Test

With fakes: one tick changes one step; ten fast ticks while the service is slow produce one or two writes ending
at the right value; the ends clamp; a failed write restores the real value and alerts; the picture is 176x112.

Done when these tests pass.
