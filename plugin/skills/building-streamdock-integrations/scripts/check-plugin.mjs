#!/usr/bin/env node
// Validate a MiraBox Stream Dock plugin folder: manifest.json, identifiers, controllers, referenced files and
// image sizes. Node.js 18+, standard library only. Run with --help for usage.

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pngFileSize } from "./lib/images.mjs";

const HELP = `Usage: node check-plugin.mjs [options] <folder>.sdPlugin

Checks a MiraBox Stream Dock plugin folder and prints every problem with what to do about it.

Options:
  --json               print the result as JSON on stdout (diagnostics stay on stderr)
  --require-binaries   the executables named by CodePath / CodePathWin / CodePathMac must exist
                       (use on a packaged folder; without it a missing binary is only a warning)
  --strict             treat warnings as errors
  -h, --help           show this help

Exit codes: 0 no errors, 1 errors found, 2 usage error.

Examples:
  node check-plugin.mjs com.example.light.sdPlugin
  node check-plugin.mjs --require-binaries dist/com.example.light.sdPlugin --json`;

// Controller values: Keypad and Knob verified on hardware, the others documented upstream.
const CONTROLLERS = new Set(["Keypad", "Knob", "Information", "Card", "SecondaryScreen"]);
const PLATFORMS = new Set(["windows", "mac"]);

// Sizes that worked on a real device (MiraBox Stream Dock 3.10.206, N4 Pro E), plus the upstream sizes.
const SIZES = {
  pluginIcon: [[144, 144], [128, 128], [72, 72]],
  categoryIcon: [[56, 56], [48, 48], [28, 28]],
  actionIcon: [[72, 72], [40, 40], [144, 144]],
  keyState: [[144, 144], [72, 72]],
  knobState: [[176, 112], [144, 144], [72, 72]],
};

function parseArgs(argv) {
  const options = { json: false, requireBinaries: false, strict: false, folder: null };
  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") return { help: true };
    else if (arg === "--json") options.json = true;
    else if (arg === "--require-binaries") options.requireBinaries = true;
    else if (arg === "--strict") options.strict = true;
    else if (arg.startsWith("-")) return { error: `unknown option ${arg}` };
    else if (options.folder) return { error: `only one folder, got ${options.folder} and ${arg}` };
    else options.folder = arg;
  }
  if (!options.folder) return { error: "give the plugin folder (<id>.sdPlugin)" };
  return options;
}

