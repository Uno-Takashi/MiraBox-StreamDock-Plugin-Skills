import assert from "node:assert/strict";
import * as fs from "node:fs";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { bundledSkills, describeLeftover, install, leftovers, MARKER, packageInfo, resolveTarget, uninstall } from "../lib/installer.mjs";
import { isolatedEnv, ROOT, runNode, tempDir } from "./helpers.mjs";

const CLI = join(ROOT, "bin", "cli.mjs");
const SKILL = "building-streamdock-integrations";

function cli(args, home, cwd = home, extra = {}) {
  return runNode(CLI, args, { cwd, env: isolatedEnv(home, extra) });
}

test("bundles exactly the distributable skill", () => {
  assert.deepEqual(bundledSkills().map((s) => s.name), [SKILL]);
});

test("targets: Claude Code user and project folders, CLAUDE_CONFIG_DIR, .agents, --dir", () => {
  const base = { home: "/h", cwd: "/p", env: {} };
  assert.equal(resolveTarget({ ...base }).skillsDir, join("/h", ".claude", "skills"));
  assert.equal(resolveTarget({ ...base, project: true }).skillsDir, join("/p", ".claude", "skills"));
  assert.equal(resolveTarget({ ...base, env: { CLAUDE_CONFIG_DIR: "/c" } }).skillsDir, join("/c", "skills"));
  assert.equal(resolveTarget({ ...base, agent: "agents" }).skillsDir, join("/h", ".agents", "skills"));
  assert.equal(resolveTarget({ ...base, agent: "agents", project: true }).skillsDir, join("/p", ".agents", "skills"));
  assert.equal(resolveTarget({ ...base, dir: "x/y" }).skillsDir, resolve("/p", "x", "y")); // resolve adds the drive on Windows
  assert.throws(() => resolveTarget({ ...base, agent: "nope" }), /unknown agent/);
});

test("install copies the whole skill with a marker, into the user folder by default", (t) => {
  const home = tempDir(t);
  const result = cli(["install"], home);
  assert.equal(result.status, 0, result.stderr);
  const installed = join(home, ".claude", "skills", SKILL);
  assert.ok(existsSync(join(installed, "SKILL.md")));
  assert.ok(existsSync(join(installed, "scripts", "check-plugin.mjs")));
  assert.ok(existsSync(join(installed, "assets", "python", "tests", "test_e2e.py")));
  const marker = JSON.parse(readFileSync(join(installed, MARKER), "utf8"));
  assert.deepEqual(marker, { package: packageInfo().name, version: packageInfo().version, skill: SKILL });
  assert.match(result.stdout, /installed: building-streamdock-integrations/);
  assert.deepEqual(readdirSync(join(home, ".claude", "skills")), [SKILL], "nothing else in the skills folder");
  assert.deepEqual(readdirSync(join(home, ".claude")), ["skills"], "no staging folder left behind");
});

test("install is idempotent, and updates a copy of another version", (t) => {
  const home = tempDir(t);
  assert.equal(cli(["install"], home).status, 0);
  const again = cli(["install"], home);
  assert.equal(again.status, 0);
  assert.match(again.stdout, /already installed, unchanged/);
  const markerPath = join(home, ".claude", "skills", SKILL, MARKER);
  writeFileSync(markerPath, JSON.stringify({ package: packageInfo().name, version: "0.0.1", skill: SKILL }));
  writeFileSync(join(home, ".claude", "skills", SKILL, "stale.txt"), "left over");
  const update = cli(["install"], home);
  assert.equal(update.status, 0);
  assert.match(update.stdout, /updated: .*0\.0\.1 -> /);
  assert.ok(!existsSync(join(home, ".claude", "skills", SKILL, "stale.txt")), "the old copy is replaced as a whole");
});

test("a folder of the same name that this package did not install is refused, unless --force", (t) => {
  const home = tempDir(t);
  const foreign = join(home, ".claude", "skills", SKILL);
  mkdirSync(foreign, { recursive: true });
  writeFileSync(join(foreign, "SKILL.md"), "---\nname: mine\ndescription: mine\n---\n");
  const refused = cli(["install"], home);
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /refused/);
  assert.equal(readFileSync(join(foreign, "SKILL.md"), "utf8").includes("name: mine"), true);
  assert.equal(cli(["uninstall"], home).status, 1, "uninstall refuses it too");
  const forced = cli(["install", "--force"], home);
  assert.equal(forced.status, 0);
  assert.match(forced.stdout, /replaced/);
  assert.ok(existsSync(join(foreign, MARKER)));
});

