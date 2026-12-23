# Step 3: Icons - monochrome SVG first, colour second, the user picks at each stage

Goal: one icon per action and state, chosen by the user from candidates, rendered to PNG for the device, with
the choice recorded in the feature's `specs/<NNN-name>/design.md`.

Work in the plugin repository: design sources in `design/` (the build reads `design/final/`), the sheets shown
to the user in the feature folder, `specs/<NNN-name>/design/` (the commands below use `specs/001-light`).
Replace `$SKILL_DIR` with this skill's folder in every command (see SKILL.md).

## Contents

- Stage A: monochrome candidates
- Stage B: colour treatments
- Stage C: the chosen icons in design/final
- PNG renderer (optional, ask first)
- Record the decision

## Stage A: monochrome candidates

1. List what needs drawing:
   - keys: one picture per state (on / off, cool / heat) and the 72x72 action-list icon;
   - knob-only actions: only the 72x72 action-list icon (the control-bar picture is step 4's design);
   - the plugin icon (144x144) and the category icon (56x56).
2. Write the starting files once: `node $SKILL_DIR/scripts/svg-tools.mjs init design` (an icon template, a
   control-bar layout and its states for step 4). Rules for every candidate, as in `design/icon-template.svg`:
   - `viewBox="0 0 144 144"`, drawn with `stroke="currentColor"` / `fill="currentColor"` only, so one value
     tints it;
   - parts that may take a second colour carry `class="accent"` and set their own `stroke` or `fill`;
   - no text (titles carry text), no `<style>`, `<script>`, filters or raster images;
   - 12 px of margin and strokes of at least 6 px: the same file is shown at 72x72 in the actions list.
3. Draw 3 to 6 style families (for example outline, filled, rounded, geometric, line-and-dot), one file per icon
   and state, named `design/icons/<action>/<family>-<subject>[-<state>].svg` (for example
   `outline-plug-on.svg`): the sheet captions show only the file name, so the subject must be in it. Use the
   same family names for every icon so the user picks a family once. Hand one action per subagent (brief: "Icon candidates" in
   [../references/subagents.md](../references/subagents.md)).
4. Lint, fix every error, read every warning (colours, thin strokes, another viewBox), repeat. Margins and
   balance are for your own eyes:
   ```bash
   node $SKILL_DIR/scripts/svg-tools.mjs check design/icons
   ```
5. Build the sheet at the real key size (labels A, B, C... are per file and `labels.json` maps them). A folder
   is read in file-name order; files named one by one keep the order given, so for a grid with one row per
   subject and one column per family list the files row by row and set `--columns` to the number of families:
   ```bash
   node $SKILL_DIR/scripts/svg-tools.mjs sheet --size key --png --title "Icons round 1" --out specs/001-light/design/icons-round-1 design/icons
   ```
   Monochrome icons are drawn white on black. Look at `sheet.png` yourself before showing it. Without the PNG
   renderer the command writes `sheet.html` and `sheet.svg` and then exits 3; that is not a failure. Add
   `--browser` to render the PNG with an installed browser ("PNG renderer" below); with neither, you cannot see
   the result: say so and ask the user to open `sheet.html`.
6. Ask which family to keep. Ask by family name, with the letters of one representative per family as
   evidence; `AskUserQuestion` takes about four options per question, so with more families ask for the name or
   letter as free text. Give the sheet path (or publish it as an artifact when that tool is available). Iterate
   on feedback, for example "family C but the plug's cord from A", until the user is happy.

## Stage B: colour treatments

1. Make treatments of the chosen icons, plus a dim off-state:
   ```bash
   node $SKILL_DIR/scripts/svg-tools.mjs treat design/icons/plug/rounded-plug-on.svg --treatment all --accent "#34d399" --accent2 "#22d3ee" --out design/colour/plug
   node $SKILL_DIR/scripts/svg-tools.mjs treat design/icons/plug/rounded-plug-off.svg --treatment off --out design/colour/plug
   ```
   Treatments: `mono` (white on black), `flat` (accent lines on a dark tile), `duotone` (white with the
   `class="accent"` parts in the accent), `gradient` (lines painted with an accent gradient), `pastel` (a pale
   tile with dark lines of the accent hue), `neon` (glowing accent lines on black; the glow is a filter, fine for
   PNG), and `off` (dim grey). Outputs are named `<icon file name>-<treatment>.svg`; `--name key-on` names them
   `key-on-<treatment>.svg` instead, so treatments of icons from different folders cannot collide.
2. Sheet again (`--title "Colour round 1"`, `--out specs/001-light/design/colour-round-1 design/colour`), look
   at it, ask again. Iterate.

A precedent from one of the verified plugins: its author compared dark, pastel tile, gradient tile, aurora and
neon/fluorescent families, chose one, then asked to change one member of it. Its knob pictures stayed white-only
(step 4).

## Stage C: the chosen icons in design/final

Copy the chosen, coloured SVGs into `design/final/`, each named after the image it becomes, without the
extension: the manifest's image file names (for the template: `plugin.svg`, `category.svg`, `icon-toggle.svg`,
`icon-level.svg`, `key.svg`) plus the key's runtime pictures (`key-on.svg`, `key-off.svg` for a toggle). This
folder is the single source of the device icons.

