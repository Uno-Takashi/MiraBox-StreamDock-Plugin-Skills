#!/usr/bin/env node
// A fake MiraBox Stream Dock for end-to-end checks of a plugin in any language: starts the plugin with
// Stream Dock's arguments, accepts its WebSocket connection, plays events and checks what comes back
// (registration, expected commands, setImage sizes). Node.js 18+, standard library only.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describeDataUrl } from "./lib/images.mjs";

const HELP = `Usage: node fake-streamdock.mjs [options] -- <plugin command> [args...]

Starts <plugin command> with "-port <p> -pluginUUID <u> -registerEvent registerPlugin -info <json>" appended,
waits for it to register, plays a scenario and checks the answers. Never talks to a real Stream Dock.

Options:
  --plugin-dir <dir>   build the scenario from <dir>/manifest.json: willAppear for every action and controller,
                       then expect a setImage for each (or setState, for actions with two or more States)
  --scenario <file>    play this scenario instead (JSON, see below)
  --timeout <s>        seconds to wait for the connection and for each expectation (default 15)
  --settle <s>         seconds to keep listening after the last step (default 1)
  --cwd <dir>          working folder for the plugin (default: current folder)
  --json               print the full result as JSON on stdout
  --verbose            echo the plugin's output and every message
  -h, --help           show this help

Scenario file:
  {"steps": [
    {"send": "willAppear", "action": "com.example.light.level", "context": "k1",
     "payload": {"settings": {}, "controller": "Knob"}},
    {"expect": "setImage", "context": "k1"},
    {"send": "dialRotate", "action": "com.example.light.level", "context": "k1", "payload": {"ticks": 2}},
    {"expect": ["setImage", "showAlert"], "context": "k1", "timeout": 5},
    {"sleep": 0.5}
  ]}
  "expect" waits for a message not matched before (any order); "contains" adds a substring the message's JSON
  must hold. Every setImage is checked: a PNG data URL of 144x144 for "Keypad" and 176x112 for "Knob" (or
  payload.width x payload.height when the scenario sends them).

Exit codes: 0 pass, 1 a check failed, 2 usage error, 3 the plugin did not start, connect or register.

Example:
  PLUGIN_FAKE_SERVICE=1 node fake-streamdock.mjs --plugin-dir com.example.light.sdPlugin -- python main.py`;

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const EXPECTED_SIZE = { Keypad: [144, 144], Knob: [176, 112] };

function parseArgs(argv) {
  const options = { timeout: 15, settle: 1, json: false, verbose: false, command: [] };
  const dash = argv.indexOf("--");
  const own = dash >= 0 ? argv.slice(0, dash) : argv;
  options.command = dash >= 0 ? argv.slice(dash + 1) : [];
  for (let i = 0; i < own.length; i++) {
    const arg = own[i];
    const value = () => {
      if (i + 1 >= own.length) throw new Error(`${arg} needs a value`);
      return own[++i];
    };
    if (arg === "-h" || arg === "--help") return { help: true };
    else if (arg === "--plugin-dir") options.pluginDir = value();
    else if (arg === "--scenario") options.scenario = value();
    else if (arg === "--timeout") options.timeout = Number(value());
    else if (arg === "--settle") options.settle = Number(value());
    else if (arg === "--cwd") options.cwd = value();
    else if (arg === "--json") options.json = true;
    else if (arg === "--verbose") options.verbose = true;
    else throw new Error(`unknown option ${arg}`);
  }
  if (options.command.length === 0) throw new Error("give the plugin command after --");
  if (!options.pluginDir && !options.scenario) throw new Error("give --plugin-dir or --scenario");
  if (!(options.timeout > 0) || !(options.settle >= 0)) throw new Error("--timeout and --settle take seconds");
  return options;
}

/** Steps that make every action of a manifest appear once per controller and expect a visual answer. */
export function scenarioFromManifest(pluginDir) {
  const manifest = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8").replace(/^\uFEFF/, ""));
  const steps = [];
  for (const action of manifest.Actions ?? []) {
    const suffix = String(action.UUID).split(".").pop();
    for (const controller of action.Controllers ?? ["Keypad"]) {
      if (!EXPECTED_SIZE[controller]) continue;
      const context = `${suffix}-${controller.toLowerCase()}`;
      steps.push({ send: "willAppear", action: action.UUID, context, payload: { settings: action.Settings ?? {}, controller } });
      // A title alone does not prove the picture works: expect setImage (or setState for multi-state keys).
      steps.push({ expect: (action.States?.length ?? 1) > 1 ? ["setImage", "setState"] : ["setImage"], context });
    }
  }
  return { steps };
}

// --- a minimal WebSocket server (RFC 6455): one client, text frames, ping/pong, close ---

function acceptKey(key) {
  return createHash("sha1").update(key + GUID).digest("base64");
}

function encodeFrame(text, opcode = 0x1) {
  const payload = Buffer.from(text, "utf8");
  let header;
  if (payload.length < 126) header = Buffer.from([0x80 | opcode, payload.length]);
  else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}