/** Check one plugin folder. Returns {folder, pluginId, errors: [], warnings: [], info: []}. */
export function checkPlugin(folderArg, { requireBinaries = false } = {}) {
  const folder = resolve(folderArg);
  const result = { folder, pluginId: null, errors: [], warnings: [], info: [] };
  const error = (message) => result.errors.push(message);
  const warn = (message) => result.warnings.push(message);

  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    error(`${folderArg} is not a folder`);
    return result;
  }
  const name = basename(folder);
  if (!name.endsWith(".sdPlugin")) {
    error(`folder name "${name}" must end with ".sdPlugin" (for example com.yourname.light.sdPlugin); Stream Dock ignores other folders`);
  }
  const pluginId = name.replace(/\.sdPlugin$/, "");
  result.pluginId = pluginId;
  if (pluginId !== pluginId.toLowerCase()) warn(`plugin id "${pluginId}" should be lowercase reverse-DNS`);

  const manifestPath = join(folder, "manifest.json");
  if (!existsSync(manifestPath)) {
    error("manifest.json is missing in the plugin folder");
    return result;
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    error(`manifest.json is not valid JSON: ${e.message}`);
    return result;
  }
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
    error("manifest.json must hold a JSON object");
    return result;
  }

  for (const field of ["Name", "Version", "Author", "Description", "Icon"]) {
    if (typeof manifest[field] !== "string" || !manifest[field].trim()) error(`manifest field "${field}" is missing or empty`);
  }
  if (typeof manifest.Version === "string" && !/^\d+\.\d+\.\d+$/.test(manifest.Version)) {
    warn(`Version "${manifest.Version}" is not x.y.z; keep it equal to the project version`);
  }
  if (manifest.SDKVersion === undefined) error('manifest field "SDKVersion" is missing (use 3)');
  else if (manifest.SDKVersion !== 3) warn(`SDKVersion is ${JSON.stringify(manifest.SDKVersion)}; the verified plugins use 3`);
  if (!manifest.Software?.MinimumVersion) {
    warn('no "Software": {"MinimumVersion": ...}; upstream marks it required, the verified plugins work without it');
  }

  // Operating systems and code paths.
  const platforms = new Set();
  if (!Array.isArray(manifest.OS) || manifest.OS.length === 0) {
    error('manifest field "OS" must list at least one {"Platform": "windows" | "mac", "MinimumVersion": "..."}');
  } else {
    manifest.OS.forEach((os, i) => {
      if (!PLATFORMS.has(os?.Platform)) error(`OS[${i}].Platform is ${JSON.stringify(os?.Platform)}; use "windows" or "mac"`);
      else platforms.add(os.Platform);
      if (!os?.MinimumVersion) warn(`OS[${i}] has no MinimumVersion`);
    });
  }
  const codePaths = { CodePath: manifest.CodePath, CodePathWin: manifest.CodePathWin, CodePathMac: manifest.CodePathMac };
  if (!codePaths.CodePath && !codePaths.CodePathWin && !codePaths.CodePathMac) {
    error('no "CodePath", "CodePathWin" or "CodePathMac": Stream Dock would not know what to start');
  }
  const needed = [];
  if (platforms.has("windows")) needed.push(["windows", codePaths.CodePathWin || codePaths.CodePath, "CodePathWin"]);
  if (platforms.has("mac")) needed.push(["mac", codePaths.CodePathMac || codePaths.CodePath, "CodePathMac"]);
  for (const [platform, codePath, field] of needed) {
    if (!codePath) {
      error(`OS lists "${platform}" but neither ${field} nor CodePath is set`);
      continue;
    }
    if (!existsSync(join(folder, codePath))) {
      const message = `the ${platform} executable "${codePath}" is not in the folder`;
      if (requireBinaries) error(`${message} (build and copy it in before packaging)`);
      else warn(`${message} (fine before packaging; use --require-binaries on a packaged folder)`);
    }
  }
  if (platforms.has("mac") && /\.exe$/i.test(codePaths.CodePathMac || codePaths.CodePath || "") && !codePaths.CodePathMac) {
    warn('OS lists "mac" but the only code path ends in .exe; set CodePathMac to the macOS binary');
  }

  // Top-level images.
  checkImage(folder, manifest.Icon, "Icon", SIZES.pluginIcon, result);
  if (manifest.CategoryIcon !== undefined) checkImage(folder, manifest.CategoryIcon, "CategoryIcon", SIZES.categoryIcon, result);
  if (manifest.PropertyInspectorPath !== undefined) checkFile(folder, manifest.PropertyInspectorPath, "PropertyInspectorPath", result);

  // Actions.
  if (!Array.isArray(manifest.Actions) || manifest.Actions.length === 0) {
    error('manifest field "Actions" must list at least one action');
    return result;
  }
  const seen = new Set();
  manifest.Actions.forEach((action, i) => {
    const where = `Actions[${i}]${action?.UUID ? ` (${action.UUID})` : ""}`;
    if (typeof action !== "object" || action === null) {
      error(`${where} must be an object`);
      return;
    }
    if (typeof action.UUID !== "string" || !action.UUID) error(`${where}: "UUID" is missing`);
    else {
      if (seen.has(action.UUID)) error(`${where}: UUID "${action.UUID}" is used twice`);
      seen.add(action.UUID);
      if (!/^[A-Za-z0-9.-]+$/.test(action.UUID)) error(`${where}: UUID may only hold letters, digits, dots and hyphens`);
      if (action.UUID !== action.UUID.toLowerCase()) warn(`${where}: UUID should be lowercase`);
      if (!action.UUID.startsWith(`${pluginId}.`)) {
        warn(`${where}: UUID does not start with the plugin id "${pluginId}."; the verified plugins use <plugin id>.<action>`);
      }
    }
    if (typeof action.Name !== "string" || !action.Name) error(`${where}: "Name" is missing`);
    const controllers = action.Controllers ?? ["Keypad"];
    if (!Array.isArray(controllers) || controllers.length === 0) error(`${where}: "Controllers" must be a non-empty list`);
    else {
      for (const c of controllers) {
        if (!CONTROLLERS.has(c)) error(`${where}: unknown controller ${JSON.stringify(c)}; use ${[...CONTROLLERS].join(", ")}`);
      }
    }
    const isKnobOnly = Array.isArray(controllers) && controllers.length > 0 && controllers.every((c) => c === "Knob");
    if (Array.isArray(controllers) && controllers.includes("Knob") && action.UserTitleEnabled !== false) {
      warn(`${where}: a knob that draws its control-bar picture should set "UserTitleEnabled": false`);
    }
    checkImage(folder, action.Icon, `${where}.Icon`, SIZES.actionIcon, result, { required: true });
    if (!Array.isArray(action.States) || action.States.length === 0) {
      error(`${where}: "States" must list at least one state ({"Image": "static/img/key.png"})`);
    } else {
      action.States.forEach((state, j) => {
        if (state?.Image !== undefined) {
          checkImage(folder, state.Image, `${where}.States[${j}].Image`, isKnobOnly ? SIZES.knobState : SIZES.keyState, result);
        }
      });
    }
    if (action.PropertyInspectorPath !== undefined) {
      checkFile(folder, action.PropertyInspectorPath, `${where}.PropertyInspectorPath`, result);
    }
  });
  result.info.push(`${manifest.Actions.length} action(s): ${manifest.Actions.map((a) => a?.UUID).join(", ")}`);
  return result;
}

