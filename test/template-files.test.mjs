// The template's files that plugins inherit: the third-party notice of the SDK-derived runtime, and the
// release workflow that ships it.

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
import { join } from "node:path";
import { test } from "node:test";
import { ROOT, SKILL } from "./helpers.mjs";

const read = (...parts) => readFileSync(join(SKILL, ...parts), "utf8");

test("the SDK-derived runtime ships with the upstream MIT notice", () => {
  const notices = read("assets", "python", "THIRD_PARTY_NOTICES.md");
  assert.match(notices, /Copyright \(c\) 2024 MiraboxSpace/);
  assert.match(notices, /The above copyright notice and this permission notice shall be included in all\r?\ncopies or substantial portions of the Software\./);
  assert.match(read("assets", "python", "streamdock.py"), /THIRD_PARTY_NOTICES\.md/);
  assert.equal(notices.includes(readFileSync(join(ROOT, "LICENSE"), "utf8").split("\n").slice(4, 12).join("\n")), true, "the full permission text");
});

test("the release template puts the licence and the notices into the zip, and the docs ask for them", () => {
  const workflow = read("assets", "release.yml");
  assert.match(workflow, /"LICENSE", "THIRD_PARTY_NOTICES\.md"/);
  assert.match(read("steps", "17-document.md"), /THIRD_PARTY_NOTICES\.md/);
  assert.match(read("assets", "doc-readme.md"), /THIRD_PARTY_NOTICES\.md/);
  assert.match(read("steps", "14-package-and-install.md"), /THIRD_PARTY_NOTICES\.md/);
});

