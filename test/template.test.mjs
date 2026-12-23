// Runs the Python plugin template's own tests, ruff and a fake Stream Dock smoke run against it, through uv.
// Skipped when uv is not installed. uv runs without a project (--no-project) so no .venv appears in the plugin
// folder; the versions are pinned for repeatable CI runs.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { hasCommand, runNode, SCRIPTS, SKILL, tempDir } from "./helpers.mjs";

const TEMPLATE = join(SKILL, "assets", "python");
const PYTHON = ["--python", "3.12"];
const WITH = ["--with", "websocket-client==1.9.2", "--with", "pillow==13.0.0", "--with", "websockets==17.4", "--with", "pytest==9.2.0"];
// The newest ruff when last checked: what a plugin project's `uv lock` (step 6) resolves the template's `ruff>=` to.
const RUFF = "ruff==0.17.8";
const hasUv = hasCommand("uv");
const skip = !hasUv && "uv is not installed";

function uv(args, options = {}) {
  return spawnSync("uv", ["run", "--no-project", ...PYTHON, ...WITH, ...args], { encoding: "utf8", timeout: 300_000, ...options });
}

function ruff(args, options = {}) {
  return spawnSync("uv", ["tool", "run", "--from", RUFF, "ruff", ...args], { encoding: "utf8", timeout: 300_000, ...options });
}

// Without network uv cannot fetch ruff: skip then, except in CI, where the check must run.
const ruffProbe = hasUv ? ruff(["--version"]) : null;
const skipRuff = skip || (ruffProbe.status !== 0 && !process.env.CI && `${RUFF} is not available through uv: ${ruffProbe.stderr.trim()}`);

test("the template's pytest suite passes", { skip }, (t) => {
  const cache = tempDir(t, "msps-pycache-");
  const result = uv(["pytest", "-q", "-p", "no:cacheprovider", TEMPLATE], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PYTHONPYCACHEPREFIX: cache } });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /passed/);
});

test("the template plugin passes check-plugin and the fake Stream Dock", { skip }, (t) => {
  const folder = join(tempDir(t, "msps-tpl-"), "com.example.light.sdPlugin");
  mkdirSync(join(folder, "propertyInspector"), { recursive: true });
  copyFileSync(join(SKILL, "assets", "manifest.json"), join(folder, "manifest.json"));
  for (const file of ["index.html", "pi.js", "pi.css"]) copyFileSync(join(SKILL, "assets", "property-inspector", file), join(folder, "propertyInspector", file));
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PLUGIN_FAKE_SERVICE: "1" };
  const images = uv([join(TEMPLATE, "render.py"), join(folder, "static", "img")], { env });
  assert.equal(images.status, 0, images.stderr);
  const check = runNode(join(SCRIPTS, "check-plugin.mjs"), [folder]);
  assert.equal(check.status, 0, check.stdout);
  // The template logs next to its own file; run a copy so no logs/ folder appears inside the skill.
  const copy = join(tempDir(t, "msps-tplcode-"), "python");
  mkdirSync(copy);
  for (const file of ["main.py", "streamdock.py", "actions.py", "controls.py", "service.py", "render.py"]) copyFileSync(join(TEMPLATE, file), join(copy, file));
  const smoke = runNode(join(SCRIPTS, "fake-streamdock.mjs"), ["--plugin-dir", folder, "--timeout", "60", "--", "uv", "run", "--no-project", ...PYTHON, ...WITH, "python", join(copy, "main.py")], { env, cwd: copy });
  assert.equal(smoke.status, 0, smoke.stdout + smoke.stderr);
  assert.match(smoke.stdout, /image: toggle-keypad png 144x144/);
  assert.match(smoke.stdout, /image: level-knob png 176x112/);
});

test("the template passes ruff check and ruff format --check as a plugin project runs them", { skip: skipRuff }, (t) => {
  // On a copy laid out as step 6 leaves it (gitignore renamed), with the template's own [tool.ruff] settings.
  const copy = join(tempDir(t, "msps-ruff-"), "plugin-project");
  cpSync(TEMPLATE, copy, { recursive: true });
  renameSync(join(copy, "gitignore"), join(copy, ".gitignore"));
  const options = { cwd: copy };
  const check = ruff(["check", "--no-cache", "--output-format", "concise", "."], options);
  assert.equal(check.status, 0, `ruff check:\n${check.stdout}\n${check.stderr}`);
  const format = ruff(["format", "--no-cache", "--check", "."], options);
  assert.equal(format.status, 0, `ruff format --check:\n${format.stdout}\n${format.stderr}`);
});
