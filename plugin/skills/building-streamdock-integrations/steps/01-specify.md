# Step 1: Specify - Spec Kit, the constitution and the spec

Goal: the plugin repository uses Spec Kit (or the same layout by hand), its constitution holds the safety
rules, and `specs/<NNN-name>/spec.md` says what every control shows and does; the user confirmed the spec.

How the skill uses Spec Kit (version, install, commands, layout, the fallback):
[../references/spec-kit.md](../references/spec-kit.md).

## 1. Gather only what changes the build

Read the conversation and the repository first. Ask (in Claude Code with `AskUserQuestion`, several questions
in one call) only for what is missing and matters:

- The service or device, the account or model, and how the user reaches it today (app, web, vendor tool).
- The Stream Dock model (keys only, or knobs with a control bar such as the N4 Pro), the Stream Dock version
  (shown in its About window) and the operating systems (Windows, macOS; Stream Dock has no Linux version).
- Per control: what it shows, what a key press does, what a knob turn and a knob press do.
- Anything the user must never risk (for example "never change the thermostat schedule").
- Spec Kit, if the repository has no `.specify/init-options.json`: install it, use the user's own install, or
  write the layout by hand (the three choices in the reference). `.specify/scripts/` without that file is an
  older Spec Kit: ask about upgrading it instead, commit first (reference, "Is Spec Kit there already?").
- If `.specify/init-options.json` exists but its `speckit_version` is missing or older than Spec Kit 1.5.1, it
  is an older Spec Kit too: ask about upgrading it, commit first. Compare major, minor and patch as numbers:
  1.10.0 is newer than 1.9.2.

Pick sensible defaults for everything else and state them in the spec's Assumptions.

## 2. Set up the repository

Create the plugin's repository folder if it does not exist (an empty git repository is enough; step 6 fills
it). Then, by the user's answer:

- Spec Kit installed and no `.specify/init-options.json` yet (no `.specify/`, or a layout written by hand):
  commit what the folder holds, then
  `specify init --here --force --non-interactive --integration <agent> --script <sh|ps|py>` as in the
  reference, and commit the generated files. A repository whose `init-options.json` records Spec Kit 1.5.1 or
  newer needs no init: make `.specify/feature.json` name the feature folder (reference, "The active feature").
- Declined: create `.specify/memory/` and `specs/` by hand (reference, "Without Spec Kit").

Either way, start the repository's `.gitignore` with `.claude/settings.local.json`, `credentials.env`, `.env`
and `.env.*` before the first commit (reference, "Initialise").

## 3. The constitution

Fill [../assets/speckit-constitution.md](../assets/speckit-constitution.md) with the project's names, devices
and limits, and pass it to `speckit-constitution` (by hand: write it as `.specify/memory/constitution.md`). Check
the result keeps every safety rule: tests never touch the real service or device, writes only through the
allow-list, the never-send list, credentials, test-first, the layers, verified facts, the unofficial notice.
`speckit-constitution` puts a Sync Impact Report (an HTML comment) at the top of the file: leave it as Spec Kit
writes it, and copy its summary (version change, principles added or changed, follow-ups) into the commit
message.

## 4. The spec

Run `speckit-specify` with the description from [../assets/speckit-spec.md](../assets/speckit-spec.md), then
check every section has its Stream Dock content (the table in that file). Run `speckit-clarify` while the spec
has open questions; the user answers them and the answers land in the spec. It asks one question at a time and
at most five per run: run it in the main agent, ask each question as it comes (in Claude Code with
`AskUserQuestion`, its options as the options: with five, put its recommended one first and leave one out, which
the user can still type), and run it again when more questions remain. Keep the spec
technology-agnostic: endpoints, polling and libraries come in step 5.

Behaviour defaults that worked on real devices (write them as assumptions the user can change):

- Act on key release (`keyUp`) and knob release (`dialUp`), not on press.
- A knob stops at its ends (clamp); a key that steps through values wraps around like a device button.
- Show a change at once, then confirm it against the service.

## 5. Confirm

Show the user stories (one line per action: shows, press, turn) and the never-send list, with the path of
`spec.md`, and ask the user to confirm or change them. Do not start the feasibility research on an
unconfirmed spec unless the user asked you to explore first.

Done when the constitution holds the safety rules and the user confirmed the spec.