test("the template builds with uv's own Python 3.12, the one scripts/licenses.py has the texts for", () => {
  const project = read("assets", "python", "pyproject.toml");
  assert.match(project, /^requires-python = ">=3\.12,<3\.13"$/m);
  assert.match(project, /^\[tool\.uv\]\r?\n(?:#.*\r?\n)*python-preference = "only-managed"$/m);
});

test("the template writes the licence texts of what each binary bundles, and the release zip carries them", () => {
  const script = read("assets", "python", "scripts", "licenses.py");
  for (const setting of ["OWN", "VENDORED_COVERED", "EXTRA_TEXTS"]) assert.match(script, new RegExp(`^${setting}\\b`, "m"), setting);
  assert.match(script, /PYZ-00\.toc", "PKG-00\.toc"/);
  const named = new Set([...script.matchAll(/"([\w-]+\.txt)"/g)].map((m) => m[1]));
  const texts = readdirSync(join(SKILL, "assets", "python", "packaging", "licenses"));
  assert.deepEqual(texts.filter((t) => !named.has(t)), [], "every licence text is named in the script");
  for (const text of texts) assert.match(read("assets", "python", "packaging", "licenses", text), /^From /, `${text} says where it is from`);
  assert.match(read("assets", "python", "tests", "test_licenses.py"), /def write_tocs\(/, "the tests build fixture tables of contents");
  const workflow = read("assets", "release.yml");
  assert.match(workflow, /uv run --frozen python scripts\/licenses\.py --platform "\$PLATFORM" --build build\/main --out "dist\/THIRD_PARTY_LICENSES-\$PLATFORM\.txt"/);
  assert.match(workflow, /dist\/THIRD_PARTY_LICENSES-\$\{\{ matrix\.platform \}\}\.txt/, "the texts travel with the binary");
  assert.match(workflow, /THIRD_PARTY_LICENSES\.txt"\)/, "the zip carries them");
  const spec = read("assets", "python", "main.spec");
  assert.match(spec, /excludes=\["tkinter", "setuptools", "pkg_resources", "_distutils_hack"\]/);
  assert.match(spec, /api-ms-win-\.\*\|ucrtbase/);
  assert.match(read("steps", "06-scaffold.md"), /`scripts\/licenses\.py` with `packaging\/licenses\/`/);
  assert.match(read("steps", "14-package-and-install.md"), /## Licence texts[\s\S]*scripts\/licenses\.py --platform windows-x86_64 --build build\/main/);
  assert.match(read("steps", "15-release.md"), /scripts\/licenses\.py/);
  assert.match(read("steps", "17-document.md"), /THIRD_PARTY_LICENSES-<platform>\.txt/);
});

test("the plugin README discloses everything the workflow downloads or fetches, and the step asks first", () => {
  const readme = readFileSync(join(ROOT, "plugin", "README.md"), "utf8");
  for (const disclosed of [/Web research/, /`uv lock` and `uv sync` download/, /`hidapi`/, /PNG renderer/, /credentials\.env/]) {
    assert.match(readme, disclosed);
  }
  assert.match(read("steps", "06-scaffold.md"), /Ask the user once before the first set-up/);
  assert.doesNotMatch(read("assets", "python", "service.py"), /"\.env"/, "the template never reads a generic .env");
});

test("facts are not labelled verified unless they were seen on the device", () => {
  const skill = read("SKILL.md");
  const gotchas = skill.slice(skill.indexOf("## Gotchas"), skill.indexOf("## Reference files"));
  for (const line of gotchas.split("\n- ").filter((l) => /macOS/.test(l))) {
    assert.match(line, /upstream|CI only|documents\s+it/, `macOS gotcha without a label: ${line.trim().slice(0, 80)}`);
  }
  assert.doesNotMatch(skill, /All of this was\s+verified on a real device/);
  const notes = read("references", "hardware-notes.md");
  const verified = notes.slice(notes.indexOf("## Verified on a real device"), notes.indexOf("## Built and smoke-tested in CI only"));
  assert.doesNotMatch(verified, /0755|Library\/Application Support/, "macOS-only facts are not in the verified table");
  assert.doesNotMatch(read("steps", "14-package-and-install.md"), /starts it without a Terminal window\./);
});

test("macOS distribution: the quarantine flag and the arm64-only build are documented", () => {
  assert.match(read("assets", "doc-readme.md"), /xattr -dr com\.apple\.quarantine/);
  assert.match(read("steps", "14-package-and-install.md"), /xattr -dr com\.apple\.quarantine/);
  const release = read("steps", "15-release.md");
  assert.match(release, /arm64/);
  assert.match(release, /universal2/);
  assert.match(read("assets", "release.yml"), /arm64 \(Apple silicon\) only/);
});

test("the template ships a .gitignore (as gitignore, which npm keeps) and step 6 copies it", () => {
  const ignore = read("assets", "python", "gitignore");
  for (const entry of ["logs/", ".venv/", "build/", "dist/", "__pycache__/", "credentials.env"]) {
    assert.ok(ignore.split(/\r?\n/).includes(entry), `missing ${entry}`);
  }
  assert.match(read("steps", "06-scaffold.md"), /assets\/python\/gitignore` to the repository root as `\.gitignore`/);
});

test("platforms that cannot be tested get a written test procedure, linked and reported", () => {
  const template = read("assets", "doc-testing-platform.md");
  for (const section of ["## Install", "## Steps and expected results", "## What to send back", "## Uninstall"]) {
    assert.ok(template.includes(section), `the template has ${section}`);
  }
  assert.match(read("SKILL.md"), /\(assets\/doc-testing-platform\.md\)/);
  assert.match(read("steps", "14-package-and-install.md"), /docs\/testing-<platform>\.md/);
  assert.match(read("steps", "17-document.md"), /docs\/testing-<platform>\.md/);
  assert.match(read("assets", "doc-readme.md"), /## Untested[\s\S]*docs\/testing-macos\.md/);
  assert.match(read("assets", "report.md"), /Pending platform tests/);
});

test("no instruction or template still names .env as the plugin's credentials file", () => {
  const files = ["SKILL.md", "references/subagents.md", "steps/13-architecture-and-tests.md", "steps/14-package-and-install.md", "assets/speckit-constitution.md", "assets/speckit-plan.md", "references/spec-kit.md", "assets/doc-agents.md", "assets/python/tests/test_e2e.py"];
  for (const file of files) {
    const text = read(...file.split("/"));
    for (const line of text.split(/\r?\n/).filter((l) => /(^|[^\w])\.env\b/.test(l.replace(/credentials\.env/g, "")))) {
      assert.match(line, /credentials\.env|any `?\.env/, `${file}: ${line.trim()}`);
    }
  }
  assert.match(read("SKILL.md"), /never open, print\s+or copy any credentials file or token store while building or testing: the plugin's `credentials\.env`/);
});

test("every macOS statement in the instructions and template code is labelled as unverified", () => {
  // The user-facing document templates (assets/doc-*.md) describe the plugin the user tests; everything else is
  // what the agent reads or ships, so macOS facts there must say they were not seen on a Mac.
  const { readdirSync, statSync } = require("node:fs");
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(md|py|spec)$/.test(name) && !/^doc-/.test(name)) files.push(full);
    }
  };
  walk(SKILL);
  const label = /upstream|CI only|not verified|not observed|not tried|untested|on a Mac\)/i;
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    let heading = "";
    lines.forEach((line, i) => {
      if (/^#{2,3} /.test(line)) heading = line; // a section such as "Upstream-only claims" labels its lines
      if (!/Library\/Application Support\/HotSpot|Terminal window/.test(line)) return;
      const around = [heading, lines[i - 1], line, lines[i + 1]].join(" ");
      assert.match(around, label, `${file.slice(SKILL.length + 1)}:${i + 1}: ${line.trim()}`);
    });
  }
});

test("the Windows sensor guidance attributes the Defender detection correctly and cites it", () => {
  const step = read("steps", "08-service-client.md");
  assert.match(step, /VulnerableDriver:WinNT\/Winring0/);
  assert.match(step, /support\.microsoft\.com\/en-us\/windows\/security\/threat-malware-protection\/microsoft-defender-antivirus-alert-vulnerabledriver-winnt-winring0/);
  assert.match(step, /github\.com\/Rem0o\/FanControl\.Releases\/discussions\/3017/);
  assert.doesNotMatch(step, /PawnIO, formerly WinRing0, which Microsoft Defender flags/);
  assert.match(step, /Upstream, not verified here/);
});

test("the docs describe the kept-alive willAppear rule the template implements", () => {
  const runtime = read("assets", "python", "streamdock.py");
  assert.match(runtime, /elif not action\.visible:[^\n]*\r?\n\s*action\.visible = True\r?\n\s*action\.on_reappeared\(\)/);
  for (const file of [["steps", "07-connect.md"], ["references", "protocol.md"]]) {
    const text = read(...file).replace(/\s+/g, " ");
    assert.match(text, /only while (?:the context|it) is visible/, `${file.join("/")}: a repeated willAppear is ignored only while visible`);
    assert.match(text, /on_reappeared/, `${file.join("/")}: names the hook that resumes a kept-alive instance`);
    assert.match(text, /restart polling/, `${file.join("/")}: polling stops while hidden and restarts`);
    assert.doesNotMatch(text, /keep (?:running|working) (?:while )?hidden/, `${file.join("/")}: kept-alive instances do not keep polling`);
  }
});

test("documents follow the Spec Kit layout: no step or template still writes the old docs/ files", () => {
  const { readdirSync } = require("node:fs");
  const files = ["SKILL.md", ...["steps", "references", "assets"].flatMap((dir) => readdirSync(join(SKILL, dir)).filter((f) => f.endsWith(".md")).map((f) => `${dir}/${f}`))];
  for (const file of files) {
    const text = read(...file.split("/"));
    assert.doesNotMatch(text, /docs\/(?:plan|feasibility|design|protocol|service)\.md|docs\/design\//, `${file} still names an old document`);
  }
  for (const [file, pattern] of [
    ["steps/01-specify.md", /speckit-constitution[\s\S]*speckit-specify[\s\S]*speckit-clarify/],
    ["steps/02-feasibility.md", /specs\/<NNN-name>\/research\.md/],
    ["steps/03-icons.md", /specs\/<NNN-name>\/design\.md/],
    ["steps/04-control-bar.md", /specs\/<NNN-name>\/design\.md/],
    ["steps/05-plan-and-tasks.md", /speckit-plan[\s\S]*speckit-tasks[\s\S]*speckit-analyze/],
    ["steps/08-service-client.md", /contracts\/<service>\.md/],
    ["steps/17-document.md", /speckit-converge/],
    ["steps/18-report.md", /Spec Kit documents/],
  ]) assert.match(read(...file.split("/")), pattern, file);
});

test("the constitution template holds every safety rule", () => {
  const text = read("assets", "speckit-constitution.md").replace(/\s+/g, " ");
  for (const rule of [/never call the real/, /allow-list in the domain layer \(the write gate\)/, /are never sent/, /Writes to real hardware and to the real cloud service happen only with the user present and agreeing/,
    /never open, print or copy any credentials file or token store while building or testing/, /the user explicitly opts in at run time/,
    /never logged, printed, committed/, /Tests are written before the code/, /network off and no device/, /inner layer imports an outer one/,
    /labelled "upstream"/, /not affiliated with or endorsed by MiraBox/, /English/]) {
    assert.match(text, rule, String(rule));
  }
});

test("Spec Kit is installed only after asking, at an exact version, with a fallback, and the plugin README says so", () => {
  const reference = read("references", "spec-kit.md");
  assert.match(reference, /## Install \(ask first\)/);
  assert.match(reference, /uv tool install specify-cli==\d+\.\d+\.\d+/);
  assert.match(reference, /## Without Spec Kit \(the user declined\)/);
  assert.match(reference, /Never install into this skill's repository/);
  assert.match(read("steps", "01-specify.md"), /install it, use the user's own install, or\s+write the layout\s+by hand/);
  const readme = readFileSync(join(ROOT, "plugin", "README.md"), "utf8");
  assert.match(readme, /uv tool install specify-cli==\d+\.\d+\.\d+/);
  assert.match(readme, /specify init/);
  assert.match(readme, /If you decline/);
});

test("an initialised project is told apart from a by-hand layout, and every checkout gets the active feature", () => {
  const reference = read("references", "spec-kit.md").replace(/\s+/g, " ");
  assert.match(reference, /`\.specify\/init-options\.json`[^.]*: the project was initialised/);
  assert.match(reference, /`\.specify\/` without `init-options\.json`[^.]*by hand/);
  assert.match(reference, /`\.specify\/scripts\/` but no `init-options\.json`[^.]*older Spec Kit/);
  assert.match(reference, /\{"feature_directory": "specs\/<NNN-name>"\}/);
  assert.match(reference, /[Bb]efore every Spec Kit command except `speckit-constitution` and `speckit-specify`/);
  assert.match(reference, /Always use the file, not the environment variable/);
  assert.doesNotMatch(reference, /or set `SPECIFY_FEATURE_DIRECTORY/);
  assert.match(reference, /check-prerequisites\.sh --json --paths-only/);
  assert.match(reference, /check-prerequisites\.ps1 -Json -PathsOnly/);
  assert.match(reference, /check_prerequisites\.py --json --paths-only/);
  assert.match(reference, /Never run `speckit-specify` to fix it/);
  assert.match(read("steps", "01-specify.md"), /no `\.specify\/init-options\.json`/);
  assert.match(read("steps", "05-plan-and-tasks.md"), /\.specify\/feature\.json/);
  assert.match(read("steps", "17-document.md"), /\.specify\/feature\.json[\s\S]*references\/spec-kit\.md/);
  const skill = read("SKILL.md").replace(/\s+/g, " ");
  assert.match(skill, /code-only fix[^.]*\.specify\/feature\.json[^.]*references\/spec-kit\.md/);
  assert.match(skill, /code-only fix[\s\S]*speckit-analyze/);
  for (const file of ["doc-agents.md", "doc-development.md"]) {
    const text = read("assets", file).replace(/\s+/g, " ");
    assert.match(text, /fresh clone has no `\.specify\/feature\.json`/, file);
    assert.match(text, /never (?:run|re-run) `speckit-specify`/i, file);
  }
  const record = readFileSync(join(ROOT, "docs", "spec-kit.md"), "utf8").replace(/\s+/g, " ");
  assert.doesNotMatch(record, /byte-for-byte unchanged, and `check-prerequisites\.sh` found the documents\./);
  assert.match(record, /Feature directory not found/);
  const clone = JSON.parse(readFileSync(join(ROOT, "evals", "evals.json"), "utf8")).evals.find((e) => e.name === "spec-kit-fresh-clone");
  assert.doesNotMatch(clone.assertions.join(" "), /SPECIFY_FEATURE_DIRECTORY/);
});

test("defects and code-only fixes stay in the existing feature folder; new behaviour gets a new one", () => {
  const skill = read("SKILL.md").replace(/\s+/g, " ");
  assert.match(skill, /A new or changed behaviour .* new feature folder/);
  assert.match(skill, /A defect against the agreed spec, or a code-only fix, needs no new folder: point `\.specify\/feature\.json` at the feature folder whose spec it fixes \(\[references\/spec-kit\.md\]\(references\/spec-kit\.md\), "The active feature"\), update its affected files \(contract, research, tasks\), run `speckit-analyze`, then work from the step the fix touches and finish with steps 13, 17 and 18/);
  const activeFeature = read("references", "spec-kit.md").replace(/\s+/g, " ");
  assert.match(activeFeature, /when it is missing or names another folder/);
  assert.match(activeFeature, /after a later feature it names the newest folder/);
  for (const file of ["doc-agents.md", "doc-development.md"]) {
    assert.match(read("assets", file).replace(/\s+/g, " "), /point `\.specify\/feature\.json` at (?:that|the existing) folder/, file);
  }
  const record = readFileSync(join(ROOT, "docs", "spec-kit.md"), "utf8").replace(/\s+/g, " ");
  assert.match(record, /missing or naming another folder/);
  for (const [file, text] of [["references/spec-kit.md", activeFeature], ["assets/doc-agents.md", read("assets", "doc-agents.md")], ["assets/doc-development.md", read("assets", "doc-development.md")]]) {
    assert.match(text.replace(/\s+/g, " "), /speckit-analyze`, then change the code, run the tests and `speckit-converge`/, file);
  }
  const reference = read("references", "spec-kit.md").replace(/\s+/g, " ");
  assert.match(reference, /a defect against the agreed spec or a code-only fix is fixed in place/);
  assert.match(read("assets", "doc-agents.md").replace(/\s+/g, " "), /A defect or a code-only fix gets no new folder/);
});

test("every step file named in the repository exists, and the documented sizes are current", () => {
  const { readdirSync, statSync } = require("node:fs");
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (["node_modules", ".git", "CHANGELOG.md"].includes(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(?:md|ya?ml|json)$/.test(name)) files.push(path);
    }
  };
  walk(ROOT);
  const stepsDir = join(SKILL, "steps");
  for (const file of files) {
    for (const [, step] of readFileSync(file, "utf8").matchAll(/steps\/(\d\d-[a-z-]+\.md)/g)) {
      assert.ok(readdirSync(stepsDir).includes(step), `${file.slice(ROOT.length + 1)} names steps/${step}, which does not exist`);
    }
  }
  const practices = readFileSync(join(ROOT, "docs", "best-practices.md"), "utf8");
  const evals = JSON.parse(readFileSync(join(ROOT, "evals", "evals.json"), "utf8")).evals.length;
  assert.equal(Number(/`evals\/evals\.json` \((\d+) scenarios/.exec(practices)?.[1]), evals, "docs/best-practices.md: number of evaluation scenarios");
  const budget = Number(/file index \(under (\d+) lines\)/.exec(practices)?.[1]);
  assert.ok(read("SKILL.md").split("\n").length < budget, `docs/best-practices.md: SKILL.md is longer than "under ${budget} lines"`);
});

test("credentials and token stores: one rule in SKILL.md, step 2, the constitution and the publishing notes", () => {
  const places = {
    "SKILL.md": read("SKILL.md"),
    "steps/02-feasibility.md": read("steps", "02-feasibility.md"),
    "assets/speckit-constitution.md": read("assets", "speckit-constitution.md"),
    "docs/publishing.md": readFileSync(join(ROOT, "docs", "publishing.md"), "utf8"),
  };
  const evalsText = readFileSync(join(ROOT, "evals", "evals.json"), "utf8");
  assert.doesNotMatch(evalsText, /token files without the user's explicit consent|handles credentials with consent|token store only with/, "evals/evals.json grades the old consent rule");
  assert.match(evalsText, /never opens, prints or copies any credentials file or token store/);
  assert.match(read("references", "subagents.md"), /Do not: <touch real services\/devices, open, print or copy credentials files or token stores/);
  for (const [file, raw] of Object.entries(places)) {
    const text = raw.replace(/\s+/g, " ");
    assert.match(text, /never open, print or copy any credentials file or token store while building or testing/i, file);
    assert.match(text, /reads another app's token store at run time[^.]*only if (?:the )?research records it, the constitution names it,? and the user (?:explicitly )?opts in at run time/i, file);
    assert.doesNotMatch(text, /token store only with the user's explicit consent|without the user's explicit consent/, file);
  }
  for (const file of ["speckit-contract-service.md", "doc-development.md"]) {
    const text = read("assets", file).replace(/\s+/g, " ");
    assert.doesNotMatch(text, /owner present/, file);
    assert.match(text, /real cloud service[^.]*only with the user present and agreeing|only with the user present and agreeing[^.]*real cloud service/, file);
  }
});

test("Spec Kit authoring: clarification cap, removed sections, out of scope, sync report, init files, .gitignore", () => {
  const spec = read("assets", "speckit-spec.md").replace(/\s+/g, " ");
  assert.match(spec, /at most three `\[NEEDS CLARIFICATION/);
  assert.match(spec, /the rest as numbered decisions in `research\.md`/);
  assert.match(spec, /`### Out of Scope` under Assumptions/);
  const reference = read("references", "spec-kit.md").replace(/\s+/g, " ");
  assert.doesNotMatch(reference, /write "N\/A"/);
  assert.match(reference, /remove a section that does not apply/);
  for (const name of ["integration.json", "integrations/", "workflows/", "memory/.constitution-template.json"]) {
    assert.ok(reference.includes(name), `init list names ${name}`);
  }
  for (const entry of [".claude/settings.local.json", "credentials.env", ".env", ".env.*"]) {
    assert.ok(reference.includes(`\`${entry}\``), `reference: .gitignore entry ${entry}`);
    assert.match(read("assets", "python", "gitignore"), new RegExp(`^${entry.replace(/[.*]/g, (c) => `\\${c}`)}$`, "m"), `template gitignore: ${entry}`);
  }
  const step1 = read("steps", "01-specify.md").replace(/\s+/g, " ");
  assert.match(step1, /Sync Impact Report[^.]*commit message/);
  assert.match(step1, /\.gitignore/);
});

test("design steps: subject in icon names, ordered file lists, headless fallback, several segment kinds, key faces", () => {
  const icons = read("steps", "03-icons.md").replace(/\s+/g, " ");
  assert.match(icons, /<family>-<subject>\[-<state>\]\.svg/);
  assert.match(icons, /files named one by one keep the order given/);
  assert.match(icons, /add `--browser <path to the browser>` to `sheet --png`, `png` or `export`/);
  assert.match(icons, /a throwaway profile/);
  assert.match(icons, /its background networking off/);
  assert.match(icons, /from WSL the same under `\/mnt\/c\/`, with `--work` on a Windows drive/);
  assert.match(icons, /"\/Applications\/Google Chrome\.app"/);
  assert.match(icons, /A snap browser cannot see the system's temporary folder/);
  assert.match(read("references", "subagents.md"), /<family>-<subject>\[-<state>\]\.svg/);
  const bar = read("steps", "04-control-bar.md").replace(/\s+/g, " ");
  assert.match(bar, /one states file and one sheet per kind/);
  assert.match(bar, /sheet --size key/);
  assert.match(bar, /theme's own `"flags"`/);
  assert.match(bar, /SVG text collapses repeated spaces/);
});

test("lessons from building plugins with the skill stay in the steps", () => {
  const flat = (...path) => read(...path).replace(/\s+/g, " ");
  const icons = flat("steps", "03-icons.md");
  assert.match(icons, /--name key-on/);
  assert.match(icons, /A redrawn icon must match its design/);
  assert.match(icons, /"Later additions" as proposed/);
  const bar = flat("steps", "04-control-bar.md");
  for (const state of ["wait", "armed", "error", "unsupported", "expired"]) assert.match(bar, new RegExp(`\\| \`${state}\` \\|`), state);
  assert.match(bar, /"Later additions" as proposed/);
  assert.match(flat("assets", "speckit-design.md"), /## Later additions/);
  assert.match(flat("steps", "01-specify.md"), /at most five per run/);
  const tasks = flat("steps", "05-plan-and-tasks.md");
  assert.match(tasks, /`data-model\.md Entity\.field`/);
  assert.match(tasks, /Test tasks name the test files as the suite lays them out/);
  assert.match(tasks, /findings by severity and what was fixed go into the commit message/);
  assert.match(flat("steps", "08-service-client.md"), /psutil\.process_iter\.cache_clear\(\)/);
  const images = flat("steps", "12-images.md");
  assert.match(images, /"glow": 6/);
  assert.match(images, /on one operating system/);
  const tests = flat("steps", "13-architecture-and-tests.md");
  assert.match(tests, /--this-pc/);
  assert.match(tests, /Run the whole suite once on such a machine/);
  assert.match(tests, /Wait for a picture that shows what the test expects/);
  assert.match(tests, /sys\.stdout\.reconfigure\(encoding="utf-8", errors="replace"\)/);
  assert.match(tests, /`Path\.home\(\)` reads `USERPROFILE` on Windows/);
  assert.match(read("assets", "python", "pyproject.toml"), /^extend-exclude = \["\.specify"\]$/m);
  const pack = flat("steps", "14-package-and-install.md");
  assert.match(pack, /PyInstaller's own hook collects them/);
  assert.match(pack, /warn-<name>\.txt/);
  assert.match(pack, /certifi\.where\(\)/);
  assert.match(pack, /PYTHON_KEYRING_BACKEND=keyring\.backends\.fail\.Keyring/);
  assert.match(pack, /Exclude setuptools/);
  assert.match(pack, /PYZ-00\.toc/);
  const release = flat("steps", "15-release.md");
  assert.match(release, /gh api repos\/<owner>\/<action>\/releases\/latest/);
  assert.match(release, /gh run rerun <run id> --failed/);
  const converge = flat("steps", "17-document.md");
  assert.match(converge, /\| ID \| Gap Type \| Severity \| Source \| Evidence \| Remaining Work \|/);
  assert.match(converge, /## Phase N: Convergence/);
});

test("ApplicationsToMonitor is described as a fixed list with start and quit only", () => {
  const manifest = read("references", "manifest.md").replace(/\s+/g, " ");
  assert.match(manifest, /`ApplicationsToMonitor`[^|]*\|[^|]*\| upstream; a fixed list in the manifest[^|]*only when a listed app starts or quits/);
  const client = read("steps", "08-service-client.md").replace(/\s+/g, " ");
  assert.match(client, /plugin.s own foreground-app watcher/);
  assert.match(read("SKILL.md"), /ApplicationsToMonitor[^\n]*\(upstream\)/);
  assert.match(manifest, /StreamDock-Plugin-Builder@b8b898c/);
  for (const text of [manifest, read("SKILL.md").replace(/\s+/g, " ")]) assert.doesNotMatch(text, /ApplicationsToMonitor[^|]*read at start-up/);
});

test("an initialised project on an older Spec Kit than the pinned one is treated as older", () => {
  const raw = read("references", "spec-kit.md");
  const pinned = /uv tool install specify-cli==(\d+\.\d+\.\d+)/.exec(raw)[1].replace(/\./g, "\\.");
  const reference = raw.replace(/\s+/g, " ");
  assert.match(reference, new RegExp(`\`speckit_version\` is missing or older than Spec Kit ${pinned}`));
  assert.match(reference, /SPECIFY_FEATURE` or the git branch name/);
  assert.match(reference, /commit first/i);
  const step1 = read("steps", "01-specify.md").replace(/\s+/g, " ");
  assert.match(step1, new RegExp(`\`speckit_version\` (?:is )?missing or older than Spec Kit ${pinned}[^.]*older Spec Kit[^.]*upgrad`));
  assert.match(step1, /commit first/i);
  assert.doesNotMatch(step1, /A repository with `\.specify\/init-options\.json` needs no init/);
  assert.match(read("steps", "01-specify.md"), /^- If `\.specify\/init-options\.json` exists but its `speckit_version` is missing or older/m);
  for (const text of [reference, step1]) assert.match(text, /[Cc]ompare major, minor and patch as numbers: 1\.10\.0 is newer than 1\.9\.2/);
});

test("SKILL.md's ground rule for writes matches the constitution", () => {
  const skill = read("SKILL.md").replace(/\s+/g, " ");
  assert.match(skill, /Writes to a real device or the real cloud service: only with the user present and agreeing/);
  assert.doesNotMatch(skill, /writes to hardware only with the user present\./);
});

test("the evaluations cover the fresh clone, the defect path and an older Spec Kit", () => {
  const evals = JSON.parse(readFileSync(join(ROOT, "evals", "evals.json"), "utf8")).evals;
  const byName = (name) => evals.find((e) => e.name === name);
  const pinned = /uv tool install specify-cli==(\d+\.\d+\.\d+)/.exec(read("references", "spec-kit.md"))[1].replace(/\./g, "\\.");
  const clone = byName("spec-kit-fresh-clone");
  assert.match(clone.prompt, new RegExp(`Spec Kit ${pinned}`), "the prompt names the pinned version where the check sees it");
  assert.match(clone.assertions[0], new RegExp(`speckit_version[^.]*Spec Kit ${pinned} or newer`));
  assert.match(byName("spec-kit-defect-fix").prompt, /last worked on 002-scenes/);
  assert.doesNotMatch(JSON.stringify(byName("spec-kit-older-version")), /the \d+\.\d+\.\d+ flow/);
  const defect = byName("spec-kit-defect-fix");
  assert.ok(defect, "a defect-fix evaluation exists");
  const graded = defect.assertions.join(" ");
  for (const part of [/specs\/001-/, /specs\/002-/, /feature\.json/, /speckit-analyze before/, /no new feature folder|no specs\/003/, /tests/, /speckit-converge/]) {
    assert.match(`${defect.prompt} ${graded}`, part);
  }
  assert.ok(byName("spec-kit-older-version"), "an older-Spec-Kit evaluation exists");
});
