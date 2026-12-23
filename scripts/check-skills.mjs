#!/usr/bin/env node
// Checks the measurable skill-authoring and plugin-directory rules of this repository (see docs/best-practices.md
// and docs/publishing.md). Node.js 24+, standard library only.
//
//   node scripts/check-skills.mjs [--root <repo>] [--json]
//
// Exit codes: 0 no errors, 1 errors, 2 usage error.

import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SPEC_FIELDS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);
const RESERVED_SKILL_WORDS = ["anthropic", "claude"];
const RESERVED_PLUGIN_NAMES = new Set(["claude", "anthropic", "official", "plugin", "mcp", "test", "claude-code"]);
const BODY_LINE_BUDGET = 300; // project budget; the specification's limit is 500
const BODY_TOKEN_BUDGET = 5000; // specification recommendation, estimated as characters / 4
const TOC_THRESHOLD = 100; // reference files longer than this need a table of contents
const MAX_FILE_BYTES = 256 * 1024;
const MAX_FILES = 512;
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]);
const FONT_EXTS = new Set([".woff", ".woff2", ".ttf", ".otf"]);
const SYSTEM_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini", "__MACOSX"]);
const REGISTRY_CONFIGS = new Set([".npmrc", ".yarnrc", ".yarnrc.yml", "bunfig.toml", "uv.toml", "pip.conf", ".pypirc", "pip.ini"]);
const LOCKFILES = new Set(["package-lock.json", "npm-shrinkwrap.json", "bun.lock", "bun.lockb", "yarn.lock", "pnpm-lock.yaml"]);
const WINDOWS_DEVICES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const TIME_SENSITIVE = [
  /\bas of (?:19|20)\d\d\b/i,
  /\b(?:before|after|until|since|by) (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (?:19|20)\d\d\b/i,
  /\brecently\b/i,
  /\bnowadays\b/i,
  /\bthese days\b/i,
  /\b(?:this|next|last) year\b/i,
  /\b(?:when|while|since) this (?:skill|document|file|guide|page) was (?:written|created|last updated)\b/i,
  /\bat the time of (?:writing|this writing)\b/i,
  /\b(?:is|was|are|were) (?:still )?in development\b/i,
  /\b(?:was|were) (?:still )?being (?:written|developed|built)\b/i,
  /\b(?:is|are) still being (?:written|developed|built)\b/i,
  /\b(?:coming soon|upcoming release|will soon)\b/i,
  /\b(?:as of now|at present)\b/i,
];
// Words that are time-relative only sometimes ("the currently selected device", "while the zip is being built"):
// reported as warnings to read, not errors. With "still" or in the past tense they are errors (above).
const TIME_RELATIVE_WORDS = [/\b(?:currently|for now|right now)\b/i, /\b(?:is|are) being (?:written|developed|built)\b/i];
const SECRET_PATTERNS = [
  /\bghp_[A-Za-z0-9]{36}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}\b/,
  /\bsk-(?:ant-)?[A-Za-z0-9_-]{24,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

class Report {
  constructor() {
    this.errors = [];
    this.warnings = [];
  }
  error(where, message) {
    this.errors.push(`${where}: ${message}`);
  }
  warn(where, message) {
    this.warnings.push(`${where}: ${message}`);
  }
}

// ---------------------------------------------------------------------------------------------------------
// A small YAML subset parser for SKILL.md frontmatter: scalars, quoted strings, folded/literal blocks and one
// level of nested maps (metadata). Anything else is reported, which keeps frontmatter simple and portable.

export function parseFrontmatter(text) {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return { error: "the file must start with a --- frontmatter line" };
  const end = text.indexOf("\n---", 3);
  if (end < 0) return { error: "the frontmatter has no closing --- line" };
  const lines = text.slice(text.indexOf("\n") + 1, end + 1).replace(/\r/g, "").split("\n");
  const body = text.slice(text.indexOf("\n", end + 1) + 1);
  const data = {};
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const m = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/.exec(line);
    if (!m) return { error: `cannot parse frontmatter line ${i + 2}: ${line}` };
    const [, key, rawValue = ""] = m;
    const value = rawValue.trim();
    if (value === "" || value === ">" || value === ">-" || value === "|" || value === "|-") {
      const block = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1] === "")) block.push(lines[++i]);
      if (value === "") {
        const map = {};
        for (const entry of block.filter((l) => l.trim())) {
          const mm = /^\s+([A-Za-z_][\w.-]*):\s*(.*)$/.exec(entry);
          if (!mm) return { error: `cannot parse the nested line under ${key}: ${entry.trim()}` };
          const plain = plainScalarProblem(mm[2].trim());
          if (plain) return { error: `${key}.${mm[1]}: ${plain}` };
          map[mm[1]] = unquote(mm[2].trim());
        }
        data[key] = map;
      } else {
        const joined = block.map((l) => l.trim());
        data[key] = value.startsWith(">") ? joined.join(" ").replace(/\s+/g, " ").trim() : joined.join("\n").trim();
      }
    } else {
      const plain = plainScalarProblem(value);
      if (plain) return { error: `${key}: ${plain}` };
      data[key] = unquote(value);
    }
  }
  return { data, body, frontmatterLines: lines.length + 2 };
}

