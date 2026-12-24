#!/usr/bin/env node
// SVG design helpers for MiraBox Stream Dock plugins: lint icons, make colour treatments and control-bar
// mockups, build preview sheets (HTML and SVG, PNG with the optional renderer) and render PNGs.
// Node.js 24+, standard library only. PNG output needs the optional @resvg/resvg-js, or a Chrome, Chromium or Edge
// already installed (--browser, run headless with its background networking off on local pages only); this script
// never downloads or installs anything and makes no network requests itself.

import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pngAllTransparent, pngSize } from "./lib/images.mjs";

const RESVG_PACKAGE = "@resvg/resvg-js";
const RESVG_VERSION = "2.6.2";

const HELP = `Usage: node svg-tools.mjs <command> [options]

Commands:
  init <dir> [--force]
      Write starting files into <dir>: icon-template.svg (a monochrome 144x144 icon), control-bar-a.svg (a 176x112
      control-bar layout with {{placeholders}}) and states.json (sample states and themes for mockup).
  check <files or folders...> [--json] [--allow-colour]
      Lint SVG icons. Errors: no viewBox or xmlns; script, style, foreignObject, raster images, external
      references. Warnings: colours other than currentColor (unless --allow-colour), strokes under 6 px at
      144 px, a viewBox other than 0 0 144 144, filters, text. Margins and looks need your own eyes.
  treat <icon.svg> --treatment <name|all> --out <dir> [--accent #hex] [--accent2 #hex] [--size key|knob|WxH]
        [--name base]
      Colour treatments of a monochrome icon: mono, flat, duotone, gradient, pastel, neon, off ("all" = every
      one but off). Parts with class="accent" take the second colour. Writes <base>-<treatment>.svg; the base is
      the icon's file name unless --name gives another.
  mockup <template.svg> --states <states.json> --out <dir>
      Fill a control-bar (176x112) or key-face (144x144) template's {{placeholders}} for every theme and state
      in the states file. Values are inserted as text (XML-escaped); {{#flag}}...{{/flag}} sections switch on
      per state ("flags") or per theme (a theme's "flags").
  sheet <files or folders...> --out <dir> [--size key|knob|WxH] [--columns n] [--title text] [--png]
        [--browser path [--work dir]]
      Preview sheet: sheet.html (any browser) and sheet.svg, plus sheet.png with --png. Cells are labelled
      A, B, C... with the file name, in file-name order; labels.json maps letters to files (paths relative to
      labels.json, or only the name of a file far from it, so a committed sheet does not name your home folder).
  export --plugin-dir <folder>.sdPlugin <design/final> [--color #hex] [--dry-run] [--browser path [--work dir]]
      Render the chosen SVGs into the plugin folder: <name>.svg becomes the manifest image named <name> (plugin
      icon 144x144, category icon 56x56, action icons 72x72, state images 144x144, or 176x112 for knob-only
      actions); other SVGs become static/img/<name>.png (176x112 when the name starts with "knob", else 144x144).
      Manifest images without an SVG keep their current file. An image the manifest uses at several sizes (one
      logo as plugin, category and action icon) is exported once, at the largest, with a warning: give each use
      its own file.
  png <files...> (--out <file.png> | --out-dir <dir>) [--size key|knob|WxH | --width w --height h] [--color #hex]
        [--browser path [--work dir]]
      Render SVG to PNG at an exact size. currentColor is drawn white (or --color) unless the SVG sets color.
  renderer
      Say whether the optional PNG renderer is available.

Sizes: key = 144x144 (key face, state images, plugin icon), knob = 176x112 (one N4 Pro control-bar segment).

PNG output (png, sheet --png, export) needs the npm package ${RESVG_PACKAGE} at version ${RESVG_VERSION}. This script
never downloads or installs anything: it loads that exact version only from the folder in SVG_TOOLS_RESVG_DIR or from
${defaultCacheDir()} (each holding node_modules). Everything else works without it.

--browser <path> renders the PNGs with an installed Chrome, Chromium or Edge in headless mode instead (a macOS .app
bundle is resolved to its program): each picture is a local page of exactly its size on a transparent background,
shot with a throwaway profile and the browser's background networking off, then checked for its size and for not
being blank. The pages are written to a new folder inside --work (default: the system's temporary folder) and
removed afterwards. From WSL, a Windows browser needs --work on a Windows drive (/mnt/c/...); a snap browser needs
--work in a folder of your home whose name does not start with a dot.

Exit codes: 0 ok, 1 problems found, 2 usage error, 3 PNG renderer missing.`;

class UsageError extends Error {}

// ---------------------------------------------------------------------------------------------------------
// Arguments

function parseOptions(args, spec) {
  const options = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith("--")) {
      options._.push(arg);
      continue;
    }
    const name = arg.slice(2);
    if (!(name in spec)) throw new UsageError(`unknown option ${arg}`);
    if (spec[name] === "flag") options[name] = true;
    else {
      if (i + 1 >= args.length) throw new UsageError(`${arg} needs a value`);
      options[name] = args[++i];
    }
  }
  return options;
}

function parseSize(value, fallback) {
  if (value === undefined) return fallback;
  if (value === "key") return [144, 144];
  if (value === "knob") return [176, 112];
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) throw new UsageError(`size must be key, knob or WxH (for example 72x72), got ${value}`);
  return [Number(match[1]), Number(match[2])];
}

function svgFiles(paths) {
  const files = [];
  for (const p of paths) {
    if (!existsSync(p)) throw new UsageError(`${p} does not exist`);
    if (statSync(p).isDirectory()) {
      const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (extname(entry.name).toLowerCase() === ".svg") files.push(full);
        }
      };
      walk(p);
    } else files.push(p);
  }
  if (files.length === 0) throw new UsageError("no SVG files given");
  return files;
}

// ---------------------------------------------------------------------------------------------------------
// Minimal SVG handling (regular expressions on well-formed, hand-written SVG; not a general XML parser)

