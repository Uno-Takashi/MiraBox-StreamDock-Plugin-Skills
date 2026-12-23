import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, packedFiles, packJsonFiles } from "../scripts/check-pack.mjs";

test("npm pack --json is read in npm 11's array form and npm 12's object form", () => {
  const entry = { name: "p", version: "1.0.0", files: [{ path: "lib/a.mjs" }, { path: "bin/cli.mjs" }] };
  const expected = ["bin/cli.mjs", "lib/a.mjs"];
  assert.deepEqual(packJsonFiles(JSON.stringify([entry])), expected);
  assert.deepEqual(packJsonFiles(JSON.stringify({ p: entry })), expected);
  assert.throws(() => packJsonFiles("{}"), /expected one package/);
  assert.throws(() => packJsonFiles(JSON.stringify([entry, entry])), /expected one package/);
});

test("the rules reject files outside the whitelist and build leftovers", () => {
  const problems = checkFiles(["package.json", "test/x.test.mjs", "plugin/skills/s/assets/python/__pycache__/a.pyc", "bin/cli.mjs"]);
  assert.ok(problems.some((p) => /unexpected file: test\/x\.test\.mjs/.test(p)));
  assert.ok(problems.some((p) => /must not be published: .*__pycache__/.test(p)));
  assert.ok(problems.some((p) => /missing: lib\/installer\.mjs/.test(p)));
});

test("npm pack publishes only the installer, its library and the skills", () => {
  const files = packedFiles();
  assert.deepEqual(checkFiles(files), []);
  assert.ok(!files.some((f) => f.startsWith(".claude/")), "the internal runbooks are not published");
  assert.ok(!files.some((f) => f.startsWith("plugin/.claude-plugin/")));
});
