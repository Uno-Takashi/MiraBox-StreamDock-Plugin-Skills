import assert from "node:assert/strict";
import * as fs from "node:fs";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { bundledSkills, install, MARKER, packageInfo, resolveTarget } from "../lib/installer.mjs";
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
  const { cpSync, existsSync: exists, mkdirSync: mkdir, realpathSync, renameSync, rmSync, writeFileSync: write } = fs;
  return { cpSync, existsSync: exists, mkdirSync: mkdir, realpathSync, renameSync: (a, b) => rename(a, b, renameSync), rmSync, writeFileSync: write };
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
