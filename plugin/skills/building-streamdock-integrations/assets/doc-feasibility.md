# Feasibility

Checked on [YYYY-MM-DD] for [plugin name]. Verdict: **[Go / Go with limits / No-go]** (approved by the user on
[YYYY-MM-DD]).

## Summary

- Interface: [official REST API v1.1 / local API / HID protocol from an open-source project], [link]
- Authentication: [token + secret, signed requests; the user creates it in the vendor app]
- Limits: [calls per day; status lag after a command]
- Operating systems: [Windows (verified), macOS (expected, not tested)]
- Stream Dock: [N4 Pro: keys 144x144, knob segment 176x112; Stream Dock x.y.z]
- Not possible / limits: [what the plan wanted that cannot be done, and the alternative]

## Findings

| Question | Answer | Source | Checked |
|---|---|---|---|
| Interface exists and is documented | | [URL] | [date] |
| Authentication and credentials | | | |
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

- [Writes allowed only for ...; never send ...]
- [Vendor software must / must not run while the plugin runs]
- [One process per device]

## Open questions

- [...]
