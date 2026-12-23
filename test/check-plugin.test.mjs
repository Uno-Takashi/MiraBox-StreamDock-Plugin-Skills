import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checkPlugin } from "../plugin/skills/building-streamdock-integrations/scripts/check-plugin.mjs";
import { solidPng } from "../plugin/skills/building-streamdock-integrations/scripts/lib/images.mjs";
import { runNode, SCRIPTS, SKILL, tempDir } from "./helpers.mjs";

const IMAGES = {
  "plugin.png": [144, 144],
  "category.png": [56, 56],
  "icon-toggle.png": [72, 72],
  "icon-level.png": [72, 72],
  "key.png": [144, 144],
  "knob.png": [176, 112],
};

/** A plugin folder built from the skill's templates, with placeholder images of the verified sizes. */
function templatePlugin(t, name = "com.example.light.sdPlugin") {
  const folder = join(tempDir(t, "msps-plugin-"), name);
  mkdirSync(join(folder, "static", "img"), { recursive: true });
  mkdirSync(join(folder, "propertyInspector"), { recursive: true });
  copyFileSync(join(SKILL, "assets", "manifest.json"), join(folder, "manifest.json"));
  for (const file of ["index.html", "pi.js", "pi.css"]) {
    copyFileSync(join(SKILL, "assets", "property-inspector", file), join(folder, "propertyInspector", file));
  }
  for (const [file, [w, h]] of Object.entries(IMAGES)) writeFileSync(join(folder, "static", "img", file), solidPng(w, h));
  return folder;
}

function editManifest(folder, change) {
  const path = join(folder, "manifest.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  change(manifest);
  writeFileSync(path, JSON.stringify(manifest, null, 2));
}

test("the template manifest passes, with only the expected warnings", (t) => {
  const result = checkPlugin(templatePlugin(t));
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((w) => /Software/.test(w)));
  assert.ok(result.warnings.some((w) => /executable "Light.exe" is not in the folder/.test(w)));
});

test("--require-binaries turns missing executables into errors; present ones pass", (t) => {
  const folder = templatePlugin(t);
  assert.ok(checkPlugin(folder, { requireBinaries: true }).errors.some((e) => /Light.exe/.test(e)));
  writeFileSync(join(folder, "Light.exe"), "binary");
  writeFileSync(join(folder, "Light"), "binary");
  assert.deepEqual(checkPlugin(folder, { requireBinaries: true }).errors, []);
});

test("folder naming, JSON and required fields", (t) => {
  assert.ok(checkPlugin(templatePlugin(t, "com.example.light")).errors.some((e) => /must end with ".sdPlugin"/.test(e)));
  const folder = templatePlugin(t);
  writeFileSync(join(folder, "manifest.json"), "{ not json");
  assert.ok(checkPlugin(folder).errors.some((e) => /not valid JSON/.test(e)));
  const other = templatePlugin(t);
  editManifest(other, (m) => {
    delete m.Name;
    delete m.SDKVersion;
    delete m.CodePath;
    delete m.CodePathWin;
    delete m.CodePathMac;
  });
  const errors = checkPlugin(other).errors.join("\n");
  assert.match(errors, /"Name" is missing/);
  assert.match(errors, /"SDKVersion" is missing/);
  assert.match(errors, /no "CodePath"/);
});