/** {attrs, attrText, inner, viewBox: [x, y, w, h] | null} of an SVG document. */
export function parseSvg(text) {
  const open = /<svg\b([^>]*)>/i.exec(text);
  const close = text.lastIndexOf("</svg>");
  if (!open || close < 0) return null;
  const attrText = open[1].replace(/\/$/, "");
  const attrs = {};
  for (const m of attrText.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[m[1]] = m[3] ?? m[4];
  const inner = text.slice(open.index + open[0].length, close);
  const numbers = attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  const viewBox = numbers?.length === 4 && numbers.every(Number.isFinite) ? numbers : null;
  return { attrs, attrText, inner, viewBox };
}

function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Give every id in an SVG fragment a prefix, with its references, so fragments can share one document. */
function prefixIds(fragment, prefix) {
  return fragment
    .replace(/\bid\s*=\s*"([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/url\(\s*#([^)\s]+)\s*\)/g, (_, id) => `url(#${prefix}${id})`)
    .replace(/((?:xlink:)?href)\s*=\s*"#([^"]+)"/g, (_, attr, id) => `${attr}="#${prefix}${id}"`);
}

/** Attributes of the root svg element worth keeping when the document is nested (presentation, not layout). */
function presentationAttrs(attrs, extraSkip = []) {
  const skip = new Set(["xmlns", "xmlns:xlink", "width", "height", "viewBox", "x", "y", "version", "id", "class", "style", ...extraSkip]);
  return Object.entries(attrs)
    .filter(([k]) => !skip.has(k))
    .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
    .join("");
}

/** A colour attribute for a nested icon: white unless the icon sets its own, so monochrome icons show on black. */
function defaultColour(attrs, colour = "#ffffff") {
  return attrs.color ? "" : ` color="${colour}"`;
}

/** The SVG text with color="..." on its root when it has none (for <img> previews of monochrome icons). */
function withRootColour(text, colour = "#ffffff") {
  return text.replace(/<svg\b([^>]*)>/i, (whole, attrs) => (/\scolor\s*=/.test(attrs) ? whole : `<svg${attrs} color="${colour}">`));
}

// ---------------------------------------------------------------------------------------------------------
// init: starting files for the design steps

const ICON_TEMPLATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144" width="144" height="144">
  <!-- Icon template: one colour only (currentColor); parts that may take a second colour carry class="accent"
       and set their own stroke or fill. Keep 12 px of margin and strokes of at least 6 px; no text, style,
       script, filters or raster images. -->
  <g fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round">
    <path d="M46 46 A38 38 0 1 0 98 46"/>
    <path class="accent" stroke="currentColor" d="M72 24 V70"/>
  </g>
</svg>
`;

const FONT_FAMILY = "Segoe UI, Helvetica, Arial, DejaVu Sans, sans-serif";

const CONTROL_BAR_TEMPLATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 176 112" width="176" height="112">
  <!-- Control-bar layout A: one N4 Pro knob segment, 176x112. "svg-tools.mjs mockup" fills it: a placeholder in
       double braces inserts a value from the states file; a block between "#flag" and "/flag" markers is kept when
       the state's flag is true, between "^flag" and "/flag" when it is false. Colours come from the theme (fg, dim,
       accent, bg); tone is the theme colour of the state's tone and valueColor the colour of the value. -->
  <rect width="176" height="112" fill="{{bg}}"/>
  <text x="18" y="33" font-family="${FONT_FAMILY}" font-size="15" fill="{{fg}}">{{label}}</text>
  {{#charging}}<path d="M86 21 L80 31 H85 L83 39 L91 28 H86 Z" fill="{{tone}}"/>{{/charging}}
  <rect x="95" y="23" width="26" height="13" rx="3" fill="none" stroke="{{tone}}" stroke-width="2"/>
  <rect x="122" y="27" width="2.5" height="5" fill="{{tone}}"/>
  <rect x="97.5" y="25.5" width="{{gauge}}" height="8" rx="1.5" fill="{{tone}}"/>
  <text x="160" y="35" text-anchor="end" font-family="${FONT_FAMILY}" font-size="14" fill="{{fg}}">{{percent}}</text>
  <text x="17" y="76" font-family="${FONT_FAMILY}" font-size="30" fill="{{valueColor}}">{{value}}</text>
  <text x="160" y="60" text-anchor="end" font-family="${FONT_FAMILY}" font-size="12" fill="{{tone}}">{{caption}}</text>
  <text x="160" y="76" text-anchor="end" font-family="${FONT_FAMILY}" font-size="13" fill="{{fg}}">{{unit}}</text>
  {{#pending}}<circle cx="164" cy="44" r="3" fill="{{accent}}"/>{{/pending}}
  <rect x="18" y="90" width="140" height="6" rx="3" fill="{{dim}}"/>
  <rect x="18" y="90" width="{{level}}" height="6" rx="3" fill="{{accent}}"/>
</svg>
`;

const STATES_TEMPLATE = {
  description:
    "States and themes for svg-tools.mjs mockup. Replace the sample values with the real service's. Theme keys are colours; a state's tone picks the colour of status parts, valueTone the colour of the value, flags switch template blocks. In control-bar-a.svg, gauge is the battery fill width in pixels (0 to 21) and level the bar width in pixels (0 to 140), not percentages.",
  themes: {
    mono: {
      bg: "#000000", fg: "#ffffff", dim: "#3c3c3c", accent: "#ffffff", value: "#ffffff", normal: "#ffffff", low: "#ffffff",
      critical: "#ffffff", charging: "#ffffff", muted: "#ffffff", offline: "#5a5a5a", pending: "#ffffff", error: "#ffffff", faded: "#5a5a5a",
    },
    status: {
      bg: "#000000", fg: "#ffffff", dim: "#3c3c3c", accent: "#60a5fa", value: "#ffffff", normal: "#ffffff", low: "#f5a623",
      critical: "#ef4444", charging: "#34d399", muted: "#ef4444", offline: "#5a5a5a", pending: "#60a5fa", error: "#f5a623", faded: "#5a5a5a",
    },
    accent: {
      bg: "#000000", fg: "#ffffff", dim: "#1f3b2f", accent: "#34d399", value: "#34d399", normal: "#34d399", low: "#f5a623",
      critical: "#ef4444", charging: "#34d399", muted: "#ef4444", offline: "#5a5a5a", pending: "#34d399", error: "#f5a623", faded: "#5a5a5a",
    },
  },
  states: [
    { name: "normal", tone: "normal", values: { label: "HS80", percent: "62%", gauge: 13, value: "40", unit: "%", caption: "VOLUME", level: 56 } },
    { name: "low", tone: "low", values: { label: "HS80", percent: "15%", gauge: 3, value: "40", unit: "%", caption: "VOLUME", level: 56 } },
    { name: "critical", tone: "critical", values: { label: "HS80", percent: "4%", gauge: 1, value: "40", unit: "%", caption: "VOLUME", level: 56 } },
    { name: "charging", tone: "charging", flags: { charging: true }, values: { label: "HS80", percent: "48%", gauge: 10, value: "40", unit: "%", caption: "VOLUME", level: 56 } },
    { name: "muted", tone: "muted", valueTone: "faded", values: { label: "HS80", percent: "62%", gauge: 13, value: "40", unit: "%", caption: "MUTED", level: 56 } },
    { name: "offline", tone: "offline", valueTone: "faded", values: { label: "HS80", percent: "--", gauge: 0, value: "--", unit: "%", caption: "OFFLINE", level: 0 } },
    { name: "pending", tone: "pending", flags: { pending: true }, values: { label: "HS80", percent: "62%", gauge: 13, value: "44", unit: "%", caption: "VOLUME", level: 62 } },
    { name: "setup", tone: "error", valueTone: "faded", values: { label: "Headset", percent: "--", gauge: 0, value: "--", unit: "", caption: "SET UP", level: 0 } },
  ],
};

export const INIT_FILES = {
  "icon-template.svg": ICON_TEMPLATE,
  "control-bar-a.svg": CONTROL_BAR_TEMPLATE,
  "states.json": `${JSON.stringify(STATES_TEMPLATE, null, 2)}\n`,
};

function commandInit(args) {
  const options = parseOptions(args, { force: "flag" });
  if (options._.length !== 1) throw new UsageError("init takes one folder");
  const dir = options._[0];
  const existing = Object.keys(INIT_FILES).filter((name) => existsSync(join(dir, name)));
  if (existing.length && !options.force) throw new UsageError(`${existing.join(", ")} already exist in ${dir}; pass --force to overwrite`);
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(INIT_FILES)) {
    writeFileSync(join(dir, name), content);
    console.log(join(dir, name));
  }
  return 0;
}

