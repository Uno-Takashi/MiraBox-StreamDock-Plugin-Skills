# contracts/streamdock.md for a Stream Dock plugin

`specs/<NNN-name>/contracts/streamdock.md`: the part of the Stream Dock protocol this plugin uses, per action.
List only what the code handles and sends; the protocol itself is described in the skill's
`references/protocol.md` (verified or upstream), so link it rather than copying it.

```markdown
# Contract: Stream Dock <-> [plugin name]

Plugin id `[com.yourname.thing]`; Stream Dock [version]; the plugin connects to `ws://127.0.0.1:<port>` and
registers with `registerEvent` and the plugin UUID it was started with.

## Events handled

| Event | Actions | Fields used | What the plugin does |
|---|---|---|---|
| willAppear | all | context, action, payload.controller, payload.settings | create the controller, draw, start polling |
| willDisappear | all | context | stop polling (drop the controller unless kept alive) |
| didReceiveSettings | all | payload.settings | apply, redraw |
| keyUp | [toggle] | payload.settings | toggle; show at once, confirm |
| dialRotate | [level] | payload.ticks | change the level by ticks x step, clamped |
| dialUp | [level] | | [mute / refresh] |
| sendToPlugin | all | payload.request | answer the property inspector (below) |

## Commands sent

| Command | When | Payload |
|---|---|---|
| setImage | after any change of the view model, never twice the same | target 0, a PNG data URL of 144x144 (key) or 176x112 (knob) |
| setTitle | [only for ...] | |
| showAlert | a user action failed | |
| setSettings | the plugin changes a setting | the whole settings object |
| sendToPropertyInspector | answers | below |

## Property inspector messages

| Direction | Message | Fields |
|---|---|---|
| inspector -> plugin | `{"request": "listDevices"}` (`sendToPlugin`) | |
| plugin -> inspector | `{"devices": [{"id": "...", "name": "..."}]}` or `{"error": "..."}` (`sendToPropertyInspector`) | the template's `pi.js` fills `<select data-source="devices">` |

## Manifest

Actions and controllers as in `<plugin id>.sdPlugin/manifest.json`: [toggle: Keypad], [level: Knob]. Stream
Dock reads the manifest only at start-up.
```
