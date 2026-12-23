# Step 2: Feasibility check (go / no-go)

Goal: before any design or scaffolding, show that the integration can work, what it will not do, and what
stays untested; the user approves a go, a go with limits, or a stop. The result is the first part of the
feature's `specs/<NNN-name>/research.md` (Spec Kit's Phase 0 research, written before `speckit-plan` runs).

## 1. Research in parallel

Start one subagent per question (brief: "Feasibility research" in
[../references/subagents.md](../references/subagents.md)); research inline if subagents are unavailable.

| Question | What to find |
|---|---|
| Sources and clients | every place the data can come from: each account, device, app or client (a command-line tool, desktop apps on each OS, a web API) and how they relate (the same data, or partial views that must be combined) |
| Interface | for each source: official API, local API, SDK or protocol documentation; else a credible open-source reverse-engineering project (link, license, last activity, models covered) |
| Official or undocumented | whether each source is documented and supported, or undocumented (local files, caches, internal endpoints): undocumented sources can change without notice and may be against the terms of use, so prefer official ones, say so in the report, and make the plugin fail soft |
| Authentication | token, OAuth, signed requests, local pairing; how the user obtains it; expiry and refresh; whose credentials they are and where each client keeps them. Developers and agents never open, print or copy any credentials file or token store while building or testing; a plugin feature that reads another app's token store at run time (for example asking `gh` for its token) is allowed only if the research records it, the constitution names it, and the user explicitly opts in at run time. Prefer the official way to create a key for the plugin |
| Elevation | whether any source needs administrator rights, a kernel driver or another app running (common for hardware sensors); the plugin runs as the signed-in user |
| Limits and timing | quotas, push vs polling, latency, how long a status takes to reflect a command |
| Reach per OS | Windows and macOS: network access, USB/HID access and permissions, OS APIs (for example audio volume) |
| Stream Dock side | the user's device: keys (144x144), knob control-bar segment (176x112 on the N4 Pro), touch above the knob (upstream: `touchTap`), Stream Dock version; check against [../references/hardware-notes.md](../references/hardware-notes.md) and [../references/manifest.md](../references/manifest.md) |
| Exclusive access | vendor software that holds the device, other processes (two plugins on one dongle mixed up replies), apps that must be running |
| Write risk | which requests change state; which could be destructive or irreversible |

Record every source with its URL and the date you checked it. Mark unknowns as unknown.

## 2. Read-only probe (only with consent)

When the documentation leaves doubt, propose the smallest read-only request that settles it (list devices, get
one status, enumerate HID devices) and ask first. Never write during this step.

- Run probes on the user's machine. WSL cannot see USB devices: on Windows use the host's Python with hidapi
  (from WSL, call the Windows `python.exe`) and only enumerate, for example `hid.enumerate(0x1234, 0)` with the
  vendor id from the research. If hidapi is not installed there, installing it is part of what you ask consent
  for.
- Do not print tokens; read them from the environment the user set.
- Record the command, the date, the device or account type and the result (redact identifiers).

## 3. Decide and write it down

Write `specs/<NNN-name>/research.md` from [../assets/speckit-research.md](../assets/speckit-research.md): the
verdict and each technical finding as Decision / Rationale / Alternatives considered, with the sources, probes
and risks. The verdict is one of:

- **Go**: every planned control can be built.
- **Go with limits**: some controls or OSes cannot (say which, and the alternative).
- **No-go**: the interface does not exist, cannot be reached, or the risk is too high.

List the risks and everything that will stay untested (for example "macOS build tested by CI only").

## 4. Ask

Show a five-line summary (verdict, interface and source, auth, limits, untested) and the path of the full
report. Ask the user to choose: Go / Go with limits / Stop. Do not scaffold before the answer.

Record the user's answer in the verdict. A go with limits changes the spec: update `spec.md` (the story, a
requirement or an assumption) so the spec and the research agree. Keep `research.md` current when later steps
learn something new (for example a status lag measured with the user). On a stop, keep the research: it says
why.

Done when the user approved go (or chose to stop) and `research.md` records it.
