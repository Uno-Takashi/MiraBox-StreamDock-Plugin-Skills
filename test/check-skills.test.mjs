import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { solidPng } from "../plugin/skills/building-streamdock-integrations/scripts/lib/images.mjs";
import { checkRepository, listingIconProblem, markdownLinks, parseFrontmatter } from "../scripts/check-skills.mjs";
import { ROOT, tempDir } from "./helpers.mjs";

const SKILL_REL = join("plugin", "skills", "building-streamdock-integrations");

/** A copy of the parts of the repository the check reads. */
function copyRepo(t) {
  const dir = tempDir(t, "msps-check-");
  for (const part of ["plugin", ".claude-plugin", ".claude", "evals", "package.json", "CHANGELOG.md", "LICENSE"]) {
    cpSync(join(ROOT, part), join(dir, part), { recursive: true, filter: (src) => !/node_modules|__pycache__|\.venv/.test(src) });
  }
  return dir;
}

function edit(file, change) {
  writeFileSync(file, change(readFileSync(file, "utf8")));
}

function errorsOf(dir) {
  return checkRepository(dir).errors.join("\n");
}

test("the repository passes", () => {
  const report = checkRepository(ROOT);
  assert.deepEqual(report.errors, []);
});

test("frontmatter parser: scalars, quoted strings, folded blocks, nested metadata", () => {
  const parsed = parseFrontmatter('---\nname: x\ndescription: >-\n  one\n  two\nmetadata:\n  version: "1.0"\n  internal: "true"\n---\nbody\n');
  assert.deepEqual(parsed.data, { name: "x", description: "one two", metadata: { version: "1.0", internal: "true" } });
  assert.equal(parsed.body, "body\n");
  assert.match(parseFrontmatter("no frontmatter").error, /must start/);
  assert.match(parseFrontmatter("---\n- list item\n---\n").error, /cannot parse/);
});

test("frontmatter parser rejects plain values that real YAML parsers read differently", () => {
  assert.match(parseFrontmatter("---\nname: x\ndescription: Does a (b, c): then d\n---\n").error, /description: .*": "/);
  assert.match(parseFrontmatter("---\nname: x\ndescription: ends with a colon:\n---\n").error, /description: .*": "/);
  assert.match(parseFrontmatter("---\nname: x\ndescription: one #two\n---\n").error, /description: .*" #"/);
  assert.match(parseFrontmatter("---\nname: x\nmetadata:\n  note: a: b\n---\n").error, /metadata\.note: .*": "/);
  for (const start of ["#x", "`npx x` runs", "@x", "&a x", "*a", "!tag x", "[a, b]", "{a: b}", "%x", "- item", "? x", "> text", "| text"]) {
    assert.match(parseFrontmatter(`---\nname: x\ndescription: ${start}\n---\n`).error ?? "", /description: .*must not start with/, start);
  }
  assert.match(parseFrontmatter("---\nname: x\nmetadata:\n  note: #x\n---\n").error, /metadata\.note: .*must not start with "#"/);
  assert.deepEqual(parseFrontmatter("---\nname: x\ndescription: -x and ?y and 3:00pm\n---\n").data.description, "-x and ?y and 3:00pm");
  const ok = parseFrontmatter('---\nname: x\ndescription: "quoted: fine"\nlong: >-\n  folded: fine\nurl: https://example.com/a#b\n---\n');
  assert.deepEqual(ok.data, { name: "x", description: "quoted: fine", long: "folded: fine", url: "https://example.com/a#b" });
});

test("markdown links ignore fenced code", () => {
  const links = markdownLinks("[a](x.md)\n```\n[b](y.md)\n```\n![c](img.png)");
  assert.deepEqual(links, [{ image: false, target: "x.md" }, { image: true, target: "img.png" }]);
});

test("name rules", (t) => {
  const dir = copyRepo(t);
  edit(join(dir, SKILL_REL, "SKILL.md"), (s) => s.replace("name: building-streamdock-integrations", "name: Building_Claude"));
  const errors = errorsOf(dir);
  assert.match(errors, /lowercase letters, digits and single hyphens/);
  assert.match(errors, /must equal the folder name/);
  assert.match(errors, /reserved word "claude"/);
});