The PNGs are made in step 6, once the plugin folder exists, by `svg-tools.mjs export`, which renders every
file at the size the manifest uses for it. The scaffold's placeholder generator never overwrites an existing
image, so the exported icons stay. Ship PNG: upstream says `setImage` accepts URL-encoded SVG Tiny 1.2 data URLs,
but that is not verified here; use SVG on the device only if the feasibility step tested it on the user's device.

## PNG renderer (optional, ask first)

PNG output needs the npm package `@resvg/resvg-js` at exactly version 2.6.2 (prebuilt binaries, no system
libraries). The scripts never download or install anything. `node $SKILL_DIR/scripts/svg-tools.mjs renderer` says
whether it is there and names the folders it looks in: the folder in `SVG_TOOLS_RESVG_DIR`, then the cache folder
`$XDG_CACHE_HOME/mirabox-streamdock-plugin-skills/resvg` (without `XDG_CACHE_HOME`:
`~/.cache/mirabox-streamdock-plugin-skills/resvg`; on Windows `%LOCALAPPDATA%\mirabox-streamdock-plugin-skills\resvg`).
If it is missing, ask the user whether to install it. With their agreement, install that exact version into the
cache folder (macOS and Linux shell; on Windows use the `%LOCALAPPDATA%` folder above as the prefix):

```bash
npm install --prefix "${XDG_CACHE_HOME:-$HOME/.cache}/mirabox-streamdock-plugin-skills/resvg" --no-save --no-package-lock @resvg/resvg-js@2.6.2
```

Then run `svg-tools.mjs renderer` again: it must say OK.

Without the renderer, a Chrome, Chromium or Edge the user already has makes the PNGs in headless mode: add
`--browser <path to the browser>` to `sheet --png`, `png` or `export`. That is not an install: tell the user which
browser you run. It opens only local pages, with a throwaway profile (the user's own profile is not touched) and
its background networking off. Each picture becomes a page of exactly its size on a transparent background, shot
and checked for its size and for not being blank (an SVG the browser cannot load); the pages go into a new folder
that is removed afterwards. Usual paths:

- Windows: `C:\Program Files\Google\Chrome\Application\chrome.exe` or
  `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`; from WSL the same under `/mnt/c/`, with
  `--work` on a Windows drive (the Windows browser cannot write to a Linux folder), such as Windows' temporary
  folder, which `wslpath "$(cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')"` prints:
  ```bash
  node $SKILL_DIR/scripts/svg-tools.mjs sheet --png --browser "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" --work "<Windows temporary folder>" --title "Icons round 1" --out specs/001-light/design/icons-round-1 design/icons
  ```
- macOS: the app bundle, `"/Applications/Google Chrome.app"` (the program inside it is found).
- Linux: `/usr/bin/google-chrome` or `/usr/bin/chromium`. A snap browser cannot see the system's temporary
  folder: pass `--work` with a folder in your home whose name does not start with a dot (Flatpak browsers are not
  tried). As root (in some containers) Chrome does not start with its sandbox on: run the command as a normal
  user rather than turning the sandbox off.

Checked from WSL on Windows 11 with Chrome 159 against the renderer: icons came out at the same sizes with
transparent corners and the same strokes, only the edge smoothing differed; text uses the browser's fonts, so text
widths in mockups differ a little. The skill's CI renders with the runners' Chrome on Windows, macOS and Linux;
Edge and Chromium are not tried. Look at the PNGs as before: a browser that may not open local files (a managed
browser's policy) shoots its own error page, which passes the size check.

With neither the renderer nor a browser: show the HTML sheets, and make the device PNGs another way. Pillow cannot
read SVG, so either the user exports PNGs from the chosen SVGs with a vector editor, or you redraw the chosen icon
with the plugin's Pillow renderer from the SVG's shapes, as the verified plugins drew their icons. A redrawn icon
must match its design: take every coordinate and stroke width from the SVG (scaled by size / 144), then look at
the Pillow PNG next to `design/final/`'s sheet at the same size, and record in `design.md` that the device icons
are drawn, not exported.

## Record the decision

Fill the icon part of [../assets/speckit-design.md](../assets/speckit-design.md) as
`specs/<NNN-name>/design.md`: the sheets (kept in `specs/<NNN-name>/design/`), the families and treatments
shown, what the user chose and changed, and the commands that regenerate the PNGs. Commit the source SVGs.

An icon needed after the user's picks (an action the plan adds later) is drawn in the chosen family and
treatment and shown to the user on a sheet of its own. Until the user approves it, `design.md` lists it under
"Later additions" as proposed, and the report says so.

Done when the user chose icons and colours, the chosen SVGs are in `design/final/` under the image names and
`specs/<NNN-name>/design.md` records it.
