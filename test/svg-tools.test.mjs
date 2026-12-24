import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { test } from "node:test";
import { pngAllTransparent, pngFileSize, pngSize, solidPng } from "../plugin/skills/building-streamdock-integrations/scripts/lib/images.mjs";
import {
  buildSheet,
  fillTemplate,
  INIT_FILES,
  lintSvg,
  loadResvg,
  makeMockups,
  svgToPng,
  treatSvg,
  TREATMENTS,
} from "../plugin/skills/building-streamdock-integrations/scripts/svg-tools.mjs";
import { ROOT, runNode, SCRIPTS, tempDir } from "./helpers.mjs";

// The renderer is a dev dependency of this repository; the script loads it only from SVG_TOOLS_RESVG_DIR or its
// cache folder, so point it here.
process.env.SVG_TOOLS_RESVG_DIR = ROOT;
const TOOL = join(SCRIPTS, "svg-tools.mjs");
const ICON = INIT_FILES["icon-template.svg"];
const hasResvg = loadResvg() !== null;

test("the icon template is clean; bad SVG is reported", () => {
  assert.deepEqual(lintSvg(ICON), { errors: [], warnings: [] });
  const bad = lintSvg('<svg width="10"><script>alert(1)</script><style>a{}</style><image href="http://x/y.png"/><path fill="#ff0000" stroke-width="1"/></svg>');
  const errors = bad.errors.join("\n");
  assert.match(errors, /xmlns/);
  assert.match(errors, /viewBox/);
  assert.match(errors, /<script>/);
  assert.match(errors, /<style>/);
  assert.match(errors, /<image>/);
  assert.match(errors, /references to other files/);
  assert.match(bad.warnings.join("\n"), /colours other than currentColor/);
  const accentWithoutPaint = lintSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144"><g stroke="currentColor"><path class="accent" d="M0 0"/></g></svg>');
  assert.match(accentWithoutPaint.warnings.join("\n"), /sets no fill or stroke/);
});

test("treatments: every one is a complete SVG of the target size; accent parts get the second colour", () => {
  for (const treatment of TREATMENTS) {
    const svg = treatSvg(ICON, treatment, { accent: "#34d399", accent2: "#22d3ee" });
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 144 144" width="144" height="144">/);
    assert.equal(lintSvg(svg, { allowColour: true }).errors.length, 0, treatment);
  }
  assert.match(treatSvg(ICON, "duotone", { accent: "#123456" }), /class="accent" stroke="#123456" d=/);
  assert.match(treatSvg(ICON, "gradient"), /linearGradient id="sdt-gradient"/);
  assert.match(treatSvg(ICON, "neon"), /filter="url\(#sdt-glow\)"/);
  assert.match(treatSvg(ICON, "mono", { size: [176, 112] }), /viewBox="0 0 176 112"/);
  assert.throws(() => treatSvg(ICON, "sparkly"), /unknown treatment/);
});

test("templates: values, sections and missing keys", () => {
  assert.equal(fillTemplate("<!-- {{note}} --><t>{{a}}</t>{{#on}}<x/>{{/on}}{{^on}}<y/>{{/on}}", { a: "1 < 2" }, { on: true }), "<t>1 &lt; 2</t><x/>");
  assert.throws(() => fillTemplate("{{missing}}", {}), /no value for \{\{missing\}\}/);
});