test("--dry-run changes nothing", (t) => {
  const home = tempDir(t);
  const result = cli(["install", "--dry-run"], home);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[dry run\] would be installed/);
  assert.ok(!existsSync(join(home, ".claude")));
  assert.equal(cli(["install"], home).status, 0);
  const removal = cli(["uninstall", "--dry-run"], home);
  assert.match(removal.stdout, /\[dry run\] would be removed/);
  assert.ok(existsSync(join(home, ".claude", "skills", SKILL)));
});

test("--project, --agent agents, --dir and CLAUDE_CONFIG_DIR choose the folder", (t) => {
  const home = tempDir(t);
  const project = tempDir(t);
  assert.equal(cli(["install", "--project"], home, project).status, 0);
  assert.ok(existsSync(join(project, ".claude", "skills", SKILL, "SKILL.md")));
  assert.equal(cli(["install", "--agent", "agents"], home).status, 0);
  assert.ok(existsSync(join(home, ".agents", "skills", SKILL, "SKILL.md")));
  assert.equal(cli(["install", "--dir", "custom/skills"], home, project).status, 0);
  assert.ok(existsSync(join(project, "custom", "skills", SKILL, "SKILL.md")));
  const config = join(home, "alt-config");
  assert.equal(cli(["install"], home, home, { CLAUDE_CONFIG_DIR: config }).status, 0);
  assert.ok(existsSync(join(config, "skills", SKILL, "SKILL.md")));
  assert.ok(!existsSync(join(home, ".claude")), "nothing went to ~/.claude");
});

test("list and uninstall, with JSON output", (t) => {
  const home = tempDir(t);
  let listed = JSON.parse(cli(["list", "--json"], home).stdout);
  assert.equal(listed.skills[0].state, "missing");
  cli(["install"], home);
  listed = JSON.parse(cli(["list", "--json"], home).stdout);
  assert.equal(listed.skills[0].state, "ours");
  assert.equal(listed.skills[0].installed, packageInfo().version);
  const removed = JSON.parse(cli(["uninstall", "--json"], home).stdout);
  assert.equal(removed.results[0].action, "removed");
  assert.ok(!existsSync(join(home, ".claude", "skills", SKILL)));
  assert.match(cli(["uninstall"], home).stdout, /not installed/);
});

test("help, version and usage errors", (t) => {
  const home = tempDir(t);
  assert.match(cli(["--help"], home).stdout, /Usage: npx mirabox-streamdock-plugin-skills/);
  assert.equal(cli(["--version"], home).stdout.trim(), packageInfo().version);
  assert.equal(cli([], home).status, 2);
  assert.equal(cli(["install", "--agent", "nope"], home).status, 2);
  assert.equal(cli(["install", "--project", "--dir", "x"], home).status, 2);
  assert.equal(cli(["frobnicate"], home).status, 2);
  assert.equal(cli(["install", "--skill", "missing-skill"], home).status, 2);
  assert.equal(cli(["install", "--bogus"], home).status, 2);
});

/** The file-system calls the installer uses, with renameSync replaced. */
function opsWithRename(rename) {
  const { cpSync, existsSync: exists, mkdirSync: mkdir, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync: write } = fs;
  return { cpSync, existsSync: exists, mkdirSync: mkdir, mkdtempSync, realpathSync, renameSync: (a, b) => rename(a, b, renameSync), rmSync, writeFileSync: write };
}

function failing(code, when) {
  return (a, b, real) => {
    if (when(a, b)) {
      const e = new Error(`${code}: simulated`);
      e.code = code;
      throw e;
    }
    return real(a, b);
  };
}

function ownFolder(dir) {
  const folder = join(dir, SKILL);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "MY-OWN-NOTES.md"), "user data\n");
  return folder;
}