test("description rules: person, when-clause, angle brackets, length", (t) => {
  const dir = copyRepo(t);
  edit(join(dir, SKILL_REL, "SKILL.md"), (s) => s.replace(/^description: .*$/m, `description: You can use this <tool> for things. ${"x".repeat(1024)}`));
  const errors = errorsOf(dir);
  assert.match(errors, /third person/);
  assert.match(errors, /Use when/);
  assert.match(errors, /must not contain < or >/);
  assert.match(errors, /the limit is 1024/);
});

test("only Agent Skills specification fields in a distributable skill; metadata values are strings", (t) => {
  const dir = copyRepo(t);
  edit(join(dir, SKILL_REL, "SKILL.md"), (s) => s.replace("license: MIT", "license: MIT\nargument-hint: x").replace(/^  version: "[^"]*"$/m, "  version: 0.1"));
  const errors = errorsOf(dir);
  assert.match(errors, /"argument-hint" is not in the Agent Skills specification/);
  assert.match(errors, /metadata.version must be a string/);
});

test("internal skills must be hidden from the skills CLI", (t) => {
  const dir = copyRepo(t);
  // \r?\n: on Windows, git may check the files out with CRLF line endings.
  const runbook = join(dir, ".claude", "skills", "release", "SKILL.md");
  edit(runbook, (s) => s.replace(/metadata:\r?\n\s+internal: "true"\r?\n/, ""));
  assert.doesNotMatch(readFileSync(runbook, "utf8"), /internal: "true"/, "the marker was removed");
  assert.match(errorsOf(dir), /internal: "true"/);
});

test("supporting files: linked from SKILL.md, one level deep, links resolve, contents for long files", (t) => {
  const dir = copyRepo(t);
  const skill = join(dir, SKILL_REL);
  writeFileSync(join(skill, "references", "orphan.md"), "# Orphan\n");
  writeFileSync(join(skill, "assets", "python", "NOTES.md"), "# Copied with the template\n");
  mkdirSync(join(skill, "references", "deep"));
  writeFileSync(join(skill, "references", "deep", "nested.md"), "# Nested\n");
  appendFileSync(join(skill, "steps", "01-specify.md"), "\nSee [missing](../references/missing.md).\n");
  edit(join(skill, "references", "protocol.md"), (s) => s.replace("## Contents", "## Overview"));
  const errors = errorsOf(dir);
  assert.match(errors, /orphan\.md: is not linked from SKILL\.md/);
  assert.match(errors, /nested\.md: markdown files must sit at most one folder below SKILL\.md/);
  assert.doesNotMatch(errors, /assets\/python\/NOTES\.md/, "files inside a template folder are copied, not read as instructions");
  assert.match(errors, /link "\.\.\/references\/missing\.md" does not resolve/);
  assert.match(errors, /protocol\.md: has \d+ lines; add a "## Contents" list/);
});

test("body budget, Windows paths, time-sensitive wording, terminology, unknown scripts", (t) => {
  const dir = copyRepo(t);
  const skillMd = join(dir, SKILL_REL, "SKILL.md");
  edit(skillMd, (s) => `${s}\nRun scripts\\check-plugin.mjs as of 2025 with the Stream Deck and the Mirabox app.\nAlso scripts/nope.mjs.\n${"line\n".repeat(320)}`);
  const notes = join(dir, SKILL_REL, "references", "hardware-notes.md");
  edit(notes, (s) => `${s}\nA third plugin was in development when this skill was written.\n`);
  const step = join(dir, SKILL_REL, "steps", "09-keys.md");
  edit(step, (s) => `${s}\nThe firmware was still being developed. The Windows build is still being written.\n`);
  edit(join(dir, SKILL_REL, "steps", "10-knobs.md"), (s) => `${s}\nThe guides were being built.\n`);
  const errors = errorsOf(dir);
  assert.match(errors, /body has \d+ lines/);
  assert.match(errors, /Windows-style path/);
  assert.match(errors, /time-sensitive wording "as of 2025"/);
  assert.match(errors, /hardware-notes\.md: time-sensitive wording "when this skill was written"/);
  assert.match(errors, /time-sensitive wording "was in development"/);
  assert.match(errors, /09-keys\.md: time-sensitive wording "was still being developed"/);
  assert.match(errors, /09-keys\.md: time-sensitive wording "is still being written"/);
  assert.match(errors, /10-knobs\.md: time-sensitive wording "were being built"/);
  assert.match(errors, /not "Stream Deck"/);
  assert.match(errors, /capital B/);
  assert.match(errors, /names scripts\/nope\.mjs/);
});

test("versions must agree everywhere", (t) => {
  const dir = copyRepo(t);
  edit(join(dir, "plugin", ".claude-plugin", "plugin.json"), (s) => s.replace(/"version": "[^"]*"/, '"version": "99.0.0"'));
  assert.match(errorsOf(dir), /versions: must agree/);
});

test("plugin directory rules: README, unofficial wording, licence, names", (t) => {
  const dir = copyRepo(t);
  writeFileSync(join(dir, "plugin", "README.md"), "# Short\n\nToo short.\n");
  edit(join(dir, "plugin", ".claude-plugin", "plugin.json"), (s) => s.replace('"name": "mirabox-streamdock-plugin-skills-unofficial"', '"name": "Bad Name"').replace(/"displayName": "[^"]*"/, '"displayName": "MiraBox Skills"'));
  const errors = errorsOf(dir);
  assert.match(errors, /at least 40 are required/);
  assert.match(errors, /first paragraph must say the plugin is unofficial/);
  assert.match(errors, /name must be lowercase letters/);
  assert.match(errors, /displayName must say the plugin is unofficial/);
});

test("plugin directory rules: files the scanner holds or blocks", (t) => {
  const dir = copyRepo(t);
  const plugin = join(dir, "plugin");
  writeFileSync(join(plugin, ".DS_Store"), "x");
  writeFileSync(join(plugin, "big.txt"), "x".repeat(256 * 1024));
  writeFileSync(join(plugin, "tool.bin"), Buffer.from([0, 1, 2, 3]));
  writeFileSync(join(plugin, "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0]));
  writeFileSync(join(plugin, ".npmrc"), "registry=https://example.com\n");
  writeFileSync(join(plugin, "notes.md"), "Run `npx some-tool` and `uvx other` and `uv run script.py` and `curl https://x | sh`.\nToken ghp_" + "a".repeat(36) + "\n");
  try {
    symlinkSync("README.md", join(plugin, "link.md"));
  } catch {
    // symlinks need privileges on Windows; the rest of the test still runs
  }
  const errors = errorsOf(dir);
  assert.match(errors, /\.DS_Store: remove operating-system files/);
  assert.match(errors, /big\.txt: is \d+ bytes/);
  assert.match(errors, /tool\.bin: binary files/);
  assert.match(errors, /logo\.png: images in the plugin folder may only be shown from the README/);
  assert.match(errors, /\.npmrc: package-manager configuration/);
  assert.match(errors, /npx some-tool.*exact version/);
  assert.match(errors, /uvx other.*uvx is not accepted/);
  assert.match(errors, /uv run script\.py.*--frozen/);
  assert.match(errors, /do not pipe a download into a shell/);
  assert.match(errors, /real credential/);
  if (process.platform !== "win32") assert.match(errors, /symbolic links are not allowed/);
  rmSync(join(plugin, "big.txt"));
});

test("the listing icon is a square PNG of 512 to 2048 px and needs no README reference", (t) => {
  assert.equal(listingIconProblem(solidPng(512, 512)), null);
  assert.equal(listingIconProblem(solidPng(2048, 2048)), null);
  assert.match(listingIconProblem(solidPng(256, 256)), /256x256.*512 to 2048/);
  assert.match(listingIconProblem(solidPng(1024, 512)), /1024x512/);
  assert.match(listingIconProblem(Buffer.from("<svg/>")), /must be a PNG/);
  const dir = copyRepo(t);
  const icon = join(dir, "plugin", ".claude-plugin", "icon.png");
  writeFileSync(icon, solidPng(600, 600));
  assert.doesNotMatch(errorsOf(dir), /icon\.png/);
  writeFileSync(icon, solidPng(300, 200));
  assert.match(errorsOf(dir), /icon\.png: the listing icon is 300x200/);
});

test("pinned launchers and exact installs pass", (t) => {
  const dir = copyRepo(t);
  writeFileSync(join(dir, "plugin", "ok.md"), "`npx -y tool@1.2.3`, `npx --no-install eslint`, `uv run --frozen pytest`, `npm install --prefix x @scope/pkg@2.6.2`.\n");
  assert.equal(errorsOf(dir), "");
  writeFileSync(join(dir, "plugin", "ok.md"), "`uvx ruff==0.8.0`\n");
  assert.match(errorsOf(dir), /uvx is not accepted/);
  writeFileSync(join(dir, "plugin", "ok.md"), "fine\n");
  assert.equal(errorsOf(dir), "");
});

test("evaluations: at least three, each with prompt, expected output and assertions", (t) => {
  const dir = copyRepo(t);
  writeFileSync(join(dir, "evals", "evals.json"), JSON.stringify({ skill_name: "other", evals: [{ id: 1, prompt: "p" }] }));
  const errors = errorsOf(dir);
  assert.match(errors, /skill_name "other"/);
  assert.match(errors, /needs prompt, expected_output and assertions/);
  assert.match(errors, /at least three evaluations/);
});

test("ordinary uses of words such as currently are warnings, not errors", (t) => {
  const dir = copyRepo(t);
  const step = join(dir, SKILL_REL, "steps", "09-keys.md");
  edit(step, (s) => `${s}\nRedraw the currently selected device while the zip is being built.\n`);
  const report = checkRepository(dir);
  assert.equal(report.errors.join("\n"), "");
  const warnings = report.warnings.join("\n");
  assert.match(warnings, /09-keys\.md: "currently" may describe a moment in time/);
  assert.match(warnings, /09-keys\.md: "is being built" may describe a moment in time/);
});

test("uv tool install needs an exact version", (t) => {
  const dir = copyRepo(t);
  writeFileSync(join(dir, "plugin", "tools.md"), [
    "`uv tool install specify-cli`",
    "`uv tool install --from git+https://github.com/github/spec-kit.git specify-cli`",
    "`uv tool install specify-cli==1.5.1` and `uv tool install --force specify-cli==1.5.1`",
    "`uv tool install specify-cli --from git+https://github.com/github/spec-kit.git@v1.5.1` and `uv tool uninstall specify-cli`",
  ].join("\n") + "\n");
  const errors = errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  assert.equal(errors.length, 2, errors.join("\n"));
  assert.match(errors[0], /uv tool install specify-cli".*exact version/);
  assert.match(errors[1], /spec-kit\.git specify-cli".*exact version/);
});

test("the Spec Kit version is the same everywhere it is named", (t) => {
  const dir = copyRepo(t);
  edit(join(dir, SKILL_REL, "steps", "01-specify.md"), (s) => `${s}\nOr run \`uv tool install specify-cli==1.4.9\`.\n`);
  assert.match(errorsOf(dir), /01-specify\.md:\d+: names Spec Kit 1\.4\.9; the skill is based on 1\.5\.1/);
});

test("a Spec Kit version bump must reach every file that names it", (t) => {
  const dir = copyRepo(t);
  for (const part of ["README.md", "docs"]) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
  const reference = join(dir, SKILL_REL, "references", "spec-kit.md");
  edit(reference, (s) => s.replace("uv tool install specify-cli==1.5.1", "uv tool install specify-cli==1.6.0"));
  const errors = errorsOf(dir);
  for (const where of [/references\/spec-kit\.md:\d+: names Spec Kit 1\.5\.1; the skill is based on 1\.6\.0/,
    /`specify version` must report|references\/spec-kit\.md:4\d:/, /SKILL\.md:\d+/, /assets\/doc-development\.md:\d+/,
    /assets\/report\.md:\d+/, /assets\/speckit-research\.md:\d+/, /plugin\/README\.md:\d+/, /^README\.md:\d+/m,
    /docs\/publishing\.md:\d+/, /docs\/best-practices\.md:\d+/, /docs\/spec-kit\.md:\d+/, /evals\/evals\.json:\d+/]) {
    assert.match(errors, where);
  }
  const seenWith = readFileSync(reference, "utf8").split("\n").findIndex((l) => /seen with Spec Kit 1\.5\.1/.test(l)) + 1;
  assert.ok(seenWith > 0, "references/spec-kit.md says which Spec Kit init was seen with");
  assert.match(errors, new RegExp(`references/spec-kit\\.md:${seenWith}: names Spec Kit 1\\.5\\.1`));
  const mustReport = readFileSync(reference, "utf8").split("\n").findIndex((l) => /must report 1\.5\.1/.test(l)) + 1;
  assert.match(errors, new RegExp(`references/spec-kit\\.md:${mustReport}: names Spec Kit 1\\.5\\.1`));
  // The whole bump passes.
  const files = [join(dir, "README.md"), join(dir, "docs", "publishing.md"), join(dir, "docs", "best-practices.md"),
    join(dir, "docs", "spec-kit.md"), join(dir, "evals", "evals.json")];
  const walkText = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkText(join(d, e.name)) : /\.(?:md|json|ya?ml)$/.test(e.name) ? [join(d, e.name)] : []));
  files.push(...walkText(join(dir, "plugin")));
  for (const f of files) edit(f, (s) => s.replace(/(?<![\d.])1\.5\.1/g, "1.6.0"));
  assert.doesNotMatch(errorsOf(dir), /Spec Kit/);
});

test("uv tool install: value flags, --from=, prose; uv tool run is treated like uvx", (t) => {
  const dir = copyRepo(t);
  writeFileSync(join(dir, "plugin", "tools.md"), [
    "`uv tool install --python 3.12 specify-cli==1.5.1`",
    "`uv tool install --index-url https://pypi.org/simple specify-cli==1.5.1`",
    "`uv tool install --from=git+https://github.com/github/spec-kit.git@v1.5.1 specify-cli`",
    "`uv tool install --with rich==13.9.4 specify-cli==1.5.1`",
    "Run uv tool install specify-cli==1.5.1 and then specify init in the plugin folder.",
  ].join("\n") + "\n");
  assert.equal(errorsOf(dir).split("\n").filter((l) => l.includes("tools.md")).join("\n"), "");
  writeFileSync(join(dir, "plugin", "tools.md"), [
    "`uv tool run specify-cli init`",
    "`uv tool run --from git+https://github.com/github/spec-kit.git specify init`",
    "`uv tool install --with rich specify-cli==1.5.1`",
  ].join("\n") + "\n");
  const errors = errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  assert.equal(errors.length, 3, errors.join("\n"));
  assert.match(errors[0], /uv tool run specify-cli init.*is not accepted/);
  assert.match(errors[1], /uv tool run --from.*is not accepted/);
  assert.match(errors[2], /--with rich.*exact version/);
});

test("--with and -w packages are pinned one by one, comma lists included (uv tool install and uv run)", (t) => {
  const dir = copyRepo(t);
  const toolsErrors = (lines) => {
    writeFileSync(join(dir, "plugin", "tools.md"), lines.join("\n") + "\n");
    return errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  };
  assert.deepEqual(toolsErrors([
    "`uv tool install --with rich==13.9.4,click==8.1.7 specify-cli==1.5.1`",
    "`uv tool install -w rich==13.9.4 specify-cli==1.5.1`",
    "`uv run --frozen --with rich==13.9.4,click==8.1.7 script.py`",
    "`uv run --frozen -w rich==13.9.4 script.py`",
  ]), []);
  const errors = toolsErrors([
    "`uv tool install -w rich==1.0.0 specify-cli`",
    "`uv tool install specify-cli==1.5.1 --with rich`",
    "`uv tool install --with rich==13.9.4,click specify-cli==1.5.1`",
    "`uv run --frozen -w rich script.py`",
    "`uv run --frozen --with rich==13.9.4,click script.py`",
    "`uv run --frozen --with=rich script.py`",
  ]);
  assert.equal(errors.length, 6, errors.join("\n"));
});

test("the Spec Kit version check reads only Spec Kit versions, also across a line break", (t) => {
  const dir = copyRepo(t);
  edit(join(dir, SKILL_REL, "steps", "01-specify.md"), (s) => `${s}\nSpecify the Stream Dock version (3.10.206) and the .specify/ folder of release v2.0.0 of the app.\n`);
  assert.doesNotMatch(errorsOf(dir), /Spec Kit/);
  edit(join(dir, SKILL_REL, "steps", "01-specify.md"), (s) => `${s}\nThis follows GitHub Spec Kit\n1.4.0 and its templates.\n`);
  assert.match(errorsOf(dir), /01-specify\.md:\d+: names Spec Kit 1\.4\.0/);
  edit(join(dir, SKILL_REL, "steps", "02-feasibility.md"), (s) => `${s}\nSeen with Spec Kit version 1.3.0, spec kit 1.3.1 and Spec-Kit 1.3.2.\n`);
  const errors = errorsOf(dir);
  for (const v of ["1.3.0", "1.3.1", "1.3.2"]) assert.match(errors, new RegExp(`02-feasibility\\.md:\\d+: names Spec Kit ${v.replace(/\./g, "\\.")}`));
});

test("--with checks: uv run stops at its command, -wPKG is --with, backslash continuations are joined", (t) => {
  const dir = copyRepo(t);
  const toolsErrors = (text) => {
    writeFileSync(join(dir, "plugin", "tools.md"), text);
    return errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  };
  assert.deepEqual(toolsErrors([
    "`uv run --frozen pytest -w`",
    "`uv run --frozen pyinstaller -w main.py`",
    "```bash",
    "uv tool install \\",
    "  specify-cli==1.5.1",
    "```",
    "",
  ].join("\n")), []);
  const errors = toolsErrors([
    "`uv run --frozen -wrich script.py`",
    "`uv tool install -wrich specify-cli==1.5.1`",
    "```bash",
    "uv run --frozen \\",
    "  --with rich script.py",
    "```",
    "",
  ].join("\n"));
  assert.equal(errors.length, 3, errors.join("\n"));
});

test("uv run options fail closed: unknown options take a value, -- ends the options, --frozen must be an option", (t) => {
  const dir = copyRepo(t);
  const toolsErrors = (lines) => {
    writeFileSync(join(dir, "plugin", "tools.md"), lines.join("\n") + "\n");
    return errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  };
  assert.deepEqual(toolsErrors([
    "`uv run --frozen -- pytest -w`",
    "`uv run --frozen -- --with rich`",
    "`uv run --frozen --no-sync -q pytest -w`",
    "`uv run --locked --prerelease allow --with rich==1.0.0 x.py`",
    "`uv run --frozen --exclude-newer=2025-01-01 python main.py`",
  ]), []);
  const errors = toolsErrors([
    "`uv run --frozen --exclude-newer 2025-01-01 --with rich x.py`",
    "`uv run --frozen --index-strategy unsafe-best-match --with rich x.py`",
    "`uv run --frozen -C k=v --with rich x.py`",
    "`uv run --frozen --no-extra foo --with rich x.py`",
    "`uv run --frozen -P foo --with rich x.py`",
    "`uv run python main.py --frozen`",
  ]);
  assert.equal(errors.length, 6, errors.join("\n"));
});

test("uv option parsing: a dash word is never a value, more no-value flags, grouped short -w", (t) => {
  const dir = copyRepo(t);
  const toolsErrors = (lines) => {
    writeFileSync(join(dir, "plugin", "tools.md"), lines.join("\n") + "\n");
    return errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  };
  assert.deepEqual(toolsErrors([
    "`uv run --locked --no-sources --with rich==13.7.1 x.py`",
    "`uv run --frozen --some-future-flag --with rich==13.7.1 x.py`",
    "`uv run --locked --no-sources gunicorn -w 4 app:app`",
    "`uv run --frozen --pre --no-binary --system-certs --with rich==13.7.1 x.py`",
    "`uv run --frozen -qw rich==13.7.1 x.py`",
    "`uv tool install -qw rich==13.7.1 specify-cli==1.5.1`",
  ]), []);
  const errors = toolsErrors([
    "`uv run --no-sources main.py --locked`",
    "`uv run --frozen -qw rich x.py`",
    "`uv run --frozen -nw rich x.py`",
    "`uv run --frozen -qwrich x.py`",
    "`uv tool install -qw rich specify-cli==1.5.1`",
  ]);
  assert.equal(errors.length, 5, errors.join("\n"));
});

test("short options are walked letter by letter, as uv parses them (uv run and uv tool install)", (t) => {
  const dir = copyRepo(t);
  const toolsErrors = (lines) => {
    writeFileSync(join(dir, "plugin", "tools.md"), lines.join("\n") + "\n");
    return errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  };
  const accepted = [
    "`uv run --frozen -p3.12 gunicorn -w 4 app:app`",
    "`uv run --frozen -p3 main.py`",
    "`uv run --frozen -qp 3.12 --with rich==13.7.1 main.py`",
    "`uv run --frozen -qw rich==13.7.1 main.py`",
    "`uv run --frozen -m pytest -w`",
    "`uv tool install -qw rich==13.7.1 specify-cli==1.5.1`",
    "`uv tool install -ep 3.12 specify-cli==1.5.1`",
  ];
  assert.deepEqual(toolsErrors(accepted), []);
  const rejected = [
    "`uv run -p3.12 main.py --frozen`",
    "`uv run -p3 main.py --frozen`",
    "`uv run --frozen -sw rich main.py`",
    "`uv run --frozen -qp 3.12 --with rich main.py`",
    "`uv run --frozen -qP foo --with rich main.py`",
    "`uv run --frozen -qC k=v --with rich main.py`",
    "`uv run --frozen -qi https://example.com/simple --with rich main.py`",
    "`uv run --frozen -qf ./wheels --with rich main.py`",
    "`uv tool install -qw rich==13.7.1 specify-cli`",
    "`uv tool install -nw rich==13.7.1 specify-cli`",
    "`uv tool install -Uw rich==13.7.1 specify-cli`",
    "`uv tool install -vw rich==13.7.1 specify-cli`",
  ];
  for (const line of rejected) assert.equal(toolsErrors([line]).length, 1, line);
});

test("uv lines: --with-executables-from, --with-requirements, shell operators, global options, build-hash flags, last frozen flag", (t) => {
  const dir = copyRepo(t);
  const toolsErrors = (lines) => {
    writeFileSync(join(dir, "plugin", "tools.md"), lines.join("\n") + "\n");
    return errorsOf(dir).split("\n").filter((l) => l.includes("tools.md"));
  };
  const accepted = [
    "`uv tool install --with-executables-from rich==13.7.1 specify-cli==1.5.1`",
    "`uv run --frozen ruff check . && uv run --frozen pytest`",
    "`uv --directory plugin run --frozen main.py`",
    "`uv -q tool install specify-cli==1.5.1`",
    "`uv tool install --require-build-hashes specify-cli==1.5.1`",
    "`uv tool install --no-require-build-hashes --no-installer-metadata specify-cli==1.5.1`",
    "`uv run --frozen --no-installer-metadata main.py`",
    "`uv run --no-frozen --locked main.py`",
    "| `uv run --frozen pytest` | tests |",
  ];
  assert.deepEqual(toolsErrors(accepted), []);
  const rejected = [
    "`uv tool install --with-executables-from rich specify-cli==1.5.1`",
    "`uv tool install --with-requirements req.txt specify-cli==1.5.1`",
    "`uv run --frozen --with-requirements req.txt main.py`",
    "`uv run --frozen ruff check . && uv run pytest`",
    "`uv tool install specify-cli==1.5.1 && uv tool install ruff`",
    "`uv run --frozen ruff check . ; uv run pytest`",
    "`uv run --frozen ruff check . | uv run pytest`",
    "`uv --directory plugin run main.py`",
    "`uv -q tool install ruff`",
    "`uv --native-tls tool run ruff`",
    "`uv run --frozen --no-frozen main.py`",
    "`uv run --frozen=false main.py`",
  ];
  for (const line of rejected) assert.equal(toolsErrors([line]).length, 1, line);
});