// ---------------------------------------------------------------------------------------------------------
// check

const COLOUR_ATTR = /\b(fill|stroke|stop-color|flood-color|color)\s*=\s*"([^"]*)"/gi;
const NEUTRAL = new Set(["currentcolor", "none", "transparent", "inherit"]);

/** Lint one SVG text. Returns {errors: [], warnings: []}. */
export function lintSvg(text, { allowColour = false } = {}) {
  const errors = [];
  const warnings = [];
  const svg = parseSvg(text);
  if (!svg) return { errors: ["no <svg> ... </svg> root element"], warnings };
  if (svg.attrs.xmlns !== "http://www.w3.org/2000/svg") errors.push('the root needs xmlns="http://www.w3.org/2000/svg"');
  if (!svg.viewBox) errors.push('the root needs a viewBox, for example viewBox="0 0 144 144"');
  const forbidden = [
    [/<script\b/i, "<script> is not allowed"],
    [/<foreignObject\b/i, "<foreignObject> is not allowed"],
    [/<image\b/i, "<image> (raster or external pictures) is not allowed; draw with shapes"],
    [/<style\b/i, "<style> is not allowed; use attributes (SVG Tiny has no CSS)"],
    [/\son\w+\s*=/i, "event handler attributes (onclick, onload, ...) are not allowed"],
    [/(?:xlink:)?href\s*=\s*"(?!#)[^"]*"/i, "references to other files or URLs are not allowed; only #id references"],
    [/<!ENTITY\b/i, "entity declarations are not allowed"],
  ];
  for (const [pattern, message] of forbidden) if (pattern.test(text)) errors.push(message);
  if (/<filter\b|\sfilter\s*=/i.test(text)) warnings.push("filters are not SVG Tiny: fine for PNG rendering, not for SVG sent to the device");
  if (/<text\b/i.test(text)) warnings.push("<text> depends on the fonts installed; convert icon text to paths");
  if (!allowColour) {
    const colours = new Set();
    for (const m of text.matchAll(COLOUR_ATTR)) {
      const value = m[2].trim().toLowerCase();
      if (!NEUTRAL.has(value) && !value.startsWith("url(")) colours.add(m[2]);
    }
    if (colours.size) warnings.push(`colours other than currentColor: ${[...colours].join(", ")} (monochrome icons use currentColor; pass --allow-colour for coloured artwork)`);
  }
  for (const m of text.matchAll(/<([a-zA-Z][\w:-]*)(\s[^<>]*?\bclass\s*=\s*"[^"]*\baccent\b[^"]*"[^<>]*?)\/?>/g)) {
    if (!/\s(fill|stroke)\s*=/.test(m[2])) {
      warnings.push(`<${m[1]} class="accent"> sets no fill or stroke of its own; give it stroke="currentColor" or fill="currentColor" so treatments can colour it`);
    }
  }
  if (svg.viewBox) {
    const scale = 144 / svg.viewBox[2];
    const thin = [...text.matchAll(/stroke-width\s*=\s*"([\d.]+)"/g)].map((m) => Number(m[1]) * scale).filter((w) => w < 6);
    if (thin.length) warnings.push(`strokes thinner than 6 px at 144 px (${thin.map((w) => w.toFixed(1)).join(", ")}) get faint at the 72 px list size`);
    if (svg.viewBox.join(" ") !== "0 0 144 144" && !allowColour) warnings.push(`viewBox is "${svg.viewBox.join(" ")}"; icons are drawn on "0 0 144 144"`);
  }
  return { errors, warnings };
}

function commandCheck(args) {
  const options = parseOptions(args, { json: "flag", "allow-colour": "flag" });
  const files = svgFiles(options._);
  const results = files.map((file) => ({ file, ...lintSvg(readFileSync(file, "utf8"), { allowColour: options["allow-colour"] }) }));
  const errorCount = results.reduce((n, r) => n + r.errors.length, 0);
  if (options.json) console.log(JSON.stringify({ ok: errorCount === 0, results }, null, 2));
  else {
    for (const r of results) {
      for (const e of r.errors) console.log(`error: ${r.file}: ${e}`);
      for (const w of r.warnings) console.log(`warning: ${r.file}: ${w}`);
    }
    console.log(errorCount ? `FAIL: ${errorCount} error(s) in ${files.length} file(s)` : `OK: ${files.length} file(s), no errors`);
  }
  return errorCount ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------------------
// treat

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new UsageError(`colours are #rrggbb, got ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(hex, otherHex, t) {
  const a = hexToRgb(hex);
  const b = hexToRgb(otherHex);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

export const TREATMENTS = ["mono", "flat", "duotone", "gradient", "pastel", "neon", "off"];
const ACCENT_TAG = /<([a-zA-Z][\w:-]*)(\s[^<>]*?\bclass\s*=\s*"[^"]*\baccent\b[^"]*"[^<>]*?)(\/?)>/g;

/** One colour treatment of a monochrome icon, as a complete SVG document of the target size. */
export function treatSvg(text, treatment, { accent = "#34d399", accent2 = "#22d3ee", size = [144, 144] } = {}) {
  const svg = parseSvg(text);
  if (!svg?.viewBox) throw new UsageError("the icon needs a root <svg> with a viewBox");
  if (!TREATMENTS.includes(treatment)) throw new UsageError(`unknown treatment ${treatment}; use ${TREATMENTS.join(", ")} or all`);
  const [vx, vy, vw, vh] = svg.viewBox;
  const [W, H] = size;
  const scale = Math.min(W / vw, H / vh);
  const tx = (W - vw * scale) / 2 - vx * scale;
  const ty = (H - vh * scale) / 2 - vy * scale;
  const looks = {
    mono: { bg: "#000000", main: "#ffffff", second: "#ffffff" },
    flat: { bg: "#111418", main: accent, second: accent },
    duotone: { bg: "#111418", main: "#ffffff", second: accent },
    gradient: { bg: "#111418", main: "url(#sdt-gradient)", second: "url(#sdt-gradient)" },
    pastel: { bg: mix(accent, "#ffffff", 0.8), main: mix(accent, "#000000", 0.55), second: accent },
    neon: { bg: "#05060a", main: accent, second: accent2, glow: true },
    off: { bg: "#111418", main: "#5a5a5a", second: "#5a5a5a" },
  };
  const look = looks[treatment];
  let inner = prefixIds(svg.inner, "icon-");
  // Presentation attributes of the root <svg> move to the wrapper group; the gradient replaces currentColor there too.
  let rootAttrs = svg.attrs;
  if (treatment === "gradient") {
    inner = inner.replace(/currentColor/g, "url(#sdt-gradient)");
    rootAttrs = Object.fromEntries(Object.entries(svg.attrs).map(([k, v]) => [k, v.replace(/currentColor/g, "url(#sdt-gradient)")]));
  }
  // Accent parts: set their own `color`, which currentColor inside them resolves to.
  inner = inner.replace(ACCENT_TAG, (_, tag, attrs, selfClose) => {
    // The part's own fill / stroke take the second colour; `color` covers children that use currentColor.
    const cleaned = attrs.replace(/\scolor\s*=\s*"[^"]*"/g, "").replace(/currentColor|url\(#sdt-gradient\)/g, look.second);
    const colour = look.second.startsWith("url(") ? "" : ` color="${look.second}"`;
    return `<${tag}${cleaned}${colour}${selfClose}>`;
  });
  const defs = [];
  if (treatment === "gradient") {
    defs.push(
      `<linearGradient id="sdt-gradient" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw}" y2="${vy + vh}">` +
        `<stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accent2}"/></linearGradient>`,
    );
  }
  if (look.glow) {
    defs.push(
      '<filter id="sdt-glow" x="-30%" y="-30%" width="160%" height="160%">' +
        '<feGaussianBlur stdDeviation="3" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
    );
  }
  const colour = look.main.startsWith("url(") ? "#ffffff" : look.main;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    defs.length ? `<defs>${defs.join("")}</defs>` : "",
    `<rect width="${W}" height="${H}" fill="${look.bg}"/>`,
    `<g color="${colour}"${look.glow ? ' filter="url(#sdt-glow)"' : ""} transform="translate(${round(tx)} ${round(ty)}) scale(${round(scale)})"${presentationAttrs(rootAttrs, ["color", "transform", "filter"])}>`,
    inner,
    "</g>",
    "</svg>",
    "",
  ].join("\n");
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

