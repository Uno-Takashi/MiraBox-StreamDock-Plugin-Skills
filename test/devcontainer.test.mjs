// The Dev Container starts for anyone: the mounted host folders are created first, the tools are pinned.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "./helpers.mjs";

/** devcontainer.json is JSON with // comments on their own lines. */
function readConfig() {
  const text = readFileSync(join(ROOT, ".devcontainer", "devcontainer.json"), "utf8");
  return JSON.parse(text.split(/\r?\n/).filter((line) => !line.trim().startsWith("//")).join("\n"));
}

test("every bind-mounted host folder is created before the container starts, on any host OS", () => {
  const config = readConfig();
  const sources = config.mounts.filter((m) => m.includes("type=bind")).map((m) => /source=([^,]+)/.exec(m)[1]);
  assert.ok(sources.length > 0);
  for (const source of sources) {
    assert.match(source, /^\$\{localEnv:HOME\}\$\{localEnv:USERPROFILE\}\//, `${source} resolves on Windows too`);
    assert.ok(config.initializeCommand.includes(`"${source}"`), `initializeCommand creates ${source}`);
  }
  assert.doesNotMatch(config.initializeCommand, /mkdir -p/, "cmd has no -p; plain mkdir creates parents listed first");
  assert.match(config.initializeCommand, /\|\| exit 0$/);
});

test("the tools that would install the latest release are pinned, and the features are locked", () => {
  const features = readConfig().features;
  assert.match(features["ghcr.io/va-h/devcontainers-features/uv:1"].version, /^\d+\.\d+\.\d+$/);
  assert.match(features["ghcr.io/jsburckhardt/devcontainer-features/rtk:1"].version, /^v\d+\.\d+\.\d+$/);
  const lock = JSON.parse(readFileSync(join(ROOT, ".devcontainer", "devcontainer-lock.json"), "utf8")).features;
  for (const id of Object.keys(features)) {
    assert.match(lock[id]?.integrity ?? "", /^sha256:[0-9a-f]{64}$/, `${id} is locked`);
  }
  assert.match(readFileSync(join(ROOT, "CONTRIBUTING.md"), "utf8"), /## Dev Container[\s\S]*~\/\.claude[\s\S]*~\/\.config\/gh/);
});

test("the comments say which tools are pinned and which install their current release", () => {
  const text = readFileSync(join(ROOT, ".devcontainer", "devcontainer.json"), "utf8");
  assert.doesNotMatch(text, /the tools that would\s+\/\/\s+otherwise install "latest" are pinned/);
  const features = readConfig().features;
  const unpinned = Object.entries(features).filter(([, options]) => !options.version || /^(latest|lts)$/.test(options.version)).map(([id]) => id);
  const named = { "github-cli": /GitHub CLI/, node: /Node\.js/, "claude-code": /Claude\s+(?:\/\/\s+)?Code/ };
  for (const id of unpinned) {
    const key = Object.keys(named).find((k) => id.includes(`/${k}:`));
    if (key) assert.match(text, named[key], `${id} is named as unpinned`);
  }
});
