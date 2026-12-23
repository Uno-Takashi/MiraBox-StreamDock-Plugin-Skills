# research.md for a Stream Dock plugin

`specs/<NNN-name>/research.md` is the plan's Phase 0. Step 2 writes the feasibility part before
`speckit-plan` runs; step 5 tells `speckit-plan` to keep it and add its own decisions below. Every decision uses
Spec Kit's format: Decision, Rationale, Alternatives considered.

```markdown
# Research: [plugin name]

## Feasibility verdict

- **Decision**: [Go / Go with limits / No-go], approved by the user on [YYYY-MM-DD] ([the user's words or
  choice]).
- **Rationale**: [the interface exists and is reachable from Windows and macOS; limits below]
- **Alternatives considered**: [another interface or client, and why not]
- Not possible / limits: [what the spec wanted that cannot be done, and the alternative the user accepted]

## Summary

- Interface: [official REST API v1.1 / local API / HID protocol from an open-source project], [link]
- Authentication: [token + secret, signed requests; the user creates it in the vendor app]
- Limits: [calls per day; status lag after a command]
- Operating systems: [Windows (verified), macOS (expected, not tested)]
- Stream Dock: [N4 Pro: keys 144x144, knob segment 176x112; Stream Dock x.y.z]
- Spec Kit: [1.5.1 via specify init / layout written by hand]

## Sources

| Source | Official or undocumented | What it covers | Checked |
|---|---|---|---|
| [Official API docs v1.1](https://example.com) | official | [endpoints, auth, limits] | [YYYY-MM-DD] |
| [Open-source project](https://example.com) | undocumented (reverse-engineered, [licence], last commit [date]) | [HID reports for models A, B] | [YYYY-MM-DD] |

## Findings

| Question | Answer | Source | Checked |
|---|---|---|---|
| Interface exists and is documented | | [URL] | [date] |
| Authentication and credentials | | | |
| Elevation (administrator, driver, another app running) | | | |
| Rate limits, push or poll, latency | | | |
| Reach on Windows | | | |
| Reach on macOS | | | |
| Stream Dock controls on the user's device | | | |
| Exclusive access (vendor software, other processes) | | | |
| Write risks | | | |

## Probes on the real service or device

| Date | Command or request (read-only) | Device / account | Result |
|---|---|---|---|
| [date] | [`GET /v1.1/devices`] | [hub model, firmware] | [OK, 4 devices listed] |

[Write "None" if no probe was run.]

## Verified and unverified

- Verified on real hardware or the real service: [what, with versions]
- Verified only in CI or with fakes: [what]
- Not verified: [what, and why]

## Risks and safety rules

- [Writes allowed only for ...; never send ...] (the allow-list goes into `contracts/[service].md`)
- [Vendor software must / must not run while the plugin runs]
- [One process per device]

## Open questions

- [...]

## Plan decisions

[Added by `speckit-plan` in step 5: Decision / Rationale / Alternatives considered for each technical choice,
for example the client library, the polling interval, the image renderer.]
```