function commandTreat(args) {
  const options = parseOptions(args, { treatment: "value", out: "value", accent: "value", accent2: "value", size: "value", name: "value" });
  if (options._.length !== 1) throw new UsageError("treat takes one icon file");
  if (!options.out) throw new UsageError("treat needs --out <dir>");
  if (options.name !== undefined && !/^[A-Za-z0-9][\w.-]*$/.test(options.name)) {
    throw new UsageError(`--name takes a file name without a folder or extension (letters, digits, . _ -), got ${options.name}`);
  }
  const treatments = !options.treatment || options.treatment === "all" ? TREATMENTS.filter((t) => t !== "off") : options.treatment.split(",");
  const file = options._[0];
  const text = readFileSync(file, "utf8");
  const size = parseSize(options.size, [144, 144]);
  if (options.accent) hexToRgb(options.accent);
  if (options.accent2) hexToRgb(options.accent2);
  mkdirSync(options.out, { recursive: true });
  const name = options.name ?? basename(file, extname(file));
  for (const treatment of treatments) {
    const out = join(options.out, `${name}-${treatment}.svg`);
    writeFileSync(out, treatSvg(text, treatment, { accent: options.accent, accent2: options.accent2, size }));
    console.log(out);
  }
  return 0;
}

// ---------------------------------------------------------------------------------------------------------
// mockup