test("a failed swap puts the previous folder back and changes nothing (EPERM, as with antivirus locks)", (t) => {
  const skills = join(tempDir(t), "skills");
  const folder = ownFolder(skills);
  // Only moving the new copy into place fails; putting the previous folder back works.
  const ops = opsWithRename(failing("EPERM", (a, b) => b === join(fs.realpathSync(skills), SKILL) && !a.endsWith(".previous")));
  const [result] = install({ target: { skillsDir: skills }, skills: [], force: true, ops });
  assert.equal(result.action, "failed");
  assert.match(result.reason, /nothing changed: EPERM/);
  assert.equal(readFileSync(join(folder, "MY-OWN-NOTES.md"), "utf8"), "user data\n", "the user's own folder is intact");
  assert.ok(!existsSync(join(folder, MARKER)));
  assert.deepEqual(readdirSync(skills), [SKILL], "no staging folder left behind");
  assert.deepEqual(readdirSync(join(skills, "..")), ["skills"], "nothing written next to the skills folder");
});

test("a failure before the swap leaves the previous folder where it was", (t) => {
  const skills = join(tempDir(t), "skills");
  const folder = ownFolder(skills);
  const ops = opsWithRename(failing("EBUSY", (a) => a === join(fs.realpathSync(skills), SKILL)));
  const [result] = install({ target: { skillsDir: skills }, skills: [], force: true, ops });
  assert.equal(result.action, "failed");
  assert.ok(existsSync(join(folder, "MY-OWN-NOTES.md")));
  assert.deepEqual(readdirSync(skills), [SKILL]);
});

test("across file systems (EXDEV) the new copy is copied instead of renamed", (t) => {
  const skills = join(tempDir(t), "skills");
  const ops = opsWithRename(failing("EXDEV", (a, b) => b === join(fs.realpathSync(skills), SKILL)));
  mkdirSync(skills, { recursive: true });
  const [result] = install({ target: { skillsDir: skills }, skills: [], ops });
  assert.equal(result.action, "installed");
  assert.ok(existsSync(join(skills, SKILL, "SKILL.md")));
  assert.ok(existsSync(join(skills, SKILL, MARKER)));
  assert.deepEqual(readdirSync(skills), [SKILL]);
});

test("a symlinked skills folder is staged where its files really are", { skip: process.platform === "win32" && "symlinks need privileges on Windows" }, (t) => {
  const base = tempDir(t);
  const real = join(base, "elsewhere", "skills");
  mkdirSync(real, { recursive: true });
  mkdirSync(join(base, "home", ".claude"), { recursive: true });
  const link = join(base, "home", ".claude", "skills");
  symlinkSync(real, link, "dir");
  const [result] = install({ target: { skillsDir: link }, skills: [] });
  assert.equal(result.action, "installed");
  assert.ok(existsSync(join(real, SKILL, "SKILL.md")));
  assert.deepEqual(readdirSync(join(base, "home", ".claude")), ["skills"], "nothing staged next to the link");
  assert.deepEqual(readdirSync(real), [SKILL]);
});

test("--dir whose parent is read-only still installs", { skip: (process.platform === "win32" || process.getuid?.() === 0) && "needs POSIX permissions and a non-root user" }, (t) => {
  const parent = join(tempDir(t), "locked");
  const skills = join(parent, "skills");
  mkdirSync(skills, { recursive: true });
  chmodSync(parent, 0o555);
  try {
    const [result] = install({ target: { skillsDir: skills }, skills: [] });
    assert.equal(result.action, "installed", result.reason);
    assert.ok(existsSync(join(skills, SKILL, "SKILL.md")));
  } finally {
    chmodSync(parent, 0o755); // before the temporary folder is removed
  }
});

test("the command line exits 1 when an install failed", (t) => {
  const home = tempDir(t);
  const skills = join(home, ".claude", "skills");
  const folder = ownFolder(skills);
  chmodSync(folder, 0o755);
  // A read-only skills folder: the staging folder cannot be created, so nothing changes.
  if (process.platform === "win32" || process.getuid?.() === 0) return;
  chmodSync(skills, 0o555);
  try {
    const result = cli(["install", "--force"], home);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stdout, /failed: building-streamdock-integrations/);
    assert.ok(existsSync(join(folder, "MY-OWN-NOTES.md")));
  } finally {
    chmodSync(skills, 0o755);
  }
});

