import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { run, scenarioFromManifest } from "../plugin/skills/building-streamdock-integrations/scripts/fake-streamdock.mjs";
import { describeDataUrl, solidPng } from "../plugin/skills/building-streamdock-integrations/scripts/lib/images.mjs";
import { runNode, SCRIPTS, tempDir } from "./helpers.mjs";

const hasWebSocket = typeof globalThis.WebSocket === "function";

/**
 * A tiny plugin in Node.js (the global WebSocket client, Node 22+): registers, answers willAppear with a picture
 * of the size given by MODE, answers keyUp with showOk, and exits when the socket closes.
 */
const PLUGIN = `
import { solidPng } from ${JSON.stringify(pathToFileURL(join(SCRIPTS, "lib", "images.mjs")).href)};
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (i % 2 === 0 ? [...a, [v, all[i + 1]]] : a), []));
const mode = process.env.MODE ?? "good";
const ws = new WebSocket("ws://127.0.0.1:" + args["-port"]);
ws.onopen = () => ws.send(JSON.stringify({ event: mode === "badregister" ? "nope" : args["-registerEvent"], uuid: args["-pluginUUID"] }));
ws.onmessage = (m) => {
  const data = JSON.parse(m.data);
  if (data.event === "willAppear") {
    const knob = data.payload.controller === "Knob";
    const [w, h] = mode === "badsize" ? [100, 100] : knob ? [176, 112] : [144, 144];
    ws.send(JSON.stringify({ event: "setImage", context: data.context, payload: { target: 0, image: "data:image/png;base64," + solidPng(w, h).toString("base64") } }));
  }
  if (data.event === "keyUp") ws.send(JSON.stringify({ event: "showOk", context: data.context }));
};
ws.onclose = () => process.exit(0);
`;

function pluginFile(t) {
  const dir = tempDir(t, "msps-fake-");
  const file = join(dir, "plugin.mjs");
  writeFileSync(file, PLUGIN);
  return { dir, file };
}

const steps = [
  { send: "willAppear", action: "com.example.a.key", context: "k", payload: { settings: {}, controller: "Keypad" } },
  { expect: "setImage", context: "k" },
  { send: "willAppear", action: "com.example.a.knob", context: "n", payload: { settings: {}, controller: "Knob" } },
  { expect: "setImage", context: "n" },
  { send: "keyUp", action: "com.example.a.key", context: "k", payload: {} },
  { expect: "showOk", context: "k", timeout: 5 },
];

test("data URL descriptions", () => {
  assert.deepEqual(describeDataUrl(`data:image/png;base64,${solidPng(3, 2).toString("base64")}`), { format: "png", width: 3, height: 2 });
  assert.equal(describeDataUrl("data:image/svg+xml;charset=utf8,%3Csvg%3E").format, "svg");
  assert.equal(describeDataUrl("static/img/key.png").format, "invalid");
  assert.equal(describeDataUrl("data:image/png;base64,AAAA").format, "invalid");
});

test("scenario from a manifest: one willAppear per action and controller", (t) => {
  const dir = join(tempDir(t), "com.example.a.sdPlugin");
  mkdirSync(dir);
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ Actions: [{ UUID: "com.example.a.both", Controllers: ["Keypad", "Knob"] }, { UUID: "com.example.a.key" }] }));
  const { steps: generated } = scenarioFromManifest(dir);
  assert.deepEqual(generated.filter((s) => s.send).map((s) => [s.context, s.payload.controller]), [
    ["both-keypad", "Keypad"],
    ["both-knob", "Knob"],
    ["key-keypad", "Keypad"],
  ]);
});

test("a plugin that registers and sends the right sizes passes", { skip: !hasWebSocket && "needs the global WebSocket (Node 22+)" }, async (t) => {
  const { file } = pluginFile(t);
  const result = await run({ command: [process.execPath, file], steps, timeout: 15, settle: 0.2 });
  assert.deepEqual(result.failures, []);
  assert.equal(result.ok, true);
  assert.deepEqual(result.images.map((i) => [i.context, i.width, i.height]), [["k", 144, 144], ["n", 176, 112]]);
});

test("wrong image sizes and a wrong registration fail", { skip: !hasWebSocket && "needs the global WebSocket (Node 22+)" }, async (t) => {
  const { file } = pluginFile(t);
  process.env.MODE = "badsize";
  try {
    const sized = await run({ command: [process.execPath, file], steps, timeout: 10, settle: 0.2 });
    assert.equal(sized.ok, false);
    assert.ok(sized.failures.some((f) => /100x100, expected 144x144/.test(f)));
    process.env.MODE = "badregister";
    const registered = await run({ command: [process.execPath, file], steps: [], timeout: 5, settle: 0 });
    assert.equal(registered.ok, false);
    assert.ok(registered.failures.some((f) => /first message should be/.test(f)));
  } finally {
    delete process.env.MODE;
  }
});

test("a command that exits at once is reported as not started", async () => {
  const result = await run({ command: [process.execPath, "-e", "process.exit(1)"], steps, timeout: 5, settle: 0 });
  assert.equal(result.startFailed, true);
  assert.ok(result.failures.some((f) => /exited before registering/.test(f)));
});

test("command line: usage errors and exit code 3", (t) => {
  const script = join(SCRIPTS, "fake-streamdock.mjs");
  assert.equal(runNode(script, []).status, 2);
  assert.equal(runNode(script, ["--plugin-dir", "x"]).status, 2);
  const dir = tempDir(t);
  writeFileSync(join(dir, "s.json"), JSON.stringify({ steps }));
  const result = runNode(script, ["--scenario", join(dir, "s.json"), "--timeout", "3", "--", process.execPath, "-e", "process.exit(0)"]);
  assert.equal(result.status, 3, result.stdout);
  assert.match(runNode(script, ["--help"]).stdout, /Usage: node fake-streamdock\.mjs/);
});
