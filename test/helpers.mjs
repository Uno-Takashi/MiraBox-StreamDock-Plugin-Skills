// Shared test helpers: temporary folders and running the repository's scripts as child processes.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const SKILL = join(ROOT, "plugin", "skills", "building-streamdock-integrations");
export const SCRIPTS = join(SKILL, "scripts");

/** A fresh temporary folder, removed when the test ends. */
export function tempDir(t, prefix = "msps-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Run `node <script> ...args`; returns {status, stdout, stderr}. */
export function runNode(script, args = [], options = {}) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 120_000, ...options });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** An environment for child processes whose home directory is `home` and that inherits nothing agent-specific. */
export function isolatedEnv(home, extra = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...extra };
  delete env.CLAUDE_CONFIG_DIR;
  return { ...env, ...extra };
}

/** Whether a command exists on PATH. */
export function hasCommand(command) {
  const result = spawnSync(command, ["--version"], { encoding: "utf8", shell: process.platform === "win32" });
  return result.status === 0;
}