class Connection {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.closed = false;
    socket.on("data", (data) => this.receive(data));
    socket.on("close", () => this.finish());
    socket.on("error", () => this.finish());
  }

  finish() {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }

  receive(data) {
    this.buffer = Buffer.concat([this.buffer, data]);
    for (;;) {
      if (this.buffer.length < 2) return;
      const fin = (this.buffer[0] & 0x80) !== 0;
      const opcode = this.buffer[0] & 0x0f;
      const masked = (this.buffer[1] & 0x80) !== 0;
      let length = this.buffer[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        length = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLength = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLength + length) return;
      const mask = masked ? this.buffer.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(this.buffer.subarray(offset + maskLength, offset + maskLength + length));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      this.buffer = this.buffer.subarray(offset + maskLength + length);
      if (opcode === 0x8) {
        this.close();
        return;
      }
      if (opcode === 0x9) {
        this.socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload]));
        continue;
      }
      if (opcode === 0xa) continue;
      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        this.fragments.push(payload);
        if (fin) {
          const text = Buffer.concat(this.fragments).toString("utf8");
          this.fragments = [];
          this.onMessage(text);
        }
      }
    }
  }

  send(object) {
    if (!this.closed) this.socket.write(encodeFrame(JSON.stringify(object)));
  }

  close() {
    if (this.closed) return;
    try {
      this.socket.write(Buffer.from([0x88, 0x02, 0x03, 0xe8])); // close, status 1000
      this.socket.end();
    } catch {
      // the socket is already gone
    }
    this.finish();
  }
}