test("if the previous folder cannot be put back, it is kept and its place is reported", (t) => {
  const skills = join(tempDir(t), "skills");
  ownFolder(skills);
  const final = () => join(fs.realpathSync(skills), SKILL);
  const ops = opsWithRename(failing("EPERM", (a, b) => b === final()));
  const [result] = install({ target: { skillsDir: skills }, skills: [], force: true, ops });
  assert.equal(result.action, "failed");
  const kept = /kept at (.+\.previous)$/.exec(result.reason)?.[1];
  assert.ok(kept, result.reason);
  assert.equal(readFileSync(join(kept, "MY-OWN-NOTES.md"), "utf8"), "user data\n", "the user's folder still exists");
});

/** A source folder with two skills, a and b, for tests that need more than the one bundled skill. */
function twoSkills(t) {
  const source = join(tempDir(t, "msps-src-"), "skills");
  for (const name of ["skill-a", "skill-b"]) {
    mkdirSync(join(source, name), { recursive: true });
    writeFileSync(join(source, name, "SKILL.md"), `---\nname: ${name}\ndescription: test\n---\n`);
  }
  return source;
}

test("a folder kept after a failed restore survives the next skill and a later run with the same process", (t) => {
  const source = twoSkills(t);
  const skills = join(tempDir(t), "skills");
  for (const name of ["skill-a", "skill-b"]) {
    mkdirSync(join(skills, name), { recursive: true });
    writeFileSync(join(skills, name, "MINE.md"), `${name} user data\n`);
  }
  // Moving skill-a's new copy into place fails, and so does putting skill-a's old folder back.
  const finalA = () => join(fs.realpathSync(skills), "skill-a");
  const ops = opsWithRename(failing("EPERM", (a, b) => b === finalA()));
  const results = install({ target: { skillsDir: skills }, skills: [], force: true, ops, source });
  const a = results.find((r) => r.skill === "skill-a");
  const b = results.find((r) => r.skill === "skill-b");
  assert.equal(a.action, "failed");
  const kept = /kept at (.+\.previous)$/.exec(a.reason)?.[1];
  assert.ok(kept && existsSync(join(kept, "MINE.md")), "skill-a's folder is kept after skill-a");
  assert.equal(b.action, "replaced", b.reason);
  assert.ok(existsSync(join(kept, "MINE.md")), "processing skill-b did not delete it");
  // A later run in the same process (the same PID) must not delete it either, and reports it.
  const again = install({ target: { skillsDir: skills }, skills: ["skill-b"], force: true, source });
  assert.ok(existsSync(join(kept, "MINE.md")), "a later run with the same PID did not delete it");
  assert.ok(again.some((r) => r.action === "warning" && r.warning.includes(kept)), "and it is reported");
  assert.deepEqual(leftovers(fs.realpathSync(skills)).flatMap((l) => l.previous), [kept]);
});

test("each attempt stages in its own folder, removed afterwards", (t) => {
  const source = twoSkills(t);
  const skills = join(tempDir(t), "skills");
  const made = [];
  const ops = { ...opsWithRename((a, b, real) => real(a, b)), mkdtempSync: (prefix) => { const d = fs.mkdtempSync(prefix); made.push(d); return d; } };
  const results = install({ target: { skillsDir: skills }, skills: [], ops, source });
  assert.deepEqual(results.map((r) => r.action), ["installed", "installed"]);
  assert.equal(new Set(made).size, 2, "one staging folder per skill");
  assert.deepEqual(readdirSync(skills).sort(), ["skill-a", "skill-b"], "no staging folder left");
});

