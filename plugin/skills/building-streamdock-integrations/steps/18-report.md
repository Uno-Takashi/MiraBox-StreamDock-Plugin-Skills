# Step 18: Report to the user

Goal: one short report that tells the user what they have, what was verified, what was decided and what is
left, in the user's language, with links to the documents instead of repeating them.

## 1. Verify before you write

Every claim in the report must be backed by the repository or by output you produced in this session:

- re-run the checks you are going to quote (tests with coverage, lint, `check-plugin.mjs`,
  `fake-streamdock.mjs`) and copy the numbers from that output;
- open each linked document and confirm it exists and says what the report says (the Spec Kit documents in
  `specs/<NNN-name>/` and the constitution included);
- for builds per OS and releases, link the CI run or say "not run";
- for real-device and real-service checks, quote what the user saw and when; if none, say so;
- anything you could not verify is labelled "not verified" or left out.

## 2. Write it

Use [../assets/report.md](../assets/report.md). Write in the language the user writes in (a Japanese request
gets a Japanese report), headings included, keeping file names, commands and identifiers as they are. Keep it
brief: one to three lines per section, links for the details, and leave out a section that does not apply.

Sections:

1. What was built: each action, what its key or knob shows and does, devices and operating systems.
2. Feasibility and research: the verdict, the interface and its sources, what was verified on real hardware or
   the real service (with versions), what is untested (link `research.md`).
3. Design: icon, colour and control-bar candidates shown and the user's picks; mono default and the colour
   themes offered (link `design.md`).
4. Spec Kit documents: Spec Kit version (or "layout written by hand"), the constitution, and the feature folder
   with spec, research, design, plan, data model, contracts, quickstart and tasks; tasks done and open; the
   converge result.
5. Install, use, uninstall, and where the user docs, developer docs and changelog are.
6. Checks: tests and coverage, lint, builds per OS, smoke tests, real-device checks done with the user, and the
   platform tests still pending (each with its `docs/testing-<platform>.md`).
7. Safety: what must never be sent or done, how credentials are handled (link the constitution and the
   service contract).
8. Left for the user: decisions, publishing, a hardware test, open questions.

## 3. Deliver

Put the report in your final reply. If the user asked for a file, also save it (for example
`docs/report.md`), but do not commit it unless asked.

Done when the report is delivered and every claim in it was checked.