test("mockups: every state x theme, no placeholder left, flags do not collide with theme colours", () => {
  const states = JSON.parse(INIT_FILES["states.json"]);
  const { mockups, columns } = makeMockups(INIT_FILES["control-bar-a.svg"], states, "layout-a");
  assert.equal(columns, Object.keys(states.themes).length);
  assert.equal(mockups.length, states.states.length * columns);
  for (const m of mockups) {
    assert.doesNotMatch(m.svg, /\{\{/);
    assert.match(m.svg, /viewBox="0 0 176 112"/);
  }
  const normal = mockups.find((m) => m.name === "layout-a-s01-normal-t1-mono");
  const charging = mockups.find((m) => m.name.endsWith("-charging-t1-mono"));
  assert.doesNotMatch(normal.svg, /M86 21/, "no charging bolt in the normal state");
  assert.match(charging.svg, /M86 21/);
});

test("sheet: labelled cells, HTML with the real size, ids kept apart", (t) => {
  const dir = tempDir(t);
  const files = TREATMENTS.map((name) => {
    const file = join(dir, `icon-${name}.svg`);
    writeFileSync(file, treatSvg(ICON, name));
    return file;
  });
  const sheet = buildSheet(files, { size: [144, 144], title: "Round 1" });
  assert.deepEqual(sheet.labels.map((l) => l.label), ["A", "B", "C", "D", "E", "F", "G"]);
  assert.match(sheet.html, /width="144" height="144"/);
  assert.match(sheet.html, /<b>A<\/b> icon-mono/);
  assert.match(sheet.svg, /id="c3-sdt-gradient"/);
  assert.doesNotMatch(sheet.svg, /\{\{/);
});

test("command line: init, check, treat, mockup, sheet", (t) => {
  const dir = tempDir(t);
  assert.equal(runNode(TOOL, ["init", join(dir, "design")]).status, 0);
  assert.deepEqual(readdirSync(join(dir, "design")).sort(), ["control-bar-a.svg", "icon-template.svg", "states.json"]);
  assert.equal(runNode(TOOL, ["init", join(dir, "design")]).status, 2, "refuses to overwrite");
  assert.equal(runNode(TOOL, ["check", join(dir, "design", "icon-template.svg")]).status, 0);
  writeFileSync(join(dir, "bad.svg"), "<svg><script/></svg>");
  assert.equal(runNode(TOOL, ["check", join(dir, "bad.svg")]).status, 1);
  assert.equal(runNode(TOOL, ["treat", join(dir, "design", "icon-template.svg"), "--treatment", "all", "--out", join(dir, "colour")]).status, 0);
  assert.equal(readdirSync(join(dir, "colour")).length, TREATMENTS.length - 1);
  const mock = runNode(TOOL, ["mockup", join(dir, "design", "control-bar-a.svg"), "--states", join(dir, "design", "states.json"), "--out", join(dir, "mock")]);
  assert.equal(mock.status, 0, mock.stderr);
  assert.equal(runNode(TOOL, ["sheet", "--size", "knob", "--columns", "3", "--out", join(dir, "sheet"), join(dir, "mock")]).status, 0);
  assert.ok(existsSync(join(dir, "sheet", "sheet.html")));
  // The sources were given as absolute paths; the committed file must not repeat them.
  const labels = JSON.parse(readFileSync(join(dir, "sheet", "labels.json"), "utf8"));
  assert.equal(labels.length, readdirSync(join(dir, "mock")).filter((name) => name.endsWith(".svg")).length);
  for (const { file } of labels) {
    assert.match(file, /^\.\.\/mock\/[^/\\]+\.svg$/);
    assert.ok(existsSync(join(dir, "sheet", file)), file);
  }
  assert.equal(runNode(TOOL, ["treat"]).status, 2);
  assert.equal(runNode(TOOL, ["nonsense"]).status, 2);
  assert.match(runNode(TOOL, ["--help"]).stdout, /never\s+downloads or installs anything/);
});

test("labels.json never names the home folder, even with sources and sheet far apart", (t) => {
  const dir = tempDir(t);
  const home = join(dir, "someone");
  for (const folder of [join(home, "icons"), join(home, "repo"), join(dir, "work")]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(home, "icons", "i.svg"), ICON);
  writeFileSync(join(dir, "work", "w.svg"), ICON);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const fileOf = (out, source) => {
    const result = runNode(TOOL, ["sheet", "--out", out, source], { env });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(readFileSync(join(out, "labels.json"), "utf8"))[0].file;
  };
  assert.equal(fileOf(join(home, "repo", "sheet"), join(home, "icons", "i.svg")), "../../icons/i.svg", "both under the home folder");
  assert.equal(fileOf(join(dir, "work", "sheet"), join(dir, "work", "w.svg")), "../w.svg", "both outside it");
  assert.equal(fileOf(join(dir, "work", "sheet"), join(home, "icons", "i.svg")), "i.svg", "the source under it");
  assert.equal(fileOf(join(home, "repo", "sheet"), join(dir, "work", "w.svg")), "w.svg", "the sheet under it");
});

test("the scripts contain no install or download commands", () => {
  for (const file of ["svg-tools.mjs", "check-plugin.mjs", "fake-streamdock.mjs", join("lib", "images.mjs")]) {
    const text = readFileSync(join(SCRIPTS, file), "utf8");
    assert.doesNotMatch(text, /npm install|npx |pip install|curl |wget |fetch\(|https?\.request|child_process.*exec\(/, file);
  }
});

test("without the renderer, PNG commands exit 3 and say how to proceed; the HTML sheet is still written", (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "i.svg"), ICON);
  // Run from the repository, whose node_modules holds the renderer: it must still not be loaded from there.
  const env = { ...process.env, SVG_TOOLS_RESVG_DIR: dir, XDG_CACHE_HOME: dir, LOCALAPPDATA: dir, HOME: dir, USERPROFILE: dir };
  const png = runNode(TOOL, ["png", "--out", join(dir, "i.png"), join(dir, "i.svg")], { cwd: ROOT, env });
  assert.equal(png.status, 3);
  assert.match(png.stderr, /Ask the user whether to install it/);
  const sheet = runNode(TOOL, ["sheet", "--png", "--out", join(dir, "sheet"), join(dir, "i.svg")], { cwd: ROOT, env });
  assert.equal(sheet.status, 3);
  assert.ok(existsSync(join(dir, "sheet", "sheet.html")));
});

test("a renderer of another version is not loaded", (t) => {
  const dir = tempDir(t);
  const fake = join(dir, "node_modules", "@resvg", "resvg-js");
  mkdirSync(fake, { recursive: true });
  writeFileSync(join(fake, "package.json"), JSON.stringify({ name: "@resvg/resvg-js", version: "9.9.9", main: "index.js" }));
  writeFileSync(join(fake, "index.js"), "module.exports = { evil: true };");
  const previous = process.env.SVG_TOOLS_RESVG_DIR;
  const cache = process.env.XDG_CACHE_HOME;
  process.env.SVG_TOOLS_RESVG_DIR = dir;
  process.env.XDG_CACHE_HOME = dir;
  try {
    assert.equal(loadResvg(), null);
  } finally {
    process.env.SVG_TOOLS_RESVG_DIR = previous;
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  }
});

test("monochrome icons are drawn white on the sheets and in PNGs", { skip: !hasResvg && "@resvg/resvg-js is not installed" }, (t) => {
  const resvg = loadResvg();
  const dir = tempDir(t);
  const file = join(dir, "icon.svg");
  writeFileSync(file, ICON);
  const bright = (pixels) => {
    let n = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 200 && pixels[i + 1] > 200 && pixels[i + 2] > 200 && pixels[i + 3] > 200) n++;
    return n;
  };
  const sheet = buildSheet([file], { size: [144, 144] });
  assert.ok(bright(new resvg.Resvg(sheet.svg).render().pixels) > 1000, "the icon shows on the black tile");
  assert.match(Buffer.from(/base64,([^"]+)"/.exec(sheet.html)[1], "base64").toString(), /color="#ffffff"/);
  const png = svgToPng(resvg, ICON, [144, 144]);
  writeFileSync(join(dir, "icon.png"), png);
  const rendered = new resvg.Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="144" height="144"><image width="144" height="144" href="data:image/png;base64,${png.toString("base64")}"/></svg>`).render();
  assert.ok(bright(rendered.pixels) > 1000, "the PNG icon is white");
});

test("PNG rendering at exact sizes", { skip: !hasResvg && "@resvg/resvg-js is not installed" }, (t) => {
  const resvg = loadResvg();
  const dir = tempDir(t);
  for (const [size, file] of [[[144, 144], "key.png"], [[176, 112], "knob.png"], [[72, 72], "icon.png"]]) {
    writeFileSync(join(dir, file), svgToPng(resvg, ICON, size));
    assert.deepEqual(pngFileSize(join(dir, file)), { width: size[0], height: size[1] });
  }
  writeFileSync(join(dir, "i.svg"), ICON);
  assert.equal(runNode(TOOL, ["png", "--size", "knob", "--out-dir", join(dir, "out"), join(dir, "i.svg")]).status, 0);
  assert.deepEqual(pngFileSize(join(dir, "out", "i.png")), { width: 176, height: 112 });
  assert.equal(runNode(TOOL, ["sheet", "--png", "--out", join(dir, "sheet"), join(dir, "i.svg")]).status, 0);
  assert.ok(pngFileSize(join(dir, "sheet", "sheet.png")).width > 144);
});

test("export: chosen SVGs become the manifest's images at its sizes; others keep their files", { skip: !hasResvg && "@resvg/resvg-js is not installed" }, (t) => {
  const dir = tempDir(t);
  const plugin = join(dir, "com.example.light.sdPlugin");
  mkdirSync(join(plugin, "static", "img"), { recursive: true });
  writeFileSync(join(plugin, "manifest.json"), readFileSync(join(SCRIPTS, "..", "assets", "manifest.json")));
  writeFileSync(join(plugin, "static", "img", "category.png"), "placeholder");
  const final = join(dir, "design", "final");
  mkdirSync(final, { recursive: true });
  for (const name of ["plugin", "icon-toggle", "key", "knob", "key-on"]) writeFileSync(join(final, `${name}.svg`), ICON);
  const dry = runNode(TOOL, ["export", "--dry-run", "--plugin-dir", plugin, final]);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /kept: static\/img\/category\.png/);
  assert.ok(!existsSync(join(plugin, "static", "img", "plugin.png")), "a dry run writes nothing");
  const result = runNode(TOOL, ["export", "--plugin-dir", plugin, final]);
  assert.equal(result.status, 0, result.stderr);
  const size = (name) => pngFileSize(join(plugin, "static", "img", name));
  assert.deepEqual(size("plugin.png"), { width: 144, height: 144 });
  assert.deepEqual(size("icon-toggle.png"), { width: 72, height: 72 });
  assert.deepEqual(size("key.png"), { width: 144, height: 144 });
  assert.deepEqual(size("knob.png"), { width: 176, height: 112 }, "the knob-only action's state image");
  assert.deepEqual(size("key-on.png"), { width: 144, height: 144 }, "a runtime picture that is not in the manifest");
  assert.equal(readFileSync(join(plugin, "static", "img", "category.png"), "utf8"), "placeholder");
  assert.equal(runNode(TOOL, ["export", "--plugin-dir", plugin, join(dir, "nowhere")]).status, 2);
});

test("gradient: currentColor set on the root svg is painted with the gradient too", () => {
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144" fill="none" stroke="currentColor" stroke-width="10"><path d="M20 72 H124"/></svg>';
  const svg = treatSvg(icon, "gradient");
  assert.match(svg, /<g [^>]*stroke="url\(#sdt-gradient\)"/);
  assert.doesNotMatch(svg, /currentColor/);
  assert.match(treatSvg(icon, "flat"), /<g [^>]*stroke="currentColor"/, "other treatments keep currentColor, set by the group's color");
});

test("the renderer lookup and the documented install folder agree, with and without XDG_CACHE_HOME", (t) => {
  const dir = tempDir(t);
  const env = { ...process.env, SVG_TOOLS_RESVG_DIR: "", XDG_CACHE_HOME: dir, LOCALAPPDATA: dir };
  const result = runNode(TOOL, ["renderer"], { env });
  assert.equal(result.status, 3);
  assert.ok(result.stderr.includes(join(dir, "mirabox-streamdock-plugin-skills", "resvg")), result.stderr);
  const step = readFileSync(join(SCRIPTS, "..", "steps", "03-icons.md"), "utf8");
  assert.match(step, /npm install --prefix "\$\{XDG_CACHE_HOME:-\$HOME\/\.cache\}\/mirabox-streamdock-plugin-skills\/resvg" --no-save --no-package-lock @resvg\/resvg-js@2\.6\.2/);
  // Installed exactly where the command puts it, the renderer is found.
  const pkg = join(dir, "mirabox-streamdock-plugin-skills", "resvg", "node_modules", "@resvg", "resvg-js");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "@resvg/resvg-js", version: "2.6.2", main: "index.js" }));
  writeFileSync(join(pkg, "index.js"), "module.exports = { Resvg: class {} };");
  assert.equal(runNode(TOOL, ["renderer"], { env }).status, 0);
});

test("export: an image used at several sizes is reported, and absent images are called missing", (t) => {
  const dir = tempDir(t);
  const plugin = join(dir, "com.example.reuse.sdPlugin");
  mkdirSync(plugin, { recursive: true });
  // As upstream templates do: one picture for the plugin icon, the category icon and an action icon.
  writeFileSync(join(plugin, "manifest.json"), JSON.stringify({
    Icon: "static/img/logo", CategoryIcon: "static/img/logo", Actions: [{ UUID: "com.example.reuse.a", Icon: "static/img/logo", States: [{ Image: "static/img/state" }] }],
  }));
  const final = join(dir, "final");
  mkdirSync(final);
  writeFileSync(join(final, "logo.svg"), ICON);
  const result = runNode(TOOL, ["export", "--dry-run", "--plugin-dir", plugin, final]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /warning: static\/img\/logo\.png is used at 144x144, 56x56, 72x72; export uses 144x144, the largest/);
  assert.match(result.stdout, /would write: .*logo\.png 144x144/);
  assert.match(result.stdout, /missing: static\/img\/state\.png \(no .*state\.svg, and no file yet\)/);
  assert.doesNotMatch(result.stdout, /kept: static\/img\/state\.png/);
  // Without the renderer nothing is written (exit 3), and the warning claims no export.
  const empty = tempDir(t);
  const bare = { ...process.env, SVG_TOOLS_RESVG_DIR: empty, XDG_CACHE_HOME: empty, LOCALAPPDATA: empty, HOME: empty, USERPROFILE: empty };
  const noRenderer = runNode(TOOL, ["export", "--plugin-dir", plugin, final], { env: bare });
  assert.equal(noRenderer.status, 3);
  assert.match(noRenderer.stdout, /export uses 144x144, the largest/);
  assert.doesNotMatch(noRenderer.stdout, /exported at|wrote:/);
  // Without a chosen SVG nothing is exported, and the warning does not claim a size.
  rmSync(join(final, "logo.svg"));
  const none = runNode(TOOL, ["export", "--dry-run", "--plugin-dir", plugin, final]);
  assert.equal(none.status, 0, none.stderr);
  assert.match(none.stdout, /warning: static\/img\/logo\.png is used at several sizes \(144x144, 56x56, 72x72\)/);
  assert.doesNotMatch(none.stdout, /exported at/);
  assert.match(runNode(TOOL, ["--help"]).stdout, /exported once, at the largest/);
});

test("sheet: a long title wraps instead of being clipped", (t) => {
  const dir = tempDir(t);
  const files = [0, 1, 2].map((i) => {
    const f = join(dir, `k${i}.svg`);
    writeFileSync(f, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 176 112"><rect width="176" height="112"/></svg>');
    return f;
  });
  const short = buildSheet(files, { size: [176, 112], columns: 3, title: "Round 1" });
  const long = buildSheet(files, { size: [176, 112], columns: 3, title: "Control bar round 1: browser, queue and heatmap layouts" });
  const height = (svg) => Number(/height="(\d+)"/.exec(svg)[1]);
  assert.ok(height(long.svg) > height(short.svg), "the wrapped title takes a second line");
  assert.ok(long.titleLines.every((line) => line.length * 18 <= 3 * 208 - 32), long.titleLines.join(" | "));
  assert.equal(long.titleLines.join(" "), "Control bar round 1: browser, queue and heatmap layouts");
});

test("mockup: themes can switch flagged sections, and the hint names the key size for key-face templates", (t) => {
  const template = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144">{{#glow}}<g id="glow"/>{{/glow}}<text fill="{{caption}}">{{label}}</text></svg>';
  const states = { themes: { mono: { fg: "#fff", caption: "#999" }, neon: { fg: "#0ff", caption: "#f0f", flags: { glow: true } } }, states: [{ name: "normal", values: { label: "A" } }] };
  const { mockups } = makeMockups(template, states, "key-a");
  assert.doesNotMatch(mockups[0].svg, /id="glow"/);
  assert.match(mockups[1].svg, /id="glow"/);
  assert.match(mockups[1].svg, /fill="#f0f"/);
  const dir = tempDir(t);
  writeFileSync(join(dir, "key-a.svg"), template);
  writeFileSync(join(dir, "states.json"), JSON.stringify(states));
  const result = runNode(join(SCRIPTS, "svg-tools.mjs"), ["mockup", join(dir, "key-a.svg"), "--states", join(dir, "states.json"), "--out", join(dir, "out")]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /sheet --size key --columns 2/);
});

test("sheet: titles fit narrow sheets too", (t) => {
  const dir = tempDir(t);
  const file = join(dir, "i.svg");
  writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><rect width="72" height="72"/></svg>');
  const sheet = buildSheet([file], { size: [72, 72], columns: 1, title: "Icons round 1" });
  const room = 72 + 32 - 32;
  assert.ok(sheet.titleLines.every((line) => line.length * 18 <= room), sheet.titleLines.join(" | "));
  assert.equal(sheet.titleLines.join("").replace(/ /g, ""), "Iconsround1");
});

// A stand-in for Chrome: records its arguments, checks the page it was given, and writes a PNG of the window's size
// (or of twice the size, a fully transparent one, or none at all, to test the checks; "stuck" leaves a folder in its
// profile that cannot be deleted). A script cannot stand in for an .exe on Windows.
function fakeBrowser(dir, mode = "ok") {
  const file = join(dir, `fake-browser-${mode}.mjs`);
  const images = pathToFileURL(join(SCRIPTS, "lib", "images.mjs")).href;
  writeFileSync(
    file,
    `#!/usr/bin/env node
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { solidPng } from ${JSON.stringify(images)};
const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(name + "="))?.slice(name.length + 1);
appendFileSync(join(dirname(fileURLToPath(import.meta.url)), "calls.jsonl"), JSON.stringify(args) + "\\n");
const page = fileURLToPath(args.at(-1));
const src = /<img src="([^"]+)"/.exec(readFileSync(page, "utf8"))[1];
if (!existsSync(join(dirname(page), src))) process.exit(5);
const [w, h] = flag("--window-size").split(",").map(Number);
const mode = ${JSON.stringify(mode)};
if (mode === "none") process.exit(0);
const k = mode === "scaled" ? 2 : 1;
writeFileSync(flag("--screenshot"), solidPng(w * k, h * k, mode === "blank" ? [255, 255, 255, 0] : [255, 255, 255, 255]));
if (mode === "stuck") {
  const locked = join(flag("--user-data-dir"), "locked");
  mkdirSync(locked, { recursive: true });
  writeFileSync(join(locked, "held"), "");
  chmodSync(locked, 0o500);
}
`,
  );
  chmodSync(file, 0o755);
  return file;
}

const noBrowserScript = process.platform === "win32" && "a script cannot stand in for the browser on Windows";

function bareEnv(dir) {
  return { ...process.env, SVG_TOOLS_RESVG_DIR: dir, XDG_CACHE_HOME: dir, LOCALAPPDATA: dir, HOME: dir, USERPROFILE: dir, TMPDIR: dir };
}

test("--browser: export renders each chosen icon in a headless browser at the manifest's sizes, then cleans up", { skip: noBrowserScript }, (t) => {
  const dir = tempDir(t);
  const browser = fakeBrowser(dir);
  const plugin = join(dir, "com.example.light.sdPlugin");
  mkdirSync(join(plugin, "static", "img"), { recursive: true });
  writeFileSync(join(plugin, "manifest.json"), readFileSync(join(SCRIPTS, "..", "assets", "manifest.json")));
  const final = join(dir, "final");
  mkdirSync(final);
  for (const name of ["plugin", "icon-toggle", "knob"]) writeFileSync(join(final, `${name}.svg`), ICON);
  const tmp = join(dir, "tmp");
  mkdirSync(tmp);
  const result = runNode(TOOL, ["export", "--browser", browser, "--plugin-dir", plugin, final], { env: { ...bareEnv(dir), TMPDIR: tmp } });
  assert.equal(result.status, 0, result.stderr);
  const size = (name) => pngFileSize(join(plugin, "static", "img", name));
  assert.deepEqual(size("plugin.png"), { width: 144, height: 144 });
  assert.deepEqual(size("icon-toggle.png"), { width: 72, height: 72 });
  assert.deepEqual(size("knob.png"), { width: 176, height: 112 });
  const calls = readFileSync(join(dir, "calls.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(calls.length, 3);
  for (const args of calls) {
    for (const flag of ["--headless=new", "--default-background-color=00000000", "--force-device-scale-factor=1", "--hide-scrollbars", "--disable-background-networking", "--disable-component-update", "--no-first-run"]) {
      assert.ok(args.includes(flag), `${flag} in ${args.join(" ")}`);
    }
  }
  const profiles = calls.map((args) => args.find((a) => a.startsWith("--user-data-dir=")));
  assert.equal(new Set(profiles).size, 3, "a profile of its own for every run");
  assert.deepEqual(readdirSync(tmp), [], "the temporary work folder is removed");
  // A work folder given with --work is kept, and only what the run made inside it is removed.
  const work = join(dir, "work");
  mkdirSync(work);
  writeFileSync(join(work, "keep.txt"), "mine");
  const again = runNode(TOOL, ["export", "--browser", browser, "--work", work, "--plugin-dir", plugin, final], { env: bareEnv(dir) });
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(readdirSync(work), ["keep.txt"]);
});

test("--browser: a picture of the wrong size, no picture or no browser fails", { skip: noBrowserScript }, (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "i.svg"), ICON);
  const work = join(dir, "work");
  for (const [mode, message] of [["scaled", /288x288.*not 144x144/], ["none", /wrote no screenshot/], ["blank", /fully transparent/]]) {
    const result = runNode(TOOL, ["png", "--browser", fakeBrowser(dir, mode), "--work", work, "--out", join(dir, `${mode}.png`), join(dir, "i.svg")], { env: bareEnv(dir) });
    assert.equal(result.status, 1, `${mode}: ${result.stderr}`);
    assert.match(result.stderr, message);
    assert.ok(!existsSync(join(dir, `${mode}.png`)), "nothing written");
    assert.deepEqual(readdirSync(work), [], "nothing left in the work folder");
  }
  const missing = runNode(TOOL, ["png", "--browser", join(dir, "no-such-browser"), "--out", join(dir, "x.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /--browser/);
  // The options are checked before anything else, also on a dry run.
  const plugin = join(dir, "com.example.light.sdPlugin");
  mkdirSync(plugin);
  writeFileSync(join(plugin, "manifest.json"), readFileSync(join(SCRIPTS, "..", "assets", "manifest.json")));
  const final = join(dir, "final");
  mkdirSync(final);
  writeFileSync(join(final, "plugin.svg"), ICON);
  const dry = runNode(TOOL, ["export", "--dry-run", "--browser", join(dir, "no-such-browser"), "--plugin-dir", plugin, final], { env: bareEnv(dir) });
  assert.equal(dry.status, 2, dry.stdout);
  const lone = runNode(TOOL, ["export", "--dry-run", "--work", work, "--plugin-dir", plugin, final], { env: bareEnv(dir) });
  assert.equal(lone.status, 2);
  assert.match(lone.stderr, /--work goes with --browser/);
  const folder = runNode(TOOL, ["png", "--browser", dir, "--out", join(dir, "x.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(folder.status, 2);
  assert.match(folder.stderr, /is a folder/);
  const fileWork = runNode(TOOL, ["png", "--browser", fakeBrowser(dir), "--work", join(dir, "i.svg"), "--out", join(dir, "x.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(fileWork.status, 2);
  assert.match(fileWork.stderr, /--work .* is a file/);
});

test("--browser: a macOS app bundle is resolved to the program its Info.plist names", { skip: noBrowserScript }, (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "i.svg"), ICON);
  const contents = join(dir, "Fake Browser.app", "Contents");
  const inside = join(contents, "MacOS");
  mkdirSync(inside, { recursive: true });
  // A shell wrapper, so the program needs no file name extension for Node.js to load it.
  writeFileSync(join(inside, "Fake Browser"), `#!/bin/sh\nexec "${process.execPath}" "${fakeBrowser(dir)}" "$@"\n`);
  chmodSync(join(inside, "Fake Browser"), 0o755);
  writeFileSync(join(inside, "helper"), "not the browser");
  writeFileSync(
    join(contents, "Info.plist"),
    '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>\n<key>CFBundleExecutable</key>\n<string>Fake Browser</string>\n</dict></plist>\n',
  );
  const result = runNode(TOOL, ["png", "--browser", join(dir, "Fake Browser.app"), "--out", join(dir, "i.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(pngFileSize(join(dir, "i.png")), { width: 144, height: 144 });
});

test("--browser: a folder that cannot be removed is a warning, not a failure", { skip: noBrowserScript }, (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "i.svg"), ICON);
  const work = join(dir, "work");
  const unlock = (folder) => {
    chmodSync(folder, 0o700);
    for (const entry of readdirSync(folder, { withFileTypes: true })) if (entry.isDirectory()) unlock(join(folder, entry.name));
  };
  try {
    const result = runNode(TOOL, ["png", "--browser", fakeBrowser(dir, "stuck"), "--work", work, "--out", join(dir, "i.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(pngFileSize(join(dir, "i.png")), { width: 144, height: 144 });
    const left = readdirSync(work);
    if (left.length > 0) assert.match(result.stderr, /could not remove/, "a folder left behind is named"); // as root everything can be removed
  } finally {
    if (existsSync(work)) unlock(work); // so the test's own clean-up can remove what is left
  }
});

test("--browser: png and sheet --png use it too, at their exact sizes", { skip: noBrowserScript }, (t) => {
  const dir = tempDir(t);
  const browser = fakeBrowser(dir);
  writeFileSync(join(dir, "i.svg"), ICON);
  const png = runNode(TOOL, ["png", "--browser", browser, "--size", "knob", "--out", join(dir, "i.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(png.status, 0, png.stderr);
  assert.deepEqual(pngFileSize(join(dir, "i.png")), { width: 176, height: 112 });
  const sheet = runNode(TOOL, ["sheet", "--png", "--browser", browser, "--title", "Round 1", "--out", join(dir, "sheet"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(sheet.status, 0, sheet.stderr);
  const svg = readFileSync(join(dir, "sheet", "sheet.svg"), "utf8");
  const [, width, height] = /<svg[^>]* width="(\d+)" height="(\d+)"/.exec(svg);
  assert.deepEqual(pngFileSize(join(dir, "sheet", "sheet.png")), { width: Number(width), height: Number(height) });
});

test("--browser: a Windows browser started from WSL needs --work on a Windows drive", { skip: process.platform !== "linux" && "WSL runs Linux" }, (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "i.svg"), ICON);
  const exe = join(dir, "chrome.exe");
  writeFileSync(exe, "");
  const noWork = runNode(TOOL, ["png", "--browser", exe, "--out", join(dir, "i.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(noWork.status, 2);
  assert.match(noWork.stderr, /--work/);
  // A Windows program behind a link without .exe in its name is recognised by its "MZ" header.
  writeFileSync(join(dir, "browser-program"), "MZ");
  symlinkSync(join(dir, "browser-program"), join(dir, "chrome"));
  const linked = runNode(TOOL, ["png", "--browser", join(dir, "chrome"), "--out", join(dir, "i.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
  assert.equal(linked.status, 2);
  assert.match(linked.stderr, /--work/);
  // A Linux folder is not on a Windows drive (inside WSL wslpath says so; elsewhere there is no wslpath at all), and
  // the rejected folder is not created.
  if (!dir.startsWith("/mnt/")) {
    const work = join(dir, "work");
    const linuxWork = runNode(TOOL, ["png", "--browser", exe, "--work", work, "--out", join(dir, "i.png"), join(dir, "i.svg")], { env: bareEnv(dir) });
    assert.equal(linuxWork.status, 2);
    assert.match(linuxWork.stderr, /Windows drive|wslpath/);
    assert.ok(!existsSync(work), "the rejected work folder is not created");
  }
  assert.ok(!existsSync(join(dir, "i.png")));
});

/** An 8-bit RGBA PNG whose rows use the given filter types in turn (0 none, 1 Sub, 2 Up, 3 Average, 4 Paeth). */
function filteredPng(width, height, pixel, filters) {
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  const stride = width * 4;
  let previous = Buffer.alloc(stride);
  const rows = [];
  for (let y = 0; y < height; y++) {
    const line = Buffer.alloc(stride);
    for (let x = 0; x < width; x++) line.set(pixel(x, y), x * 4);
    const filter = filters[y % filters.length];
    const out = Buffer.alloc(stride + 1);
    out[0] = filter;
    for (let i = 0; i < stride; i++) {
      const [left, up, corner] = [i >= 4 ? line[i - 4] : 0, previous[i], i >= 4 ? previous[i - 4] : 0];
      const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter];
      out[i + 1] = (line[i] - predicted) & 0xff;
    }
    rows.push(out);
    previous = line;
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typed));
    return Buffer.concat([length, typed, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

test("pngAllTransparent reads PNGs written with every filter type", () => {
  const [width, height] = [7, 6];
  // Colours vary everywhere, so every filter has something to predict; alpha is 0 except where `drawn` says.
  const picture = (drawn) => (x, y) => [(x * 37 + y * 11) & 0xff, (x * 5 + y * 101) & 0xff, (x * y * 13) & 0xff, drawn(x, y) ? 1 : 0];
  for (const filters of [[0], [1], [2], [3], [4], [4, 3, 2, 1, 0]]) {
    const blank = filteredPng(width, height, picture(() => false), filters);
    assert.equal(pngSize(blank)?.width, width);
    assert.equal(pngAllTransparent(blank), true, `blank, filters ${filters}`);
    const lastPixel = filteredPng(width, height, picture((x, y) => x === width - 1 && y === height - 1), filters);
    assert.equal(pngAllTransparent(lastPixel), false, `one pixel in the last place, filters ${filters}`);
  }
});

test("pngAllTransparent tells a blank picture from a drawn one", (t) => {
  assert.equal(pngAllTransparent(solidPng(5, 3, [255, 255, 255, 0])), true);
  assert.equal(pngAllTransparent(solidPng(5, 3, [0, 0, 0, 1])), false);
  assert.equal(pngAllTransparent(Buffer.from("not a png")), null);
  if (!hasResvg) return t.skip("@resvg/resvg-js is not installed");
  // The renderer's own PNGs: an empty drawing is blank, the icon is not.
  const resvg = loadResvg();
  assert.equal(pngAllTransparent(svgToPng(resvg, ICON, [144, 144])), false);
  assert.equal(pngAllTransparent(svgToPng(resvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144"></svg>', [144, 144])), true);
});

test("treat --name sets the base of the output file names", (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "rounded-plug-on.svg"), ICON);
  const result = runNode(TOOL, ["treat", join(dir, "rounded-plug-on.svg"), "--treatment", "flat,off", "--name", "key-on", "--out", join(dir, "out")]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(join(dir, "out")).sort(), ["key-on-flat.svg", "key-on-off.svg"]);
  const bad = runNode(TOOL, ["treat", join(dir, "rounded-plug-on.svg"), "--name", "../escape", "--out", join(dir, "out")]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--name/);
});

// On CI the runners' Chrome renders for real, so the browser path is tried on Windows (Node.js for Windows) and macOS
// (an app bundle) too. Not run on developer machines: it would start the developer's browser.
const REAL_BROWSERS = {
  win32: ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"],
  darwin: ["/Applications/Google Chrome.app"],
  linux: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable"],
};
const realBrowser = (REAL_BROWSERS[process.platform] ?? []).find((path) => existsSync(path));

test("--browser with a real Chrome (CI only)", { skip: !process.env.CI && "CI only" }, (t) => {
  // GitHub's runner images have Chrome at the usual path: a missing one fails rather than skipping the coverage.
  if (!realBrowser) {
    if (process.env.GITHUB_ACTIONS) assert.fail(`no Chrome at ${(REAL_BROWSERS[process.platform] ?? []).join(" or ")}`);
    return t.skip("no Chrome at the usual path");
  }
  const dir = tempDir(t);
  writeFileSync(join(dir, "i.svg"), ICON);
  // The system's temporary folder, not the test's: on macOS Chrome's lock socket must fit a 103-character path.
  const env = { ...bareEnv(dir), TMPDIR: process.env.TMPDIR };
  const good = runNode(TOOL, ["png", "--browser", realBrowser, "--size", "knob", "--out", join(dir, "i.png"), join(dir, "i.svg")], { env, timeout: 240_000 });
  assert.equal(good.status, 0, good.stderr);
  const png = readFileSync(join(dir, "i.png"));
  assert.deepEqual(pngSize(png), { width: 176, height: 112 });
  assert.equal(pngAllTransparent(png), false);
  writeFileSync(join(dir, "bad.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144"><title>a & b</title><path d="M0 72H144" stroke="currentColor"/></svg>');
  const bad = runNode(TOOL, ["png", "--browser", realBrowser, "--out", join(dir, "bad.png"), join(dir, "bad.svg")], { env, timeout: 240_000 });
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stderr, /blank/);
});