test("actions: duplicates, controllers, missing files, sizes, prefixes", (t) => {
  const folder = templatePlugin(t);
  editManifest(folder, (m) => {
    m.Actions[1].UUID = m.Actions[0].UUID;
    m.Actions[0].Controllers = ["Keypad", "Dial"];
    m.Actions[0].States[0].Image = "static/img/missing.png";
    m.OS.push({ Platform: "linux", MinimumVersion: "1" });
  });
  writeFileSync(join(folder, "static", "img", "knob.png"), solidPng(100, 100));
  const result = checkPlugin(folder);
  const errors = result.errors.join("\n");
  assert.match(errors, /used twice/);
  assert.match(errors, /unknown controller "Dial"/);
  assert.match(errors, /missing\.png" does not exist/);
  assert.match(errors, /use "windows" or "mac"/);
  const renamed = templatePlugin(t);
  editManifest(renamed, (m) => {
    m.Actions[0].UUID = "com.other.light.toggle";
  });
  writeFileSync(join(renamed, "static", "img", "knob.png"), solidPng(100, 100));
  const warnings = checkPlugin(renamed).warnings.join("\n");
  assert.match(warnings, /does not start with the plugin id/);
  assert.match(warnings, /is 100x100; expected 176x112/);
});

test("a .png that is not a PNG is an error; image paths may omit the extension", (t) => {
  const folder = templatePlugin(t);
  writeFileSync(join(folder, "static", "img", "key.png"), "not a png");
  assert.ok(checkPlugin(folder).errors.some((e) => /is not a PNG file/.test(e)));
  const other = templatePlugin(t);
  editManifest(other, (m) => {
    m.Icon = "static/img/plugin";
  });
  assert.deepEqual(checkPlugin(other).errors, []);
});

test("command line: exit codes, --json and --strict", (t) => {
  const folder = templatePlugin(t);
  const ok = runNode(join(SCRIPTS, "check-plugin.mjs"), [folder]);
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout, /OK: no errors/);
  const json = JSON.parse(runNode(join(SCRIPTS, "check-plugin.mjs"), ["--json", folder]).stdout);
  assert.equal(json.ok, true);
  assert.equal(runNode(join(SCRIPTS, "check-plugin.mjs"), ["--strict", folder]).status, 1);
  assert.equal(runNode(join(SCRIPTS, "check-plugin.mjs"), []).status, 2);
  rmSync(join(folder, "manifest.json"));
  assert.equal(runNode(join(SCRIPTS, "check-plugin.mjs"), [folder]).status, 1);
  assert.match(runNode(join(SCRIPTS, "check-plugin.mjs"), ["--help"]).stdout, /Usage: node check-plugin\.mjs/);
});

test("sizes outside references/manifest.md's table are warnings", (t) => {
  const folder = templatePlugin(t);
  writeFileSync(join(folder, "static", "img", "plugin.png"), solidPng(72, 72));
  writeFileSync(join(folder, "static", "img", "category.png"), solidPng(28, 28));
  writeFileSync(join(folder, "static", "img", "icon-toggle.png"), solidPng(40, 40));
  writeFileSync(join(folder, "static", "img", "key.png"), solidPng(72, 72));
  const result = checkPlugin(folder);
  assert.deepEqual(result.errors, []);
  const warnings = result.warnings.join("\n");
  assert.match(warnings, /plugin\.png" is 72x72; expected 144x144 or 128x128/);
  assert.match(warnings, /category\.png" is 28x28; expected 56x56 or 48x48/);
  assert.match(warnings, /icon-toggle\.png" is 40x40; expected 72x72/);
  assert.match(warnings, /key\.png" is 72x72; expected 144x144/);
});

test("the state names in step 4 are the names in the starting states.json", async () => {
  const { INIT_FILES } = await import("../plugin/skills/building-streamdock-integrations/scripts/svg-tools.mjs");
  const names = JSON.parse(INIT_FILES["states.json"]).states.map((s) => s.name);
  const step = readFileSync(join(SKILL, "steps", "04-control-bar.md"), "utf8").replace(/\r/g, "");
  // The table under "The starting `states.json` has these ..." (step 4 has a second table of further states).
  const start = step.search(/The starting\s+`states\.json`/);
  assert.ok(start >= 0, "step 4 introduces the starting states");
  const table = step.slice(start).split("\n\n")[1];
  const rows = [...table.matchAll(/^\| `([a-z]+)` \|/gm)].map((m) => m[1]);
  assert.deepEqual(rows, names);
});