test("a staging folder that cannot be removed after a successful swap is not reported as a failed restore", (t) => {
  const skills = join(tempDir(t), "skills");
  ownFolder(skills);
  const base = opsWithRename((a, b, real) => real(a, b));
  const ops = { ...base, rmSync: (path, options) => { if (/-staging-/.test(path) && !path.endsWith(".previous")) { const e = new Error("EBUSY: simulated"); e.code = "EBUSY"; throw e; } return fs.rmSync(path, options); } };
  const results = install({ target: { skillsDir: skills }, skills: [], force: true, ops });
  assert.equal(results[0].action, "replaced");
  assert.match(results[0].warning, /could not remove the temporary folder/);
  assert.ok(!results.some((r) => r.action === "warning"), "this run's own folder is not reported again as an earlier one");
  const [left] = leftovers(fs.realpathSync(skills));
  assert.equal(left.kind, "replaced", "it holds the replaced copy, not a folder that could not be put back");
  const later = install({ target: { skillsDir: skills }, skills: [] });
  const warning = later.find((r) => r.action === "warning");
  assert.match(warning.warning, /finished but could not remove its staging folder/);
  assert.doesNotMatch(warning.warning, /could not put a folder back/);
});

test("a folder kept after a failed restore is marked, so later runs say so", (t) => {
  const skills = join(tempDir(t), "skills");
  ownFolder(skills);
  const ops = opsWithRename(failing("EPERM", (a, b) => b === join(fs.realpathSync(skills), SKILL)));
  install({ target: { skillsDir: skills }, skills: [], force: true, ops });
  const [left] = leftovers(fs.realpathSync(skills));
  assert.equal(left.kind, "kept");
  assert.ok(existsSync(join(left.path, "KEPT-PREVIOUS-FOLDER.json")));
});

test("list --json and uninstall report leftovers too", (t) => {
  const home = tempDir(t);
  const skills = join(home, ".claude", "skills");
  mkdirSync(join(skills, ".mirabox-streamdock-plugin-skills-staging-abc", "x.previous"), { recursive: true });
  mkdirSync(join(skills, "x")); // the swap finished: only removing the staging folder failed
  const listed = JSON.parse(cli(["list", "--json"], home).stdout);
  assert.equal(listed.leftovers.length, 1);
  assert.equal(listed.leftovers[0].kind, "replaced");
  assert.match(listed.leftovers[0].warning, /replaced copy/);
  const removed = uninstall({ target: { skillsDir: skills }, skills: [] });
  assert.ok(removed.some((r) => r.action === "warning" && /replaced copy/.test(r.warning)));
  assert.match(cli(["uninstall"], home).stdout, /warning: .*replaced copy/);
});

test("an unreadable staging folder is reported, and does not hide the others or fail list", { skip: (process.platform === "win32" || process.getuid?.() === 0) && "needs POSIX permissions and a non-root user" }, (t) => {
  const home = tempDir(t);
  const skills = join(home, ".claude", "skills");
  const locked = join(skills, ".mirabox-streamdock-plugin-skills-staging-locked");
  mkdirSync(locked, { recursive: true });
  mkdirSync(join(skills, ".mirabox-streamdock-plugin-skills-staging-open"), { recursive: true });
  chmodSync(locked, 0o000);
  try {
    const result = cli(["list"], home);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /cannot read the staging folder .*staging-locked/);
    assert.match(result.stdout, /unfinished staging folder .*staging-open/);
    const installed = install({ target: { skillsDir: skills }, skills: [] });
    assert.equal(installed[0].action, "installed");
    const warnings = installed.filter((r) => r.action === "warning").map((r) => r.warning).join("\n");
    assert.match(warnings, /cannot read/);
    assert.match(warnings, /unfinished/);
  } finally {
    chmodSync(locked, 0o755);
  }
});

test("a failed look for leftovers after the install keeps the results and still names the leftovers", (t) => {
  const skills = join(tempDir(t), "skills");
  mkdirSync(join(skills, ".mirabox-streamdock-plugin-skills-staging-old", "x.previous"), { recursive: true });
  let calls = 0;
  const counting = { ...opsWithRename((a, b, real) => real(a, b)), realpathSync: (p) => (calls++, fs.realpathSync(p)) };
  install({ target: { skillsDir: skills }, skills: [], ops: counting });
  const last = calls;
  fs.rmSync(join(skills, SKILL), { recursive: true, force: true });
  calls = 0;
  const failing = { ...counting, realpathSync: (p) => { if (++calls === last) { const e = new Error("EACCES: simulated"); e.code = "EACCES"; throw e; } return fs.realpathSync(p); } };
  const results = install({ target: { skillsDir: skills }, skills: [], ops: failing });
  assert.equal(results[0].action, "installed");
  assert.ok(results.some((r) => r.action === "warning" && r.warning.includes("staging-old")));
});

