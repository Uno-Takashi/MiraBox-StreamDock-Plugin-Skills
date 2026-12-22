import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, packedFiles } from "../scripts/check-pack.mjs";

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
