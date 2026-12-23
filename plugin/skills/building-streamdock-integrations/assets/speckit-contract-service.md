# contracts/[service].md for a Stream Dock plugin

`specs/<NNN-name>/contracts/[service].md` (Phase 1 of `speckit-plan`, kept current in step 8): every request
the plugin sends to the service or device. Name the file after it (`contracts/hue-api.md`,
`contracts/mouse-hid.md`). Copy the block below.

```markdown
# Contract: [plugin name] -> [service or device]

Everything [plugin name] sends to [service or device], how it is encoded, where it comes from and what was
verified. Every request in the code is listed here; add new ones in the same change. Sources and the reasoning
behind each choice are in `../research.md`.

## Sources

| Source | What it covers | License / terms | Checked |
|---|---|---|---|
| [Official API docs v1.1](https://example.com) | [endpoints, auth, limits] | [terms] | [YYYY-MM-DD] |
| [Open-source project](https://example.com) | [HID registers for models A, B] | [MIT] | [YYYY-MM-DD, commit abc1234] |

## Connection and authentication

[Base URL / USB VID:PID and interface / OS API. Headers, signing (algorithm, inputs, encoding). Timeouts.
Where credentials come from.]

## Requests used

| Name | Direction | Request / register | Encoding | Used by | Verified |
|---|---|---|---|---|---|
| [list devices] | read | [`GET /v1.1/devices`] | JSON | [property inspector list] | [real service, YYYY-MM-DD] |
| [set power] | write | [`POST /v1.1/devices/{id}/commands` with `{"command": "turnOn"}`] | JSON | [toggle key] | [real device, model, firmware] |
| [battery] | read | [report 0x0F, byte 3 = percent] | [uint8] | [knob] | [simulator only] |

## Errors and limits

| Code / condition | Meaning | What the plugin does |
|---|---|---|
| [HTTP 401] | [bad token] | [showAlert, log "not configured"] |
| [device offline] | | [last value, dimmed] |

Rate limits: [quota]. Polling: [intervals]. Status lag measured: [values, date].

## Safety rules

- Only the writes in the table above are sent, enforced by [the allow-list in `domain/gate.py`] (constitution
  principle I).
- Never sent: [factory reset, firmware, ...].
- Writes to real hardware or the real cloud service happen only with the user present and agreeing.

## Untested

- [models, firmware versions, OSes not tried]
```
