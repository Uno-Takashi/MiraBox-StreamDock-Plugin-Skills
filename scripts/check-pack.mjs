#!/usr/bin/env node
// Checks what `npm pack` would publish: only the installer, its library and the distributable skills, plus the
// files npm always adds. Node.js 18+, standard library only.
//
//   node scripts/check-pack.mjs [--json]
//
// Exit codes: 0 the file list is as intended, 1 unexpected or missing files.

import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ALWAYS = new Set(["package.json", "README.md", "LICENSE", "CHANGELOG.md"]);
const ALLOWED_PREFIXES = ["bin/", "lib/", "plugin/skills/"];
const FORBIDDEN = [/(^|\/)\.venv\//, /(^|\/)__pycache__\//, /\.pyc$/, /(^|\/)logs\//, /(^|\/)node_modules\//, /(^|\/)\.pytest_cache\//, /(^|\/)\.DS_Store$/, /(^|\/)\.env$/];
const REQUIRED = ["bin/cli.mjs", "lib/installer.mjs", "plugin/skills/building-streamdock-integrations/SKILL.md"];

/** The files `npm pack --dry-run` lists, as paths relative to the package root. */
export function packedFiles(root = ROOT) {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const output = execFileSync(npm, ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8", shell: process.platform === "win32" });
  return packJsonFiles(output);
}

/**
 * The file paths in the output of `npm pack --json`, sorted. npm 11 and older print an array with one entry per
 * package; npm 12 prints an object keyed by package name.
 */
export function packJsonFiles(output) {
  const parsed = JSON.parse(output);
  const results = Array.isArray(parsed) ? parsed : Object.values(parsed ?? {});
  if (results.length !== 1 || !Array.isArray(results[0]?.files)) {
    throw new Error(`unexpected npm pack --json output: expected one package with a file list, got ${results.length}`);
  }
  return results[0].files.map((f) => f.path).sort();
}

/** Problems with a file list: [message]. */
export function checkFiles(files) {
  const problems = [];
  for (const file of files) {
    if (FORBIDDEN.some((re) => re.test(file))) problems.push(`must not be published: ${file}`);
    else if (!ALWAYS.has(file) && !ALLOWED_PREFIXES.some((p) => file.startsWith(p))) problems.push(`unexpected file: ${file}`);
  }
  for (const file of REQUIRED) if (!files.includes(file)) problems.push(`missing: ${file}`);
  return problems;
}

/** Whether this file is the program being run (also through a symbolic link, as the skills CLI installs by default). */
function isMain() {
  if (!process.argv[1]) return false;
  try {
    const real = (p) => (realpathSync.native ?? realpathSync)(p);
    const a = real(process.argv[1]);
    const b = real(fileURLToPath(import.meta.url));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
}

if (isMain()) {
  const files = packedFiles();
  const problems = checkFiles(files);
  if (process.argv.includes("--json")) console.log(JSON.stringify({ ok: problems.length === 0, files, problems }, null, 2));
  else {
    for (const p of problems) console.log(`error: ${p}`);
    console.log(problems.length ? `FAIL: ${problems.length} problem(s) in ${files.length} files` : `OK: ${files.length} files, all intended`);
  }
  process.exitCode = problems.length ? 1 : 0;
}