/** Fill {{key}}, {{#flag}}...{{/flag}} and {{^flag}}...{{/flag}} from `values`. Throws on unknown keys. */
export function fillTemplate(template, values, flags = values) {
  let text = template.replace(/<!--[\s\S]*?-->\s*/g, ""); // comments may describe the placeholders
  const section = /\{\{([#^])([\w-]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g;
  let previous;
  do {
    previous = text;
    text = text.replace(section, (_, kind, key, body) => {
      const on = Boolean(flags[key]) && flags[key] !== "false";
      return (kind === "#" ? on : !on) ? body : "";
    });
  } while (text !== previous);
  const missing = new Set();
  text = text.replace(/\{\{([\w-]+)\}\}/g, (_, key) => {
    if (values[key] === undefined) {
      missing.add(key);
      return "";
    }
    return escapeXml(values[key]);
  });
  if (missing.size) throw new UsageError(`no value for ${[...missing].map((k) => `{{${k}}}`).join(", ")}`);
  return text;
}

/** The mockups for one template: [{name, svg}] for every state x theme. */
export function makeMockups(template, statesFile, layoutName) {
  const themes = statesFile.themes ?? {};
  const themeNames = Object.keys(themes);
  if (!themeNames.length) throw new UsageError('the states file needs "themes": {"mono": {...}}');
  if (!Array.isArray(statesFile.states) || !statesFile.states.length) throw new UsageError('the states file needs "states": [...]');
  const out = [];
  statesFile.states.forEach((state, s) => {
    themeNames.forEach((themeName, t) => {
      const theme = themes[themeName];
      const { flags: _themeFlags, ...themeValues } = theme;
      const values = {
        ...themeValues,
        ...(state.values ?? {}),
        tone: theme[state.tone ?? "normal"] ?? theme.fg,
        valueColor: theme[state.valueTone ?? "value"] ?? theme.fg,
        theme: themeName,
        state: state.name,
      };
      const name = `${layoutName}-s${String(s + 1).padStart(2, "0")}-${state.name}-t${t + 1}-${themeName}`;
      out.push({ name, svg: fillTemplate(template, values, { ...(theme.flags ?? {}), ...(state.flags ?? {}) }) });
    });
  });
  return { mockups: out, columns: themeNames.length };
}

function commandMockup(args) {
  const options = parseOptions(args, { states: "value", out: "value" });
  if (options._.length !== 1) throw new UsageError("mockup takes one template file");
  if (!options.states || !options.out) throw new UsageError("mockup needs --states <file.json> and --out <dir>");
  const template = readFileSync(options._[0], "utf8");
  let states;
  try {
    states = JSON.parse(readFileSync(options.states, "utf8"));
  } catch (e) {
    throw new UsageError(`cannot read ${options.states}: ${e.message}`);
  }
  const layout = basename(options._[0], extname(options._[0]));
  const { mockups, columns } = makeMockups(template, states, layout);
  mkdirSync(options.out, { recursive: true });
  for (const m of mockups) writeFileSync(join(options.out, `${m.name}.svg`), m.svg);
  console.log(`${mockups.length} mockup(s) in ${options.out}`);
  const box = parseSvg(template)?.viewBox;
  const size = !box ? "knob" : box[2] === 144 && box[3] === 144 ? "key" : box[2] === 176 && box[3] === 112 ? "knob" : `${box[2]}x${box[3]}`;
  console.log(`next: node "${process.argv[1]}" sheet --size ${size} --columns ${columns} --png --out <sheet dir> "${options.out}"`);
  return 0;
}

// ---------------------------------------------------------------------------------------------------------
// sheet (labels use a built-in 5x7 dot font, so the PNG needs no fonts)

const FONT = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110", D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110", J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 10001 11001 10101 10011 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110",
  2: "01110 10001 00001 00010 00100 01000 11111", 3: "11111 00010 00100 00010 00001 10001 01110",
  4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000",
  8: "01110 10001 10001 01110 10001 10001 01110", 9: "01110 10001 10001 01111 00001 00010 01100",
  "-": "00000 00000 00000 11111 00000 00000 00000", _: "00000 00000 00000 00000 00000 00000 11111",
  ".": "00000 00000 00000 00000 00000 01100 01100", ":": "00000 01100 01100 00000 01100 01100 00000",
  "/": "00001 00010 00010 00100 01000 01000 10000", "%": "11000 11001 00010 00100 01000 10011 00011",
  "(": "00010 00100 01000 01000 01000 00100 00010", ")": "01000 00100 00010 00010 00010 00100 01000",
  "+": "00000 00100 00100 11111 00100 00100 00000", "#": "01010 01010 11111 01010 11111 01010 01010",
  " ": "00000 00000 00000 00000 00000 00000 00000", "?": "01110 10001 00001 00010 00100 00000 00100",
};

/** Text drawn as rectangles in the 5x7 dot font (upper case only), `px` pixels per dot. */
export function dotText(text, x, y, px, fill) {
  const rects = [];
  [...text.toUpperCase()].forEach((ch, i) => {
    const rows = (FONT[ch] ?? FONT["?"]).split(" ");
    rows.forEach((row, r) => {
      let start = -1;
      for (let c = 0; c <= 5; c++) {
        const on = row[c] === "1";
        if (on && start < 0) start = c;
        if (!on && start >= 0) {
          rects.push(`<rect x="${round(x + (i * 6 + start) * px)}" y="${round(y + r * px)}" width="${round((c - start) * px)}" height="${round(px)}"/>`);
          start = -1;
        }
      }
    });
  });
  return rects.length ? `<g fill="${fill}">${rects.join("")}</g>` : "";
}

/** At most two lines of `width` characters; a name too long keeps its end, where variants differ. */
function captionLines(text, width) {
  if (text.length <= width) return [text];
  const [label, ...rest] = text.split(" ");
  let name = rest.join(" ");
  const room = width * 2 - label.length - 1;
  if (name.length > room) name = `..${name.slice(name.length - room + 2)}`;
  const full = `${label} ${name}`;
  return [full.slice(0, width), full.slice(width)];
}

/** Lines of at most `width` characters, broken at spaces (a longer word is cut). */
function wrapWords(text, width) {
  const lines = [];
  let line = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > width) {
      if (line) lines.push(line);
      lines.push(word.slice(0, width));
      word = word.slice(width);
      line = "";
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function cellLabel(index) {
  let label = "";
  let n = index;
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

/** Build the sheet. Returns {svg, html, labels: [{label, file}]}. */
export function buildSheet(files, { size = [144, 144], columns, title = "" } = {}) {
  const [W, H] = size;
  const cols = Math.max(1, Number(columns) || (W > H ? 4 : 6));
  const pad = 16;
  const dot = 2; // label dot size in px
  const labelHeight = 2 * (7 * dot) + 4 + 12;
  const cellW = W + pad * 2;
  const cellH = H + pad + labelHeight;
  const rows = Math.ceil(files.length / cols);
  const sheetW = cols * cellW;
  const titleLines = title ? wrapWords(title, Math.max(1, Math.floor((sheetW - 2 * pad) / (6 * 3)))) : [];
  const titleHeight = title ? titleLines.length * (7 * 3 + 6) + 18 : pad;
  const sheetH = titleHeight + rows * cellH + pad;
  const parts = [`<rect width="${sheetW}" height="${sheetH}" fill="#202124"/>`];
  titleLines.forEach((line, n) => parts.push(dotText(line, pad, 14 + n * (7 * 3 + 6), 3, "#e8eaed")));
  const labels = [];
  const cells = [];
  files.forEach((file, i) => {
    const text = readFileSync(file, "utf8");
    const svg = parseSvg(text);
    if (!svg?.viewBox) throw new UsageError(`${file} has no viewBox`);
    const label = cellLabel(i);
    const name = basename(file, extname(file));
    labels.push({ label, file });
    const x = (i % cols) * cellW + pad;
    const y = titleHeight + Math.floor(i / cols) * cellH;
    parts.push(`<rect x="${x}" y="${y}" width="${W}" height="${H}" fill="#000000"/>`);
    parts.push(
      `<svg x="${x}" y="${y}" width="${W}" height="${H}" viewBox="${svg.viewBox.join(" ")}" overflow="hidden"${presentationAttrs(svg.attrs)}${defaultColour(svg.attrs)}>` +
        `${prefixIds(svg.inner, `c${i}-`)}</svg>`,
    );
    captionLines(`${label} ${name}`, Math.floor(cellW / (6 * dot)) - 1).forEach((line, n) => {
      parts.push(dotText(line, x, y + H + 8 + n * (7 * dot + 4), dot, "#bdc1c6"));
    });
    cells.push(
      `<figure><div class="tile" style="width:${W}px;height:${H}px"><img src="data:image/svg+xml;base64,${Buffer.from(withRootColour(text)).toString("base64")}" width="${W}" height="${H}" alt="${escapeXml(name)}"></div>` +
        (W === H ? `<img class="small" src="data:image/svg+xml;base64,${Buffer.from(withRootColour(text)).toString("base64")}" width="72" height="72" alt="">` : "") +
        `<figcaption><b>${label}</b> ${escapeXml(name)}</figcaption></figure>`,
    );
  });
  const svgDoc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheetW} ${sheetH}" width="${sheetW}" height="${sheetH}">\n${parts.join("\n")}\n</svg>\n`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeXml(title || "Preview sheet")}</title>
<style>
  body { margin: 24px; background: #202124; color: #e8eaed; font: 14px/1.4 system-ui, sans-serif; }
  main { display: grid; grid-template-columns: repeat(${cols}, max-content); gap: 20px; }
  figure { margin: 0; }
  .tile { background: #000; }
  .tile img { display: block; }
  .small { margin-top: 6px; background: #000; }
  figcaption { margin-top: 6px; max-width: ${Math.max(W, 120)}px; overflow-wrap: anywhere; }
  p { color: #bdc1c6; }
</style>
</head>
<body>
<h1>${escapeXml(title || "Preview sheet")}</h1>
<p>Real size ${W}x${H}${W === H ? ", with the 72x72 actions-list size below" : ""}. Reply with the letter of the candidate you want.</p>
<main>
${cells.join("\n")}
</main>
</body>
</html>
`;
  return { svg: svgDoc, html, labels, columns: cols, titleLines };
}

/**
 * The path labels.json gives for a file: relative to the sheet's folder, with forward slashes on every system. Only
 * the file name when the two are too far apart for that: on another Windows drive, or when the path would climb above
 * the home folder and could name it on the way down.
 */
function labelPath(out, file) {
  const path = relative(resolve(out), resolve(file));
  if (isAbsolute(path)) return basename(file); // another drive
  const parts = path.split(sep);
  const top = resolve(out, ...parts.filter((part) => part === ".."));
  if (!homedir()) return basename(file); // HOME set but empty: no telling what the path would name
  const home = relative(top, homedir());
  const aboveHome = home !== "" && !isAbsolute(home) && home.split(sep)[0] !== "..";
  return aboveHome ? basename(file) : parts.join("/");
}

async function commandSheet(args) {
  const options = parseOptions(args, { out: "value", size: "value", columns: "value", title: "value", png: "flag", ...BROWSER_OPTIONS });
  if (!options.out) throw new UsageError("sheet needs --out <dir>");
  if (!options.png && (options.browser || options.work)) throw new UsageError("--browser and --work go with --png");
  const browser = browserOptions(options);
  const files = svgFiles(options._);
  const size = parseSize(options.size, [144, 144]);
  const sheet = buildSheet(files, { size, columns: options.columns, title: options.title ?? "" });
  mkdirSync(options.out, { recursive: true });
  writeFileSync(join(options.out, "sheet.svg"), sheet.svg);
  writeFileSync(join(options.out, "sheet.html"), sheet.html);
  const labels = sheet.labels.map(({ label, file }) => ({ label, file: labelPath(options.out, file) }));
  writeFileSync(join(options.out, "labels.json"), `${JSON.stringify(labels, null, 2)}\n`);
  for (const { label, file } of sheet.labels) console.log(`${label}\t${file}`);
  console.log(`wrote ${join(options.out, "sheet.html")} and sheet.svg`);
  if (options.png) {
    const { width, height } = parseSvg(sheet.svg).attrs;
    const written = withRenderer(browser, (renderer) => {
      writeFileSync(join(options.out, "sheet.png"), renderer.png(sheet.svg, [Number(width), Number(height)]));
    });
    if (written !== 0) return written;
    console.log(`wrote ${join(options.out, "sheet.png")}`);
  }
  return 0;
}

// ---------------------------------------------------------------------------------------------------------
// png

function defaultCacheDir() {
  const base =
    process.env.XDG_CACHE_HOME ||
    (process.platform === "win32" ? process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local") : join(homedir(), ".cache"));
  return join(base, "mirabox-streamdock-plugin-skills", "resvg");
}

/** Where the renderer may be loaded from: the folder named by SVG_TOOLS_RESVG_DIR, then the cache folder. */
function rendererPlaces() {
  return [process.env.SVG_TOOLS_RESVG_DIR, defaultCacheDir()].filter(Boolean).map((place) => resolve(place));
}

/**
 * The @resvg/resvg-js module at exactly RESVG_VERSION, or null. Never installs anything, and never loads a copy
 * of another version or from anywhere else.
 */
export function loadResvg() {
  for (const place of rendererPlaces()) {
    const manifest = join(place, "node_modules", ...RESVG_PACKAGE.split("/"), "package.json");
    if (!existsSync(manifest)) continue;
    try {
      if (JSON.parse(readFileSync(manifest, "utf8")).version !== RESVG_VERSION) continue;
      return createRequire(join(place, "noop.js"))(RESVG_PACKAGE);
    } catch {
      // unreadable or broken install: treat as missing
    }
  }
  return null;
}

function rendererMissing() {
  console.error(
    `The optional PNG renderer ${RESVG_PACKAGE} ${RESVG_VERSION} was not found in: ${rendererPlaces().join(", ")}\n` +
      "The HTML and SVG outputs work without it. Ask the user whether to install it; step 3 of the skill gives the\n" +
      `command, which installs it into ${defaultCacheDir()}. Or pass --browser <path> to render with an installed\n` +
      "Chrome, Chromium or Edge in headless mode.",
  );
  return 3;
}

function renderPng(resvg, svgText, width) {
  const options = { font: { loadSystemFonts: true }, background: "rgba(0,0,0,0)" };
  if (width) options.fitTo = { mode: "width", value: width };
  return new resvg.Resvg(svgText, options).render().asPng();
}

/** One SVG text placed to fit, centred, in a document of exactly width x height; currentColor drawn in `colour`. */
function wrapSvg(svgText, [width, height], colour = "#ffffff") {
  const svg = parseSvg(svgText);
  if (!svg?.viewBox) throw new UsageError("the SVG needs a viewBox");
  const [vx, vy, vw, vh] = svg.viewBox;
  const scale = Math.min(width / vw, height / vh);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<svg x="${round((width - vw * scale) / 2)}" y="${round((height - vh * scale) / 2)}" width="${round(vw * scale)}" height="${round(vh * scale)}" viewBox="${vx} ${vy} ${vw} ${vh}"${presentationAttrs(svg.attrs)}${defaultColour(svg.attrs, colour)}>${svg.inner}</svg></svg>`
  );
}

/** Render one SVG text to a PNG buffer of exactly width x height (the SVG is placed to fit, centred). */
export function svgToPng(resvg, svgText, size, colour = "#ffffff") {
  return renderPng(resvg, wrapSvg(svgText, size, colour), size[0]);
}

const BROWSER_OPTIONS = { browser: "value", work: "value" };
// One picture: a cold start of the browser with a new profile takes a few seconds; two minutes means it hangs.
const BROWSER_TIMEOUT_MS = 120_000;
// Headless, exact pixels and a transparent background, with the browser's background activity turned off (after
// Puppeteer's and chrome-launcher's defaults): the only page it loads is a local file.
const BROWSER_FLAGS = [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--force-device-scale-factor=1",
  "--force-color-profile=srgb",
  "--default-background-color=00000000",
  "--disable-background-networking",
  "--disable-breakpad",
  "--disable-client-side-phishing-detection",
  "--disable-component-extensions-with-background-pages",
  "--disable-component-update",
  "--disable-crash-reporter",
  "--disable-default-apps",
  "--disable-extensions",
  "--disable-features=Translate,MediaRouter,OptimizationHints",
  "--disable-sync",
  "--metrics-recording-only",
  "--no-default-browser-check",
  "--no-first-run",
  "--use-mock-keychain",
  "--password-store=basic",
];

/**
 * The program --browser names: a macOS app bundle (Google Chrome.app) is resolved to the program its Info.plist
 * names (CFBundleExecutable), or to the only program in Contents/MacOS.
 */
function browserProgram(path) {
  if (!existsSync(path)) throw new UsageError(`--browser: ${path} does not exist`);
  if (!statSync(path).isDirectory()) return path;
  const inside = join(path, "Contents", "MacOS");
  let named = null;
  try {
    const plist = readFileSync(join(path, "Contents", "Info.plist"), "utf8");
    named = /<key>CFBundleExecutable<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1] ?? null;
  } catch {
    // no Info.plist, or not a text one
  }
  if (named && !/[\\/]/.test(named) && named !== ".." && existsSync(join(inside, named))) return join(inside, named);
  const programs = existsSync(inside) ? readdirSync(inside).filter((f) => !f.startsWith(".") && statSync(join(inside, f)).isFile()) : [];
  if (programs.length === 1) return join(inside, programs[0]);
  throw new UsageError(`--browser: ${path} is a folder; name the browser's program${existsSync(inside) ? ` in ${inside}` : ""}`);
}

/** Whether the program is a Windows program started from WSL: .exe in its real name, or the "MZ" header. */
function isWindowsProgram(path) {
  if (process.platform !== "linux") return false;
  try {
    if (/\.exe$/i.test(realpathSync(path))) return true;
    const head = Buffer.alloc(2);
    const fd = openSync(path, "r");
    try {
      readSync(fd, head, 0, 2, 0);
    } finally {
      closeSync(fd);
    }
    return head.toString("latin1") === "MZ";
  } catch {
    return false;
  }
}

/** A Windows path for a WSL path, through wslpath (throws a usage error when there is none). */
function wslWindowsPath(path) {
  const result = spawnSync("wslpath", ["-w", path], { encoding: "utf8" });
  if (result.error || result.status !== 0) {
    throw new UsageError(`a Windows browser needs WSL's wslpath to translate ${path}, and it failed: ${(result.error?.message ?? result.stderr).trim()}`);
  }
  return result.stdout.trim();
}

/**
 * The --browser and --work options, checked before anything is read or written: {program, work, windows}, or null
 * without --browser.
 */
function browserOptions(options) {
  if (options.work && !options.browser) throw new UsageError("--work goes with --browser");
  if (!options.browser) return null;
  const program = browserProgram(options.browser);
  const work = options.work ? resolve(options.work) : undefined;
  if (work && existsSync(work) && !statSync(work).isDirectory()) throw new UsageError(`--work ${options.work} is a file; give a folder`);
  const windows = isWindowsProgram(program);
  if (windows && !work) {
    throw new UsageError("a Windows browser started from WSL needs --work <a folder on a Windows drive, for example /mnt/c/Users/<you>/AppData/Local/Temp>");
  }
  if (windows && wslWindowsPath(work).startsWith("\\\\")) {
    throw new UsageError(`--work must be on a Windows drive (/mnt/<letter>/...), where the Windows browser can write: ${options.work} is not`);
  }
  return { program, work, windows };
}

/**
 * Run `body(renderer)` with the PNG renderer the options ask for (`browser`: the result of browserOptions), then
 * clean up. A renderer has png(svgText, [width, height]) -> PNG buffer of exactly that size, for an SVG document of
 * that size. Returns the exit code: 0, or 3 when no renderer is available.
 */
function withRenderer(browser, body) {
  if (browser) {
    const renderer = browserRenderer(browser);
    try {
      body(renderer);
    } finally {
      renderer.close();
    }
    return 0;
  }
  const resvg = loadResvg();
  if (!resvg) return rendererMissing();
  body({ png: (svgText, [width]) => renderPng(resvg, svgText, width) });
  return 0;
}

/** A file: URL for a page, as the browser sees it (a Windows path when the browser runs on Windows from WSL). */
function pageUrl(path, windowsPath) {
  if (!windowsPath) return pathToFileURL(path).href;
  const [drive, ...rest] = windowsPath.replace(/\\/g, "/").split("/");
  return `file:///${drive}/${rest.map(encodeURIComponent).join("/")}`;
}

/** Remove a folder; false when it (or something in it) could not be removed. */
function removeFolder(path) {
  try {
    // A few short retries for files a browser process is just letting go of (Windows); longer would only delay.
    rmSync(path, { recursive: true, force: true, maxRetries: 2, retryDelay: 200 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Renders PNGs with a headless Chrome, Chromium or Edge: each picture is a page of exactly its size on a transparent
 * background, shot with a profile of its own (a shared profile made parallel shots fail without a message), and its
 * size is checked, as is that it is not blank. Everything is written into one new folder inside `work` (default: the
 * temporary folder); each picture's folder is removed once its PNG is read, the whole folder by close(), which only
 * warns when a browser process still holds files there.
 */
function browserRenderer({ program, work, windows }) {
  if (work) mkdirSync(work, { recursive: true });
  const root = mkdtempSync(join(work ?? tmpdir(), "svg-tools-"));
  const forBrowser = (path) => (windows ? wslWindowsPath(path) : path);
  let count = 0;
  return {
    png(svgText, [width, height]) {
      const dir = join(root, String(count++));
      mkdirSync(dir);
      try {
        const page = join(dir, "page.html");
        const shot = join(dir, "shot.png");
        writeFileSync(join(dir, "image.svg"), svgText);
        writeFileSync(
          page,
          `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}img{display:block}</style></head>` +
            // A picture that fails to load is removed (Chrome would draw a broken-image sign), so the shot is blank.
            `<body><img src="image.svg" width="${width}" height="${height}" alt="" onerror="this.remove()"></body></html>\n`,
        );
        const args = [
          ...BROWSER_FLAGS,
          `--user-data-dir=${forBrowser(join(dir, "profile"))}`,
          `--window-size=${width},${height}`,
          `--screenshot=${forBrowser(shot)}`,
          pageUrl(page, windows ? forBrowser(page) : null),
        ];
        const result = spawnSync(program, args, {
          encoding: "utf8",
          stdio: ["ignore", "ignore", "pipe"],
          timeout: BROWSER_TIMEOUT_MS,
          maxBuffer: 16 * 1024 * 1024, // Chrome can log a lot to stderr; the default 1 MiB would stop it mid-run
        });
        if (result.error?.code === "ETIMEDOUT") throw new Error(`the browser did not finish within ${BROWSER_TIMEOUT_MS / 1000} s`);
        if (result.error) throw new Error(`the browser did not run: ${result.error.message}`);
        if (!existsSync(shot)) {
          const said = (result.stderr ?? "").split(/\r?\n/).filter((line) => line.trim()).slice(-3).join(" | ").slice(-400);
          const ended = result.signal ? `stopped by ${result.signal}` : `exit status ${result.status}`;
          throw new Error(
            `the browser wrote no screenshot (${ended}${said ? `: ${said}` : ""}). A snap browser cannot see the ` +
              "system's temporary folder: pass --work with a folder in your home whose name does not start with a dot",
          );
        }
        const bytes = readFileSync(shot);
        const size = pngSize(bytes);
        if (!size) throw new Error("the browser's screenshot is not a PNG");
        if (size.width !== width || size.height !== height) {
          throw new Error(`the browser wrote a ${size.width}x${size.height} picture, not ${width}x${height}`);
        }
        if (pngAllTransparent(bytes)) {
          throw new Error("the browser's picture is blank (fully transparent): the SVG did not load as an image, or it draws nothing");
        }
        return bytes;
      } finally {
        removeFolder(dir);
      }
    },
    close() {
      if (!removeFolder(root)) console.error(`svg-tools: warning: could not remove ${root} (a browser process may still use it); delete it later`);
    },
  };
}

function commandPng(args) {
  const options = parseOptions(args, { out: "value", "out-dir": "value", size: "value", width: "value", height: "value", color: "value", ...BROWSER_OPTIONS });
  if (options.color) hexToRgb(options.color);
  const browser = browserOptions(options);
  const files = svgFiles(options._);
  let size;
  if (options.width || options.height) {
    if (!options.width || !options.height) throw new UsageError("give both --width and --height");
    size = [Number(options.width), Number(options.height)];
    if (!size.every((n) => Number.isInteger(n) && n > 0)) throw new UsageError("--width and --height take whole numbers of pixels");
  } else size = parseSize(options.size, [144, 144]);
  if (options.out && files.length !== 1) throw new UsageError("--out takes one input file; use --out-dir for several");
  if (!options.out && !options["out-dir"]) throw new UsageError("png needs --out <file.png> or --out-dir <dir>");
  return withRenderer(browser, (renderer) => {
    if (options["out-dir"]) mkdirSync(options["out-dir"], { recursive: true });
    for (const file of files) {
      const out = options.out ?? join(options["out-dir"], `${basename(file, extname(file))}.png`);
      const png = renderer.png(wrapSvg(readFileSync(file, "utf8"), size, options.color ?? "#ffffff"), size);
      if (options.out) mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(out, png);
      console.log(`${out} ${size[0]}x${size[1]}`);
    }
  });
}

/**
 * What `export` would write: {jobs: [{svg, png, size}], missing: [{image, expected, exists}],
 * conflicts: [{image, sizes, exported}]}. An image the manifest uses at several sizes is a conflict; when it has a
 * chosen SVG it is exported at the largest (`exported`), otherwise `exported` is null.
 */
export function exportPlan(pluginDir, finalDir) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new UsageError(`cannot read ${join(pluginDir, "manifest.json")}: ${e.message}`);
  }
  const wanted = new Map(); // image path in the plugin folder -> size
  const uses = new Map(); // image path -> every size it is used at
  const add = (image, size) => {
    if (typeof image !== "string" || !image) return;
    const raw = image.replace(/^\.\//, "");
    const path = extname(raw) ? raw : `${raw}.png`;
    const seen = uses.get(path) ?? [];
    if (!seen.some(([w, h]) => w === size[0] && h === size[1])) seen.push(size);
    uses.set(path, seen);
    const current = wanted.get(path);
    if (!current || size[0] * size[1] > current[0] * current[1]) wanted.set(path, size);
  };
  add(manifest.Icon, [144, 144]);
  add(manifest.CategoryIcon, [56, 56]);
  for (const action of manifest.Actions ?? []) {
    add(action.Icon, [72, 72]);
    const controllers = action.Controllers ?? ["Keypad"];
    const knobOnly = controllers.length > 0 && controllers.every((c) => c === "Knob");
    for (const state of action.States ?? []) add(state.Image, knobOnly ? [176, 112] : [144, 144]);
  }
  const svgs = existsSync(finalDir) ? readdirSync(finalDir).filter((f) => extname(f).toLowerCase() === ".svg").sort() : [];
  if (!existsSync(finalDir)) throw new UsageError(`${finalDir} does not exist; put the chosen SVGs there (step 3)`);
  const byName = new Map(svgs.map((f) => [basename(f, extname(f)), join(finalDir, f)]));
  const jobs = [];
  const missing = [];
  const imageDir = [...wanted.keys()].map((p) => dirname(p)).find((d) => d !== ".") ?? join("static", "img");
  for (const [image, size] of wanted) {
    const name = basename(image, extname(image));
    if (byName.has(name)) {
      jobs.push({ svg: byName.get(name), png: join(pluginDir, image), size });
      byName.delete(name);
    } else missing.push({ image, expected: `${join(finalDir, name)}.svg`, exists: existsSync(join(pluginDir, image)) });
  }
  const conflicts = [...uses]
    .filter(([, sizes]) => sizes.length > 1)
    .map(([image, sizes]) => ({ image, sizes, exported: jobs.some((j) => j.png === join(pluginDir, image)) ? wanted.get(image) : null }));
  for (const [name, svg] of byName) {
    jobs.push({ svg, png: join(pluginDir, imageDir, `${name}.png`), size: name.startsWith("knob") ? [176, 112] : [144, 144] });
  }
  return { jobs, missing, conflicts };
}

function commandExport(args) {
  const options = parseOptions(args, { "plugin-dir": "value", color: "value", "dry-run": "flag", ...BROWSER_OPTIONS });
  if (!options["plugin-dir"] || options._.length !== 1) throw new UsageError("export needs --plugin-dir <folder>.sdPlugin and the folder of chosen SVGs");
  if (options.color) hexToRgb(options.color);
  const browser = browserOptions(options);
  const { jobs, missing, conflicts } = exportPlan(options["plugin-dir"], options._[0]);
  const size = ([w, h]) => `${w}x${h}`;
  for (const c of conflicts) {
    const sizes = c.sizes.map(size).join(", ");
    if (!c.exported) console.log(`warning: ${c.image} is used at several sizes (${sizes}); one file cannot fit them all: give each use its own file`);
    else console.log(`warning: ${c.image} is used at ${sizes}; export uses ${size(c.exported)}, the largest: give each use its own file`);
  }
  for (const m of missing) {
    console.log(m.exists ? `kept: ${m.image} (no ${m.expected})` : `missing: ${m.image} (no ${m.expected}, and no file yet)`);
  }
  if (options["dry-run"]) {
    for (const j of jobs) console.log(`would write: ${j.png} ${j.size[0]}x${j.size[1]} from ${j.svg}`);
    return 0;
  }
  if (jobs.length === 0) return 0;
  return withRenderer(browser, (renderer) => {
    for (const j of jobs) {
      const png = renderer.png(wrapSvg(readFileSync(j.svg, "utf8"), j.size, options.color ?? "#ffffff"), j.size);
      mkdirSync(dirname(j.png), { recursive: true });
      writeFileSync(j.png, png);
      console.log(`wrote: ${j.png} ${j.size[0]}x${j.size[1]} from ${j.svg}`);
    }
  });
}

function commandRenderer() {
  const resvg = loadResvg();
  if (resvg) {
    console.log(`OK: ${RESVG_PACKAGE} ${RESVG_VERSION} is available (looked in ${rendererPlaces().join(", ")})`);
    return 0;
  }
  return rendererMissing();
}

// ---------------------------------------------------------------------------------------------------------

async function main(argv) {
  const [command, ...args] = argv;
  try {
    switch (command) {
      case "init":
        return commandInit(args);
      case "check":
        return commandCheck(args);
      case "treat":
        return commandTreat(args);
      case "mockup":
        return commandMockup(args);
      case "sheet":
        return await commandSheet(args);
      case "png":
        return commandPng(args);
      case "export":
        return commandExport(args);
      case "renderer":
        return commandRenderer();
      case undefined:
      case "-h":
      case "--help":
      case "help":
        console.log(HELP);
        return command === undefined ? 2 : 0;
      default:
        throw new UsageError(`unknown command ${command}`);
    }
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`svg-tools: ${e.message} (see --help)`);
      return 2;
    }
    console.error(`svg-tools: ${e.message}`);
    return 1;
  }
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
