import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runNode, SKILL, tempDir } from "./helpers.mjs";

// The skills CLI installs skills as symbolic links by default: the scripts must still run through one.
test("the scripts run through a symbolically linked skill folder", { skip: process.platform === "win32" && "symlinks need privileges on Windows" }, (t) => {
  const link = join(tempDir(t, "msps-link-"), "skill");
  symlinkSync(SKILL, link, "dir");
  const check = runNode(join(link, "scripts", "check-plugin.mjs"), ["/nonexistent.sdPlugin"]);
  assert.equal(check.status, 1, check.stdout);
  assert.match(check.stdout, /is not a folder/);
  assert.match(runNode(join(link, "scripts", "svg-tools.mjs"), ["--help"]).stdout, /Usage: node svg-tools\.mjs/);
  assert.match(runNode(join(link, "scripts", "fake-streamdock.mjs"), ["--help"]).stdout, /Usage: node fake-streamdock\.mjs/);
});
