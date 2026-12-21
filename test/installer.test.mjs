import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { bundledSkills, MARKER, packageInfo, resolveTarget } from "../lib/installer.mjs";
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
  assert.equal(resolveTarget({ ...base, dir: "x/y" }).skillsDir, join("/p", "x", "y"));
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