test("a staging folder that holds the only copy of the previous folder is never called a replaced copy", (t) => {
  const skills = join(tempDir(t), "skills");
  // An install killed between moving skills/x aside and moving the new copy in (or whose restore and marker
  // write both failed): the new copy x and x.previous are in the staging folder, skills/x is gone.
  const work = join(skills, ".mirabox-streamdock-plugin-skills-staging-kill");
  mkdirSync(join(work, "x"), { recursive: true });
  mkdirSync(join(work, "x.previous"));
  writeFileSync(join(work, "x.previous", "MINE.md"), "user\n");
  const [left] = leftovers(skills);
  assert.equal(left.kind, "interrupted");
  assert.match(describeLeftover(left), /move it back to .*skills.x/);
  assert.doesNotMatch(describeLeftover(left), /replaced copy|when you no longer need it/);
  // A new copy that reached skills/x but is still in the staging folder too (a crash while copying across
  // devices) is not "replaced" either.
  mkdirSync(join(skills, "x"));
  assert.equal(leftovers(skills)[0].kind, "interrupted");
  // Only when the new copy left the staging folder and skills/x exists did the swap finish.
  fs.rmSync(join(work, "x"), { recursive: true });
  assert.equal(leftovers(skills)[0].kind, "replaced");
});

test("a failed restore whose marker could not be written is still reported as a folder to move back", (t) => {
  const skills = join(tempDir(t), "skills");
  ownFolder(skills);
  const real = fs.realpathSync(skills);
  const ops = {
    ...opsWithRename(failing("EPERM", (a, b) => b === join(real, SKILL))),
    writeFileSync: (p, d) => { if (p.endsWith("KEPT-PREVIOUS-FOLDER.json")) { const e = new Error("ENOSPC: simulated"); e.code = "ENOSPC"; throw e; } return fs.writeFileSync(p, d); },
  };
  install({ target: { skillsDir: skills }, skills: [], force: true, ops });
  const [left] = leftovers(real);
  assert.notEqual(left.kind, "replaced");
  assert.match(describeLeftover(left), /move it back/);
});

test("a kept folder whose previous folder was moved back is reported as safe to delete, without an empty path", (t) => {
  const skills = join(tempDir(t), "skills");
  ownFolder(skills);
  const real = fs.realpathSync(skills);
  install({ target: { skillsDir: skills }, skills: [], force: true, ops: opsWithRename(failing("EPERM", (a, b) => b === join(real, SKILL))) });
  const [kept] = leftovers(real);
  assert.equal(kept.kind, "kept");
  fs.renameSync(kept.previous[0], join(real, SKILL)); // the user follows "move it back"
  const [left] = leftovers(real);
  assert.equal(left.kind, "emptied");
  assert.deepEqual(left.previous, []);
  const message = describeLeftover(left);
  assert.match(message, /no longer holds a previous folder/);
  assert.match(message, /delete it/);
  assert.doesNotMatch(message, /kept at\s*:|move it back/);
});

test("list still prints the rows when the skills folder cannot be listed", { skip: (process.platform === "win32" || process.getuid?.() === 0) && "needs POSIX permissions and a non-root user" }, (t) => {
  const home = tempDir(t);
  const skills = join(home, ".claude", "skills");
  mkdirSync(skills, { recursive: true });
  chmodSync(skills, 0o111); // can be entered, not listed
  try {
    const json = cli(["list", "--json"], home);
    assert.equal(json.status, 0, json.stderr);
    const listed = JSON.parse(json.stdout);
    assert.equal(listed.skills[0].skill, SKILL);
    assert.deepEqual(listed.leftovers, []);
    assert.match(listed.warning, /could not check .* for folders left by earlier installs/);
    const text = cli(["list"], home);
    assert.equal(text.status, 0, text.stderr);
    assert.match(text.stdout, new RegExp(`${SKILL} {2}bundled`));
    assert.match(text.stdout, /warning: could not check/);
  } finally {
    chmodSync(skills, 0o755);
  }
});