/**
 * Why an unquoted one-line value would not be read by a YAML parser (such as the skills CLI's or PyYAML) as the
 * plain string this parser takes it for, or null. Covers the YAML 1.2 plain-scalar rules for one line: no ": "
 * or " #" inside, no trailing ":", and no indicator character first (",[]{}#&*!|>%@`", or "-", "?", ":" followed
 * by a space).
 */
function plainScalarProblem(value) {
  if (!value || value[0] === '"' || value[0] === "'") return null;
  const fix = "reword it, use a folded block (>-) or quote it";
  if (/^[,[\]{}#&*!|>%@`]/.test(value) || /^[-?:](\s|$)/.test(value)) return `an unquoted value must not start with "${value[0]}" (a YAML indicator); ${fix}`;
  if (/:\s/.test(value) || value.endsWith(":")) return `an unquoted value must not contain ": " or end with ":" (YAML reads it as a mapping); ${fix}`;
  if (/\s#/.test(value)) return `an unquoted value must not contain " #" (YAML starts a comment there); ${fix}`;
  return null;
}

function unquote(value) {
  if (value.length >= 2 && ((value[0] === '"' && value.endsWith('"')) || (value[0] === "'" && value.endsWith("'")))) {
    return value.slice(1, -1).replace(/\\"/g, '"');
  }
  if (value === "true" || value === "false") return value === "true";
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

// ---------------------------------------------------------------------------------------------------------
// Helpers

function walk(dir, { includeDirs = false } = {}) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.name === "node_modules" || entry.name === ".git") {
      out.push({ path: full, entry, skipped: true });
      continue;
    }
    if (entry.isDirectory()) {
      if (includeDirs) out.push({ path: full, entry });
      out.push(...walk(full, { includeDirs }));
    } else out.push({ path: full, entry });
  }
  return out;
}

function rel(root, path) {
  return relative(root, path).split(sep).join("/");
}

/** Why a listing icon (`.claude-plugin/icon.png`) would be refused, or null: a square PNG of 512 to 2048 px. */
export function listingIconProblem(buffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(signature) || buffer.toString("latin1", 12, 16) !== "IHDR") {
    return "the listing icon must be a PNG file";
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width !== height || width < 512 || width > 2048) {
    return `the listing icon is ${width}x${height}; the directory takes a square PNG of 512 to 2048 px`;
  }
  return null;
}

function isBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0);
}

/** Markdown links [text](target) and images ![alt](target), outside fenced code blocks. */
export function markdownLinks(text) {
  const links = [];
  const withoutFences = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  for (const m of withoutFences.matchAll(/(!?)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    links.push({ image: m[1] === "!", target: m[2] });
  }
  return links;
}

function isExternal(target) {
  return /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target);
}

function wordsOutsideCode(text) {
  const prose = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, " ").replace(/`[^`]*`/g, " ");
  return prose.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

// ---------------------------------------------------------------------------------------------------------
// Skill rules

function checkDescription(report, where, description) {
  if (typeof description !== "string" || !description.trim()) {
    report.error(where, "description is missing");
    return;
  }
  if (description.length > 1024) report.error(where, `description has ${description.length} characters; the limit is 1024`);
  if (/[<>]/.test(description)) report.error(where, "description must not contain < or > (XML-like text is not allowed)");
  if (!/\bUse when\b/.test(description)) report.error(where, 'description must say when to use the skill ("Use when ...")');
  if (/\bI\b|\b(?:me|my|we|our|you|your)\b/i.test(description.replace(/\bI\/O\b/g, ""))) {
    report.error(where, "description must be written in the third person (no I, we, you)");
  }
}

function checkName(report, where, name, dirName) {
  if (typeof name !== "string" || !name) {
    report.error(where, "name is missing");
    return;
  }
  if (name.length > 64) report.error(where, `name has ${name.length} characters; the limit is 64`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) report.error(where, `name "${name}" must be lowercase letters, digits and single hyphens`);
  if (name !== dirName) report.error(where, `name "${name}" must equal the folder name "${dirName}"`);
  for (const word of RESERVED_SKILL_WORDS) if (name.toLowerCase().includes(word)) report.error(where, `name must not contain the reserved word "${word}"`);
}

function checkProse(report, where, text) {
  const prose = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  for (const pattern of TIME_SENSITIVE) {
    const m = pattern.exec(prose);
    if (m) report.error(where, `time-sensitive wording "${m[0]}"; state facts without dates relative to now`);
  }
  for (const pattern of TIME_RELATIVE_WORDS) {
    const m = pattern.exec(prose);
    if (m) report.warn(where, `"${m[0]}" may describe a moment in time; reword if it does`);
  }
  if (/\bStream Deck\b/.test(prose)) report.error(where, 'write "Stream Dock" (MiraBox), not "Stream Deck"');
  const brand = /\bMirabox\b(?!Space)/.exec(prose);
  if (brand) report.error(where, 'write "MiraBox" (capital B) in prose; identifiers such as MiraboxSpace or com.mirabox stay as they are');
}

function checkBackslashPaths(report, where, text) {
  const m = /(?:^|[\s`("'])(?:\.\.\\|(?:scripts|steps|references|assets)\\)/m.exec(text);
  if (m) report.error(where, "Windows-style path to a skill file; use forward slashes");
}