function startServer(onConnection) {
  return new Promise((resolveServer, reject) => {
    const server = createServer((socket) => {
      let head = Buffer.alloc(0);
      const onData = (data) => {
        head = Buffer.concat([head, data]);
        const end = head.indexOf("\r\n\r\n");
        if (end < 0) return;
        socket.off("data", onData);
        const request = head.subarray(0, end).toString("latin1");
        const rest = head.subarray(end + 4);
        const key = /^sec-websocket-key:\s*(.+)$/im.exec(request)?.[1]?.trim();
        if (!/^upgrade:\s*websocket/im.test(request) || !key) {
          socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
          return;
        }
        socket.write(
          "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
            `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`,
        );
        onConnection(socket, rest);
      };
      socket.on("data", onData);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolveServer(server));
  });
}

// --- the run ---

/** Run a scenario against a plugin command. Resolves to the result object (never rejects for check failures). */
export async function run({ command, steps, timeout = 15, settle = 1, cwd, verbose = false, log = () => {} }) {
  const pluginUUID = "fake-streamdock-plugin";
  const result = { ok: false, registered: false, failures: [], warnings: [], sent: [], received: [], images: [], pluginOutput: "" };
  const fail = (message) => result.failures.push(message);
  const controllers = new Map(); // context -> {controller, width, height}
  const matched = new Set();
  let connection = null;
  let waiters = [];

  const notify = () => {
    for (const waiter of waiters) waiter();
  };

  const onMessage = (text) => {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      fail(`the plugin sent text that is not JSON: ${text.slice(0, 120)}`);
      return;
    }
    if (verbose) log(`<- ${summarise(message)}`);
    if (!result.registered) {
      if (message.event === "registerPlugin" && message.uuid === pluginUUID) result.registered = true;
      else fail(`first message should be {"event": "registerPlugin", "uuid": "${pluginUUID}"}, got ${text.slice(0, 200)}`);
    } else {
      result.received.push(message);
      if (message.event === "setImage") checkImage(message);
    }
    notify();
  };

  const checkImage = (message) => {
    const image = message.payload?.image;
    const info = describeDataUrl(image);
    const target = controllers.get(message.context);
    const entry = { context: message.context, format: info.format, width: info.width, height: info.height };
    result.images.push(entry);
    if (!target) {
      fail(`setImage for unknown context ${JSON.stringify(message.context)}`);
      return;
    }
    if (info.format === "invalid") fail(`setImage for ${message.context}: ${info.detail}`);
    else if (info.format === "svg") result.warnings.push(`setImage for ${message.context} sends SVG: not verified on a device, prefer PNG`);
    else if (info.format === "other") result.warnings.push(`setImage for ${message.context} sends ${info.detail}: the verified plugins send PNG`);
    else {
      const [w, h] = target.width && target.height ? [target.width, target.height] : EXPECTED_SIZE[target.controller] ?? [];
      if (w && (info.width !== w || info.height !== h)) {
        fail(`setImage for ${message.context} (${target.controller}) is ${info.width}x${info.height}, expected ${w}x${h}`);
      }
    }
  };

  const waitFor = (predicate, seconds) =>
    new Promise((resolveWait) => {
      const check = () => {
        const found = predicate();
        if (found !== undefined) {
          cleanup();
          resolveWait(found);
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        resolveWait(undefined);
      }, seconds * 1000);
      const cleanup = () => {
        clearTimeout(timer);
        waiters = waiters.filter((w) => w !== check);
      };
      waiters.push(check);
      check();
    });

  const server = await startServer((socket, rest) => {
    if (connection) {
      socket.destroy();
      return;
    }
    connection = new Connection(socket, onMessage, notify);
    if (rest.length) connection.receive(rest);
    notify();
  });
  const port = server.address().port;
  const info = { application: { language: "en", platform: process.platform === "win32" ? "windows" : "mac", version: "fake" }, devices: [] };
  const args = [...command.slice(1), "-port", String(port), "-pluginUUID", pluginUUID, "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)];
  let exited = null;
  let child;
  try {
    child = spawn(command[0], args, { cwd, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  } catch (e) {
    server.close();
    return { ...result, failures: [`cannot start ${command[0]}: ${e.message}`], startFailed: true };
  }
  const capture = (data) => {
    result.pluginOutput = (result.pluginOutput + data.toString()).slice(-4000);
    if (verbose) process.stderr.write(data);
  };
  child.stdout.on("data", capture);
  child.stderr.on("data", capture);
  child.on("error", (e) => {
    exited = { error: e.message };
    notify();
  });
  child.on("exit", (code, signal) => {
    exited = { code, signal };
    notify();
  });

  try {
    const registered = await waitFor(() => (result.registered ? true : exited || result.failures.length ? false : undefined), timeout);
    if (!registered) {
      result.startFailed = true;
      if (!result.failures.length) {
        fail(exited ? `the plugin exited before registering (${JSON.stringify(exited)})` : `no registration within ${timeout} s`);
      }
      return result;
    }
    for (const step of steps) {
      if (step.send) {
        const message = { event: step.send, action: step.action, context: step.context, payload: step.payload ?? {} };
        if (step.send === "willAppear") {
          const p = message.payload;
          controllers.set(step.context, { controller: p.controller ?? "Keypad", width: p.width, height: p.height });
        }
        if (step.device !== undefined) message.device = step.device;
        connection.send(message);
        result.sent.push(message);
        if (verbose) log(`-> ${summarise(message)}`);
      } else if (step.expect) {
        const events = Array.isArray(step.expect) ? step.expect : [step.expect];
        const found = await waitFor(() => {
          const index = result.received.findIndex(
            (m, i) =>
              !matched.has(i) &&
              events.includes(m.event) &&
              (step.context === undefined || m.context === step.context) &&
              (step.contains === undefined || JSON.stringify(m).includes(step.contains)),
          );
          if (index >= 0) return index;
          return exited ? -1 : undefined;
        }, step.timeout ?? timeout);
        if (found === undefined || found < 0) {
          fail(`no ${events.join(" / ")}${step.context ? ` for ${step.context}` : ""}${step.contains ? ` containing ${JSON.stringify(step.contains)}` : ""}${found < 0 ? " (the plugin exited)" : ` within ${step.timeout ?? timeout} s`}`);
        } else matched.add(found);
      } else if (step.sleep) {
        await new Promise((r) => setTimeout(r, step.sleep * 1000));
      } else {
        fail(`unknown scenario step ${JSON.stringify(step)}`);
      }
    }
    await new Promise((r) => setTimeout(r, settle * 1000));
    connection?.close();
    // A plugin should exit when Stream Dock closes the socket.
    const gone = await waitFor(() => (exited ? true : undefined), 5);
    if (!gone) result.warnings.push("the plugin did not exit within 5 s after the socket closed");
    return result;
  } finally {
    if (!exited) child.kill();
    server.close();
    result.ok = result.failures.length === 0;
  }
}

function summarise(message) {
  const copy = JSON.parse(JSON.stringify(message));
  if (typeof copy.payload?.image === "string") copy.payload.image = `${copy.payload.image.slice(0, 30)}...`;
  return JSON.stringify(copy).slice(0, 300);
}

async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (e) {
    console.error(`fake-streamdock: ${e.message}\n\n${HELP}`);
    return 2;
  }
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  let scenario;
  try {
    scenario = options.scenario ? JSON.parse(readFileSync(options.scenario, "utf8")) : scenarioFromManifest(resolve(options.pluginDir));
  } catch (e) {
    console.error(`fake-streamdock: cannot read the scenario: ${e.message}`);
    return 2;
  }
  if (!Array.isArray(scenario.steps) || scenario.steps.length === 0) {
    console.error("fake-streamdock: the scenario has no steps (does the manifest list Keypad or Knob actions?)");
    return 2;
  }
  const result = await run({ ...options, steps: scenario.steps, log: (line) => console.error(line) });
  if (options.json) console.log(JSON.stringify(result, null, 2));
  else {
    if (result.registered) console.log("ok: the plugin registered");
    for (const image of result.images) {
      console.log(`image: ${image.context} ${image.format}${image.width ? ` ${image.width}x${image.height}` : ""}`);
    }
    for (const warning of result.warnings) console.log(`warning: ${warning}`);
    for (const failure of result.failures) console.log(`error: ${failure}`);
    if (!result.ok && result.pluginOutput) console.log(`--- last plugin output ---\n${result.pluginOutput.trimEnd()}`);
    console.log(result.ok ? `PASS: ${result.sent.length} event(s) sent, ${result.images.length} image(s) checked` : `FAIL: ${result.failures.length} problem(s)`);
  }
  if (result.startFailed) return 3;
  return result.ok ? 0 : 1;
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
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