function normalise(relativePath) {
  return String(relativePath).replace(/^\.\//, "");
}

function checkFile(folder, relativePath, label, result) {
  if (typeof relativePath !== "string" || !relativePath) {
    result.errors.push(`${label} must be a path inside the plugin folder`);
    return null;
  }
  if (relativePath.includes("\\")) result.warnings.push(`${label} "${relativePath}" uses backslashes; use forward slashes`);
  const full = join(folder, normalise(relativePath));
  if (!existsSync(full)) {
    result.errors.push(`${label}: "${relativePath}" does not exist in the plugin folder`);
    return null;
  }
  return full;
}

function checkImage(folder, relativePath, label, sizes, result, { required = true } = {}) {
  if (relativePath === undefined) {
    if (required) result.errors.push(`${label} is missing`);
    return;
  }
  if (typeof relativePath !== "string" || !relativePath) {
    result.errors.push(`${label} must be a path inside the plugin folder`);
    return;
  }
  if (relativePath.includes("\\")) result.warnings.push(`${label} "${relativePath}" uses backslashes; use forward slashes`);
  // Stream Dock accepts image paths with or without the extension.
  const base = join(folder, normalise(relativePath));
  const candidates = extname(base) ? [base] : [`${base}.png`, `${base}.svg`, base];
  const full = candidates.find((p) => existsSync(p));
  if (!full) {
    result.errors.push(`${label}: "${relativePath}" does not exist in the plugin folder`);
    return;
  }
  const ext = extname(full).toLowerCase();
  if (ext === ".svg") {
    result.warnings.push(`${label}: SVG image; Stream Dock's SVG support is not verified on a device, ship PNG unless you tested it`);
    return;
  }
  if (ext !== ".png") {
    result.warnings.push(`${label}: "${relativePath}" is not a PNG; PNG is what the verified plugins use`);
    return;
  }
  const size = pngFileSize(full);
  if (!size) {
    result.errors.push(`${label}: "${relativePath}" has a .png name but is not a PNG file`);
    return;
  }
  if (!sizes.some(([w, h]) => w === size.width && h === size.height)) {
    const expected = sizes.map(([w, h]) => `${w}x${h}`).join(" or ");
    result.warnings.push(`${label}: "${relativePath}" is ${size.width}x${size.height}; expected ${expected}`);
  }
}

function main(argv) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  if (options.error) {
    console.error(`check-plugin: ${options.error}\n\n${HELP}`);
    return 2;
  }
  const result = checkPlugin(options.folder, options);
  const failed = result.errors.length > 0 || (options.strict && result.warnings.length > 0);
  if (options.json) {
    console.log(JSON.stringify({ ...result, ok: !failed }, null, 2));
  } else {
    for (const line of result.info) console.log(`info: ${line}`);
    for (const line of result.warnings) console.log(`warning: ${line}`);
    for (const line of result.errors) console.log(`error: ${line}`);
    console.log(
      failed
        ? `FAIL: ${result.errors.length} error(s), ${result.warnings.length} warning(s) in ${result.folder}`
        : `OK: no errors, ${result.warnings.length} warning(s) in ${result.folder}`,
    );
  }
  return failed ? 1 : 0;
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
  process.exitCode = main(process.argv.slice(2));
}