export function checkSkill(report, root, skillDir, { internal = false, packageVersion = null } = {}) {
  const dirName = basename(skillDir);
  const skillMd = join(skillDir, "SKILL.md");
  const where = rel(root, skillMd);
  if (!existsSync(skillMd)) {
    report.error(rel(root, skillDir), "SKILL.md is missing");
    return;
  }
  const text = readFileSync(skillMd, "utf8");
  const parsed = parseFrontmatter(text);
  if (parsed.error) {
    report.error(where, parsed.error);
    return;
  }
  const { data, body } = parsed;
  checkName(report, where, data.name, dirName);
  checkDescription(report, where, data.description);
  if (data.when_to_use !== undefined && `${data.description}${data.when_to_use}`.length > 1536) {
    report.error(where, "description and when_to_use together exceed Claude Code's 1536-character listing cap");
  }
  if (internal) {
    if (data.metadata?.internal !== "true") {
      report.error(where, 'internal skills need metadata: internal: "true" so the skills CLI does not discover them');
    }
  } else {
    for (const key of Object.keys(data)) {
      if (!SPEC_FIELDS.has(key)) report.error(where, `frontmatter field "${key}" is not in the Agent Skills specification (claude.ai uploads and other agents reject it)`);
    }
    if (data.compatibility !== undefined && String(data.compatibility).length > 500) report.error(where, "compatibility exceeds 500 characters");
    if (data.metadata !== undefined) {
      if (typeof data.metadata !== "object") report.error(where, "metadata must be a map");
      else {
        for (const [k, v] of Object.entries(data.metadata)) {
          if (typeof v !== "string") report.error(where, `metadata.${k} must be a string (quote it)`);
        }
        if (data.metadata.internal !== undefined) report.error(where, "a distributable skill must not be marked internal");
        if (packageVersion && data.metadata.version !== packageVersion) {
          report.error(where, `metadata.version "${data.metadata.version}" differs from package.json "${packageVersion}"`);
        }
      }
    }
  }
  const bodyLines = body.split("\n").length;
  if (bodyLines > BODY_LINE_BUDGET) report.error(where, `body has ${bodyLines} lines; keep it under ${BODY_LINE_BUDGET} and move detail into linked files`);
  if (body.length / 4 > BODY_TOKEN_BUDGET) report.error(where, `body is about ${Math.round(body.length / 4)} tokens; keep it under ${BODY_TOKEN_BUDGET}`);
  if (!internal && !/^\s*- \[ \]/m.test(body)) report.warn(where, "no checklist (- [ ] lines) for the multi-step workflow");
  checkProse(report, where, text);
  checkBackslashPaths(report, where, text);
  if (internal) return;

  // Files of a distributable skill.
  const files = walk(skillDir).filter((f) => !f.skipped);
  const mdFiles = files.filter((f) => extname(f.path) === ".md" && f.path !== skillMd);
  const linkedFromSkill = new Set(
    markdownLinks(text)
      .filter((l) => !isExternal(l.target))
      .map((l) => resolve(skillDir, decodeURI(l.target.split("#")[0]))),
  );
  for (const f of mdFiles) {
    const r = rel(skillDir, f.path);
    const fileWhere = rel(root, f.path);
    // Files inside a template folder (assets/<template>/...) are copied into the user's project, not read as
    // instructions, so the one-link-away rules do not apply to them.
    const insideTemplate = r.startsWith("assets/") && r.split("/").length > 2;
    if (!insideTemplate) {
      if (r.split("/").length > 2) report.error(fileWhere, "markdown files must sit at most one folder below SKILL.md (references one level deep)");
      if (!linkedFromSkill.has(f.path)) report.error(fileWhere, "is not linked from SKILL.md; every supporting file must be one link away");
    }
    const content = readFileSync(f.path, "utf8");
    checkProse(report, fileWhere, content);
    checkBackslashPaths(report, fileWhere, content);
    const isTemplate = r.startsWith("assets/");
    const lines = content.split("\n").length;
    if (!isTemplate && lines > TOC_THRESHOLD && !/^## Contents\b/m.test(content.split("\n").slice(0, 20).join("\n"))) {
      report.error(fileWhere, `has ${lines} lines; add a "## Contents" list near the top`);
    }
    if (!isTemplate) checkLinks(report, root, f.path, content);
  }
  checkLinks(report, root, skillMd, text);
  // Scripts named in the skill's text exist.
  const scriptsDir = join(skillDir, "scripts");
  for (const f of [skillMd, ...mdFiles.map((m) => m.path)]) {
    const content = readFileSync(f, "utf8");
    for (const m of content.matchAll(/scripts\/([\w.-]+\.mjs)/g)) {
      if (!existsSync(join(scriptsDir, m[1]))) report.error(rel(root, f), `names scripts/${m[1]}, which does not exist`);
    }
    for (const m of content.matchAll(/`((?:\.\.\/)?assets\/[^`\s]+)`/g)) {
      const base = f === skillMd ? skillDir : dirname(f);
      if (!existsSync(resolve(base, m[1]))) report.error(rel(root, f), `names ${m[1]}, which does not exist`);
    }
  }
  for (const f of files.filter((x) => [".mjs", ".js"].includes(extname(x.path)))) {
    checkBackslashPaths(report, rel(root, f.path), readFileSync(f.path, "utf8"));
  }
}

function checkLinks(report, root, file, text) {
  for (const link of markdownLinks(text)) {
    if (isExternal(link.target)) continue;
    if (link.target.includes("\\")) {
      report.error(rel(root, file), `link "${link.target}" uses backslashes`);
      continue;
    }
    const target = resolve(dirname(file), decodeURI(link.target.split("#")[0]));
    if (!existsSync(target)) report.error(rel(root, file), `link "${link.target}" does not resolve`);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Plugin directory rules (https://claude.com/docs/plugins/pre-submission-checklist)

const LAUNCHER_RULES = [
  { re: /\b(?:npx|bunx|pnpm dlx|yarn dlx|npm exec)((?:\s+-{1,2}[\w-]+)*)\s+(@?[\w./-]+(?:@[^\s`'"]+)?)/g, check: (m) => /--no-install/.test(m[1]) || /^@?[\w./-]+@\d+\.\d+\.\d+$/.test(m[2]) || m[2].startsWith("-"), message: "pin the package to an exact version (pkg@1.2.3)" },
  // The directory accepts Python code only through `uv run` from a lockfile, never `uvx` or `pipx run`, pinned or not.
  { re: /\buvx\b[^\n`]*/g, check: () => false, message: "uvx is not accepted (nor uv tool run); start Python code with uv run --frozen from a lockfile" },
  { re: /\buv(?:\.exe)?\s[^\n`]*/g, check: (m) => uvCommand(m[0]).sub !== "tool run", message: "uvx is not accepted (nor uv tool run); start Python code with uv run --frozen from a lockfile" },
  { re: /\bpipx run\b[^\n`]*/g, check: () => false, message: "pipx run is not accepted; start Python code with uv run --frozen from a lockfile" },
  { re: /\buv(?:\.exe)?\s[^\n`]*/g, check: (m) => { const c = uvCommand(m[0]); return c.sub !== "run" || uvRunPinned(c.args); }, message: "uv run must use --frozen or --locked, and --with packages need ==version" },
  { re: /\b(?:npm (?:install|i|add)|pnpm add|yarn add|bun add)\b([^\n`]*)/g, check: (m) => packageArgs(m[1]).every((t) => /@\d+\.\d+\.\d+$/.test(t)), message: "install only exact versions (pkg@1.2.3)" },
  { re: /\buv(?:\.exe)?\s[^\n`]*/g, check: (m) => { const c = uvCommand(m[0]); return c.sub !== "tool install" || uvToolPinned(c.args); }, message: "uv tool install only exact versions (pkg==1.2.3, or --from git+URL@vX.Y.Z)" },
  { re: /\bpip3? install\b([^\n`]*)/g, check: (m) => m[1].split(/\s+/).filter((t) => t && !t.startsWith("-")).every((t) => /==\d/.test(t)), message: "install only exact versions (pkg==1.2.3)" },
  { re: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/g, check: () => false, message: "do not pipe a download into a shell", wholeLine: true },
];

/** Short options uv accepts without a value (-q -v -n -U -m -s -e -h); any other letter takes one. */
const UV_SHORT_FLAGS = new Set(["q", "v", "n", "U", "m", "s", "e", "h"]);

/**
 * Parse uv's arguments as uv does: {options: [{name, value}], positionals}. `--` ends the options. A long option
 * takes a value unless it is in `flags` (`--name=value` carries its own); a short option token is walked letter
 * by letter: no-value letters are skipped, and the first other letter takes the rest of the token, or the next
 * word. A word starting with "-" is never a value (uv refuses it too), and unknown options take a value, so an
 * unknown option never hides a later `--with` (fail closed). With `stopAtCommand` the first positional (`uv run`'s
 * command) ends the options.
 */
function parseUvArgs(args, { flags, stopAtCommand }) {
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  const options = [];
  const positionals = [];
  const nextValue = (i) => (i + 1 < tokens.length && !tokens[i + 1].startsWith("-") ? tokens[i + 1] : null);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === "--") {
      positionals.push(...tokens.slice(i + 1));
      break;
    }
    if (!token.startsWith("-") || token === "-") {
      if (stopAtCommand) {
        positionals.push(...tokens.slice(i));
        break;
      }
      positionals.push(token);
    } else if (token.startsWith("--")) {
      const [name, inline] = token.split(/=(.*)/s);
      if (inline !== undefined) options.push({ name, value: inline });
      else if (flags.has(name)) options.push({ name, value: null });
      else {
        const value = nextValue(i);
        if (value !== null) i++;
        options.push({ name, value: value ?? "" });
      }
    } else {
      for (let k = 1; k < token.length; k++) {
        const letter = token[k];
        if (UV_SHORT_FLAGS.has(letter)) {
          options.push({ name: `-${letter}`, value: null });
          continue;
        }
        let value = token.slice(k + 1).replace(/^=/, "");
        if (!value) {
          value = nextValue(i) ?? "";
          if (value) i++;
        }
        options.push({ name: `-${letter}`, value });
        break;
      }
    }
  }
  return { options, positionals };
}

/**
 * Every `--with` / `-w` / `--with-executables-from` package (also comma lists) is pinned to `==x.y.z`; a missing
 * value fails, and `--with-requirements` (a file of unpinned specs as far as this check can see) is refused.
 */
function withPinned(options) {
  if (options.some((o) => o.name === "--with-requirements")) return false;
  return options
    .filter((o) => ["--with", "-w", "--with-executables-from"].includes(o.name))
    .every((o) => (o.value ?? "").split(",").every((p) => /==\d+\.\d+\.\d+$/.test(p)));
}

/**
 * The uv subcommand of a line and its arguments: {sub: "run" | "tool install" | "tool run" | null, args}. Global
 * options between `uv` and the subcommand are kept in front of the subcommand's own arguments. A word "run" or
 * "tool" after them is always the subcommand (fail closed); another word ends the search unless it is the value
 * of the option before it.
 */
function uvCommand(line) {
  const tokens = line.trim().split(/\s+/).slice(1);
  const globals = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === "run") return { sub: "run", args: [...globals, ...tokens.slice(i + 1)].join(" ") };
    if (token === "tool" && (tokens[i + 1] === "install" || tokens[i + 1] === "run")) {
      return { sub: `tool ${tokens[i + 1]}`, args: [...globals, ...tokens.slice(i + 2)].join(" ") };
    }
    if (token.startsWith("-")) globals.push(token);
    else if (globals.length && takesValue(globals[globals.length - 1])) globals.push(token);
    else break;
  }
  return { sub: null, args: "" };
}

/** Whether a global option written alone (no =value) is followed by its value. */
function takesValue(option) {
  if (option.includes("=")) return false;
  if (option.startsWith("--")) return !UV_RUN_FLAGS.has(option) && !UV_TOOL_FLAGS.has(option) && !UV_GLOBAL_FLAGS.has(option);
  return [...option.slice(1)].some((letter) => !UV_SHORT_FLAGS.has(letter));
}

/** uv's global options without a value that neither list above has. */
const UV_GLOBAL_FLAGS = new Set(["--native-tls", "--no-native-tls", "--version", "--show-settings"]);

/** `uv run` from a lockfile (--frozen or --locked among its options, before the command) with every --with pinned. */
function uvRunPinned(args) {
  const { options } = parseUvArgs(args, { flags: UV_RUN_FLAGS, stopAtCommand: true });
  // The last of --frozen / --locked / --no-frozen / --no-locked decides; a flag written with =value does not count.
  const lock = options.filter((o) => o.value === null && ["--frozen", "--locked", "--no-frozen", "--no-locked"].includes(o.name)).pop();
  return Boolean(lock && !lock.name.startsWith("--no-")) && withPinned(options);
}

/** `uv run` long options that take no value; any other option is read as taking one. */
const UV_RUN_FLAGS = new Set(["--frozen", "--locked", "--no-sync", "--offline", "--isolated", "--no-project", "--quiet",
  "--verbose", "--active", "--no-active", "--dev", "--no-dev", "--only-dev", "--all-extras", "--all-groups",
  "--all-packages", "--no-default-groups", "--no-editable", "--exact", "--inexact", "--module", "--script",
  "--gui-script", "--no-cache", "--refresh", "--upgrade", "--reinstall", "--compile-bytecode",
  "--no-build-isolation", "--no-build", "--no-index", "--no-config", "--no-progress",
  "--no-python-downloads", "--managed-python", "--no-managed-python", "--no-env-file", "--preview", "--help",
  "--no-sources", "--no-binary", "--require-build-hashes", "--no-require-build-hashes", "--system-certs", "--pre",
  "--no-upgrade", "--no-reinstall", "--build-isolation", "--no-compile-bytecode", "--no-all-extras", "--editable",
  "--show-resolution", "--no-color", "--no-offline", "--no-frozen", "--no-locked", "--no-preview",
  "--no-system-certs", "--no-installer-metadata"]);

/** `uv tool install` long options that take no value; any other option is read as taking one. */
const UV_TOOL_FLAGS = new Set(["--force", "--editable", "--upgrade", "--reinstall", "--quiet", "--verbose", "--no-cache",
  "--offline", "--pre", "--no-sources", "--no-build", "--no-binary", "--compile-bytecode", "--no-progress",
  "--system-certs", "--refresh", "--no-index", "--no-config", "--managed-python", "--no-managed-python",
  "--no-python-downloads", "--no-build-isolation", "--lfs", "--help", "--no-color", "--no-upgrade", "--no-reinstall",
  "--no-compile-bytecode", "--no-offline", "--preview", "--no-preview", "--require-build-hashes",
  "--no-require-build-hashes", "--no-installer-metadata"]);

/**
 * `uv tool install` arguments: the package (the first positional) is `name==x.y.z`, or comes `--from` a spec pinned
 * to a version (`name==x.y.z` or a URL ending `@vX.Y.Z`); every `--with` package is `name==x.y.z`. Words after
 * the package (prose) are ignored.
 */
function uvToolPinned(args) {
  const { options, positionals } = parseUvArgs(args, { flags: UV_TOOL_FLAGS, stopAtCommand: false });
  if (!withPinned(options)) return false;
  const from = options.find((o) => o.name === "--from");
  if (from) return /==\d+\.\d+\.\d+$|@v?\d+\.\d+\.\d+$/.test(from.value ?? "");
  return positionals.length > 0 && /==\d+\.\d+\.\d+$/.test(positionals[0]);
}

const VALUE_FLAGS = new Set(["--prefix", "--cache", "--workspace", "-w", "-C", "--cwd", "--dir"]);

/** The package arguments of an install command line, without options and their values. */
function packageArgs(text) {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  const packages = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.startsWith("-")) {
      if (VALUE_FLAGS.has(t)) i++;
      continue;
    }
    if (/^["'$]/.test(t) || /^[|&;>]/.test(t)) break;
    packages.push(t);
  }
  return packages;
}

export function checkPluginFolder(report, root, pluginDir) {
  const where = (p) => rel(root, p);
  const manifestPath = join(pluginDir, ".claude-plugin", "plugin.json");
  if (!existsSync(manifestPath)) {
    report.error(where(pluginDir), "no .claude-plugin/plugin.json: this is not a plugin folder");
    return null;
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (e) {
    report.error(where(manifestPath), `not valid JSON: ${e.message}`);
    return null;
  }
  const name = manifest.name;
  if (typeof name !== "string" || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(name) || name.length > 64) {
    report.error(where(manifestPath), "name must be lowercase letters, digits and hyphens, up to 64 characters, starting and ending with a letter or digit");
  } else if (RESERVED_PLUGIN_NAMES.has(name) || /^(?:claude|anthropic|anthropics|cc-plugin)-/.test(name)) {
    report.error(where(manifestPath), `name "${name}" is reserved`);
  }
  for (const field of ["description", "version", "license"]) {
    if (!manifest[field]) report.error(where(manifestPath), `set "${field}"`);
  }
  if (!manifest.author?.name) report.error(where(manifestPath), 'set "author": {"name": ...}');
  for (const field of ["displayName", "description"]) {
    if (manifest[field] && !/unofficial/i.test(manifest[field])) {
      report.error(where(manifestPath), `${field} must say the plugin is unofficial (it uses another company's brand)`);
    }
  }
  for (const field of ["displayName"]) {
    if (manifest[field] && /[^\x20-\x7e]/.test(manifest[field])) report.error(where(manifestPath), `${field} must be plain ASCII (one writing system, no look-alikes)`);
  }
  const paths = JSON.stringify(manifest).match(/"\.{2}\/[^"]*"/g);
  if (paths) report.error(where(manifestPath), `paths must stay inside the plugin folder: ${paths.join(", ")}`);

  const readme = join(pluginDir, "README.md");
  if (!existsSync(readme)) report.error(where(pluginDir), "README.md is missing");
  else {
    const text = readFileSync(readme, "utf8");
    const words = wordsOutsideCode(text);
    if (words < 40) report.error(where(readme), `has ${words} words outside code blocks; at least 40 are required`);
    const firstParagraph = text.split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith("#")) ?? "";
    if (!/unofficial/i.test(firstParagraph) || !/not affiliated/i.test(firstParagraph)) {
      report.error(where(readme), "the first paragraph must say the plugin is unofficial and not affiliated with MiraBox");
    }
    checkProse(report, where(readme), text);
  }
  if (!existsSync(join(pluginDir, "LICENSE")) && !manifest.license) report.error(where(pluginDir), "add a LICENSE file or set license in plugin.json");

  // Every entry in the folder.
  const entries = walk(pluginDir, { includeDirs: true });
  const fileEntries = entries.filter((e) => !e.entry.isDirectory());
  if (entries.some((e) => e.skipped && e.entry.name === "node_modules")) report.error(where(pluginDir), "contains node_modules");
  if (fileEntries.length > MAX_FILES) report.error(where(pluginDir), `has ${fileEntries.length} files; the directory holds plugins over ${MAX_FILES} files for review`);
  const seenLower = new Map();
  const readmeImages = existsSync(readme) ? markdownLinks(readFileSync(readme, "utf8")).filter((l) => l.image).map((l) => resolve(pluginDir, l.target)) : [];
  for (const { path, entry, skipped } of entries) {
    if (skipped) continue;
    const r = where(path);
    const name = entry.name;
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) report.error(r, "symbolic links are not allowed in the plugin folder");
    if (SYSTEM_FILES.has(name)) report.error(r, "remove operating-system files (.DS_Store, Thumbs.db, desktop.ini, __MACOSX)");
    if (/[:<>"|?*]/.test(name) || /[. ]$/.test(name) || WINDOWS_DEVICES.test(name.split(".")[0])) report.error(r, "file name is not valid on Windows and macOS");
    if (entry.isDirectory() && !/^[A-Za-z0-9._-]+$/.test(name)) report.error(r, "folder names may only use letters, digits, dots, hyphens and underscores");
    const key = join(dirname(path), name.toLowerCase());
    if (seenLower.has(key)) report.error(r, `differs from ${where(seenLower.get(key))} only by capitalisation`);
    seenLower.set(key, path);
    if (REGISTRY_CONFIGS.has(name)) report.error(r, "package-manager configuration files that set a registry are not allowed");
    if (entry.isDirectory() || !stat.isFile()) continue;
    const ext = extname(name).toLowerCase();
    const buffer = readFileSync(path);
    const image = IMAGE_EXTS.has(ext) || FONT_EXTS.has(ext);
    if (!image && stat.size >= MAX_FILE_BYTES) report.error(r, `is ${stat.size} bytes; files that are not images must stay under 256 KiB`);
    if (isBinary(buffer) && !(image && ext !== ".svg")) report.error(r, "binary files other than PNG, JPEG, GIF, WebP images and fonts are not allowed");
    if (path === join(pluginDir, ".claude-plugin", "icon.png")) {
      // The directory's listing icon: read by the portal, not shown from the README.
      const problem = listingIconProblem(buffer);
      if (problem) report.error(r, problem);
    } else if (IMAGE_EXTS.has(ext) && !readmeImages.includes(path)) {
      report.error(r, "images in the plugin folder may only be shown from the README with Markdown image syntax");
    }
    if (image && ext !== ".svg") continue;
    const text = buffer.toString("utf8");
    for (const pattern of SECRET_PATTERNS) if (pattern.test(text)) report.error(r, "looks like it contains a real credential");
    const joined = text.replace(/\\\r?\n[ \t]*/g, " "); // shell line continuations
    const commands = joined.replace(/[ \t]*(?:&&|\|\||;|\|)[ \t]*/g, "\n"); // one command per line
    for (const rule of LAUNCHER_RULES) {
      for (const m of (rule.wholeLine ? joined : commands).matchAll(rule.re)) {
        if (!rule.check(m)) report.error(r, `"${m[0].trim().slice(0, 80)}": ${rule.message}`);
      }
    }
  }
  if (existsSync(join(pluginDir, "package.json")) && [...LOCKFILES].some((f) => existsSync(join(pluginDir, f)))) {
    report.error(where(pluginDir), "package.json beside a lockfile at the plugin root makes Claude Code install dependencies; ship source instead");
  }
  for (const attributes of [join(root, ".gitattributes"), join(pluginDir, ".gitattributes")]) {
    if (existsSync(attributes) && /\b(?:export-ignore|export-subst|filter=)/.test(readFileSync(attributes, "utf8"))) {
      report.error(where(attributes), "export-ignore, export-subst and filter attributes stop the directory's validation");
    }
  }
  return manifest;
}

// ---------------------------------------------------------------------------------------------------------
// Repository-level consistency

/**
 * The Spec Kit version the skill is based on is the one `references/spec-kit.md` installs
 * (`uv tool install specify-cli==x.y.z`). Every other version on a line that names Spec Kit, specify or
 * spec-kit (prose, backticks, [placeholders], github.com/github/spec-kit/blob/vX links) must be the same, in the
 * plugin folder and in the repository documents that describe it.
 */
function checkSpecKitVersion(report, root, pluginDir) {
  const references = walk(pluginDir).filter((e) => !e.skipped && /[\\/]references[\\/]spec-kit\.md$/.test(e.path)).map((e) => e.path);
  if (references.length === 0) return;
  const pinned = /\buv tool install specify-cli==(\d+\.\d+\.\d+)/.exec(readFileSync(references[0], "utf8"))?.[1];
  if (!pinned) {
    report.error(rel(root, references[0]), "must install an exact Spec Kit version: uv tool install specify-cli==x.y.z");
    return;
  }
  const files = [
    ...walk(pluginDir).filter((e) => !e.skipped && /\.(?:md|json|ya?ml)$/.test(e.path)).map((e) => e.path),
    ...["README.md", "docs/publishing.md", "docs/best-practices.md", "docs/spec-kit.md", "evals/evals.json"].map((f) => join(root, f)),
  ];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    const lineOf = (index) => text.slice(0, index).split("\n").length;
    const lines = text.split(/\r?\n/);
    const seen = new Set();
    for (const re of SPEC_KIT_VERSION_PATTERNS) {
      for (const m of text.matchAll(re)) {
        const line = lineOf(m.index + m[0].length - m[1].length);
        if (re === SPEC_KIT_TAG_PATTERN && !/spec[- ]?kit|specify-cli/i.test(lines[line - 1])) continue;
        if (m[1] === pinned || seen.has(`${line}:${m[1]}`)) continue;
        seen.add(`${line}:${m[1]}`);
        report.error(`${rel(root, file)}:${line}`, `names Spec Kit ${m[1]}; the skill is based on ${pinned} (references/spec-kit.md): change every mention together`);
      }
    }
  }
}

// Where a Spec Kit version can stand (whitespace may be a line break): an install pin or "specify-cli x.y.z",
// "Spec Kit x.y.z" in any case, with a hyphen or "version" ("Spec Kit version 1.5.1", "spec-kit 1.5.1",
// "**1.5.1**", ": [1.5.1"), a spec-kit git or GitHub link, "must report x.y.z", and "at / release / tag vX.Y.Z"
// on a line that names Spec Kit. Other wordings ("seen with 1.5.1") are not recognised: name Spec Kit.
const SPEC_KIT_TAG_PATTERN = /\b(?:at|release|tag)\s+(?:tag\s+)?v(\d+\.\d+\.\d+)(?!\w|\.\d)/g;
const SPEC_KIT_VERSION_PATTERNS = [
  /specify-cli`?(?:==|\s+)v?(\d+\.\d+\.\d+)(?!\w|\.\d)/g,
  /Spec[\s-]+Kit(?:\s+version)?\s*:?\s*\**\[?v?(\d+\.\d+\.\d+)(?!\w|\.\d)/gi,
  /spec-kit(?:\.git)?@v?(\d+\.\d+\.\d+)(?!\w|\.\d)/g,
  /spec-kit\/(?:blob|tree|releases\/tag)\/v?(\d+\.\d+\.\d+)(?!\w|\.\d)/g,
  /must\s+report\s+v?(\d+\.\d+\.\d+)(?!\w|\.\d)/g,
  SPEC_KIT_TAG_PATTERN,
];

function readJson(report, root, path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    report.error(rel(root, path), existsSync(path) ? `not valid JSON: ${e.message}` : "is missing");
    return null;
  }
}

export function checkRepository(root) {
  const report = new Report();
  const pkg = readJson(report, root, join(root, "package.json"));
  const version = pkg?.version;
  const pluginDir = join(root, "plugin");
  const manifest = checkPluginFolder(report, root, pluginDir);

  const skillsRoot = join(pluginDir, "skills");
  const skills = existsSync(skillsRoot) ? readdirSync(skillsRoot).filter((d) => statSync(join(skillsRoot, d)).isDirectory()) : [];
  if (skills.length === 0) report.error("plugin/skills", "no distributable skill found");
  for (const skill of skills) checkSkill(report, root, join(skillsRoot, skill), { packageVersion: version });

  const internalRoot = join(root, ".claude", "skills");
  if (existsSync(internalRoot)) {
    for (const skill of readdirSync(internalRoot)) {
      if (statSync(join(internalRoot, skill)).isDirectory()) checkSkill(report, root, join(internalRoot, skill), { internal: true });
    }
  }

  // Versions in one story.
  const marketplace = readJson(report, root, join(root, ".claude-plugin", "marketplace.json"));
  const versions = { "package.json": version, "plugin/.claude-plugin/plugin.json": manifest?.version };
  if (marketplace) {
    versions[".claude-plugin/marketplace.json metadata.version"] = marketplace.metadata?.version;
    const entry = (marketplace.plugins ?? []).find((p) => p.name === manifest?.name);
    if (!entry) report.error(".claude-plugin/marketplace.json", `no plugin entry named "${manifest?.name}" (entry and plugin.json names must match)`);
    else {
      versions[".claude-plugin/marketplace.json plugin entry"] = entry.version;
      if (entry.source !== "./plugin") report.error(".claude-plugin/marketplace.json", 'the plugin entry\'s source must be "./plugin"');
      if (entry.description && !/unofficial/i.test(entry.description)) report.error(".claude-plugin/marketplace.json", "the plugin entry's description must say it is unofficial");
    }
  }
  const changelogPath = join(root, "CHANGELOG.md");
  if (existsSync(changelogPath)) {
    const released = /^## \[(\d+\.\d+\.\d+)\]/m.exec(readFileSync(changelogPath, "utf8"));
    versions["CHANGELOG.md (latest section)"] = released?.[1];
  } else report.error("CHANGELOG.md", "is missing");
  const distinct = new Set(Object.values(versions));
  if (distinct.size !== 1 || distinct.has(undefined)) {
    report.error("versions", `must agree: ${Object.entries(versions).map(([k, v]) => `${k}=${v}`).join(", ")}`);
  }
  checkSpecKitVersion(report, root, pluginDir);
  if (existsSync(join(root, "LICENSE")) && existsSync(join(pluginDir, "LICENSE"))) {
    if (readFileSync(join(root, "LICENSE"), "utf8") !== readFileSync(join(pluginDir, "LICENSE"), "utf8")) report.error("plugin/LICENSE", "differs from LICENSE");
  }

  // Evaluations.
  const evals = readJson(report, root, join(root, "evals", "evals.json"));
  if (evals) {
    if (!skills.includes(evals.skill_name)) report.error("evals/evals.json", `skill_name "${evals.skill_name}" is not a distributable skill`);
    const ids = new Set();
    for (const e of evals.evals ?? []) {
      if (ids.has(e.id)) report.error("evals/evals.json", `duplicate id ${e.id}`);
      ids.add(e.id);
      if (!e.prompt || !e.expected_output || !Array.isArray(e.assertions) || e.assertions.length === 0) {
        report.error("evals/evals.json", `eval ${e.id} needs prompt, expected_output and assertions`);
      }
    }
    if (ids.size < 3) report.error("evals/evals.json", "write at least three evaluations");
  }
  return report;
}

function main(argv) {
  let root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") root = resolve(argv[++i] ?? ".");
    else if (argv[i] === "--json") json = true;
    else if (argv[i] === "-h" || argv[i] === "--help") {
      console.log("Usage: node scripts/check-skills.mjs [--root <repo>] [--json]");
      return 0;
    } else {
      console.error(`unknown argument ${argv[i]}`);
      return 2;
    }
  }
  const report = checkRepository(root);
  if (json) console.log(JSON.stringify({ ok: report.errors.length === 0, errors: report.errors, warnings: report.warnings }, null, 2));
  else {
    for (const w of report.warnings) console.log(`warning: ${w}`);
    for (const e of report.errors) console.log(`error: ${e}`);
    console.log(report.errors.length ? `FAIL: ${report.errors.length} error(s), ${report.warnings.length} warning(s)` : `OK: skills and plugin folder pass (${report.warnings.length} warning(s))`);
  }
  return report.errors.length ? 1 : 0;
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
