// Install, list and remove the bundled skills in an agent's skills folder. Node.js 18+, standard library only.
//
// Each installed skill folder gets a marker file naming this package and version, so updates replace only
// folders this package installed and uninstall never removes someone else's skill without --force.

import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const SKILLS_DIR = join(PACKAGE_ROOT, "plugin", "skills");
export const MARKER = ".mirabox-streamdock-plugin-skills.json";

export const AGENTS = {
  claude: {
    label: "Claude Code",
    user: ({ home, env }) => (env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, "skills") : join(home, ".claude", "skills")),
    project: ({ cwd }) => join(cwd, ".claude", "skills"),
  },
  agents: {
    label: "agents that read .agents/skills (Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode and others)",
    user: ({ home }) => join(home, ".agents", "skills"),
    project: ({ cwd }) => join(cwd, ".agents", "skills"),
  },
};

export function packageInfo(root = PACKAGE_ROOT) {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  return { name: pkg.name, version: pkg.version };
}

/** The skills shipped in this package: [{name, dir}] for every folder holding a SKILL.md. */
export function bundledSkills(skillsDir = SKILLS_DIR) {
  return readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(skillsDir, entry.name, "SKILL.md")))
    .map((entry) => ({ name: entry.name, dir: join(skillsDir, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Where skills go: {skillsDir, description}. */
export function resolveTarget({ agent = "claude", project = false, dir, cwd = process.cwd(), env = process.env, home = homedir() } = {}) {
  if (dir) return { skillsDir: resolve(cwd, dir), description: `the folder ${resolve(cwd, dir)}` };
  const spec = AGENTS[agent];
  if (!spec) throw new UsageError(`unknown agent "${agent}"; use ${Object.keys(AGENTS).join(" or ")}, or --dir <path>`);
  const skillsDir = project ? spec.project({ cwd }) : spec.user({ home, env });
  return { skillsDir, description: `${project ? "the project" : "your user"} skills folder for ${spec.label}` };
}

export class UsageError extends Error {}

/** What is at <skillsDir>/<name>: {state: "missing" | "ours" | "foreign", version?}. */
export function inspectInstalled(skillsDir, name) {
  const path = join(skillsDir, name);
  if (!existsSync(path)) return { state: "missing", path };
  if (!statSync(path).isDirectory()) return { state: "foreign", path };
  try {
    const marker = JSON.parse(readFileSync(join(path, MARKER), "utf8"));
    if (marker && marker.package === packageInfo().name) return { state: "ours", version: marker.version, path };
  } catch {
    // no marker: not installed by this package
  }
  return { state: "foreign", path };
}

function selectSkills(names, source = SKILLS_DIR) {
  const all = bundledSkills(source);
  if (!names || names.length === 0) return all;
  const unknown = names.filter((n) => !all.some((s) => s.name === n));
  if (unknown.length) throw new UsageError(`unknown skill ${unknown.join(", ")}; bundled: ${all.map((s) => s.name).join(", ")}`);
  return all.filter((s) => names.includes(s.name));
}

const DEFAULT_OPS = { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync };

/** The name prefix of the installer's staging folders inside a skills folder. */
function stagingPrefix() {
  return `.${packageInfo().name}-staging-`;
}

/** In a staging folder: written when a previous folder could not be put back and is kept there. */
const KEPT_MARKER = "KEPT-PREVIOUS-FOLDER.json";
/** In a staging folder: the skill's previous folder, moved aside for the swap. */
const PREVIOUS_SUFFIX = ".previous";

/**
 * Staging folders left by earlier installs: [{path, kind, previous, restoreTo, error?}]. `previous` lists the
 * previous folders kept in it and `restoreTo` where each one belongs. kind is one of
 *   "kept"        the swap and the restore both failed (marked): a previous folder, possibly the user's only copy,
 *   "interrupted" no marker, but the new copy is still in the folder or the skills folder lacks it: the install
 *                 stopped after moving the previous folder aside (a crash, or a marker that could not be written),
 *                 so the folder may hold the only copy,
 *   "replaced"    the swap finished (the new copy left the folder and is in place); removing the folder failed,
 *                 so it holds the replaced copy,
 *   "emptied"     marked as kept, but the previous folder was moved back: only the new copy and the marker remain,
 *   "unfinished"  an install stopped while copying (no previous folder),
 *   "unreadable"  the folder cannot be read (for example left by a run as another user).
 * They are reported, never deleted.
 */
export function leftovers(skillsDir) {
  let entries;
  try {
    entries = readdirSync(skillsDir, { withFileTypes: true });
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
  return entries
    .filter((e) => e.isDirectory() && e.name.startsWith(stagingPrefix()))
    .map((e) => {
      const path = join(skillsDir, e.name);
      try {
        const names = readdirSync(path);
        const skills = names.filter((n) => n.endsWith(PREVIOUS_SUFFIX)).map((n) => n.slice(0, -PREVIOUS_SUFFIX.length));
        const previous = skills.map((n) => join(path, `${n}${PREVIOUS_SUFFIX}`));
        const restoreTo = skills.map((n) => join(skillsDir, n));
        const marked = names.includes(KEPT_MARKER);
        let kind;
        if (!previous.length) kind = marked ? "emptied" : "unfinished";
        else if (marked) kind = "kept";
        else kind = skills.every((n) => !names.includes(n) && existsSync(join(skillsDir, n))) ? "replaced" : "interrupted";
        return { path, kind, previous, restoreTo };
      } catch (err) {
        return { path, kind: "unreadable", previous: [], restoreTo: [], error: err.code ?? err.message };
      }
    });
}

/** One sentence per leftover, for install, uninstall and list. */
export function describeLeftover({ path, kind, previous, restoreTo = [], error }) {
  const moves = previous.map((p, i) => (restoreTo[i] ? `${p} (move it back to ${restoreTo[i]})` : p)).join(", ");
  switch (kind) {
    case "kept":
      return `an earlier install could not put a folder back; it is kept at ${moves}, or delete it yourself`;
    case "interrupted":
      return `an earlier install stopped after moving a folder aside; it is kept at ${moves}, or delete it yourself`;
    case "replaced":
      return `an earlier install finished but could not remove its staging folder ${path}; it holds the replaced copy (${previous.join(", ")}): delete it when you no longer need it`;
    case "emptied":
      return `the staging folder ${path} of an earlier install no longer holds a previous folder (only the new copy and its marker remain): delete it`;
    case "unreadable":
      return `cannot read the staging folder ${path} (${error}); it may have been left by a run as another user: check it and delete it yourself`;
    default:
      return `an unfinished staging folder from an earlier install is at ${path}; delete it when no install is running`;
  }
}

/**
 * The leftovers of a skills folder for reports: {leftovers: [{...leftover, warning}], warning?}. A skills folder
 * that does not exist has none; any other failure to look (a folder that cannot be listed) becomes `warning`, so
 * it neither hides leftovers silently nor stops the report. Folders in `exclude` (this run's own) are left out.
 */
export function leftoverReport(skillsDir, { exclude = new Set(), realpath = realpathSync } = {}) {
  let dir = skillsDir;
  try {
    dir = realpath(skillsDir);
  } catch (e) {
    if (e.code === "ENOENT") return { leftovers: [] };
    // look through the path as given
  }
  const skip = new Set([...exclude].map((p) => basename(p))); // mkdtemp names are unique; the parent may be a link
  try {
    return {
      leftovers: leftovers(dir)
        .filter(({ path }) => !skip.has(basename(path)))
        .map((left) => ({ ...left, warning: describeLeftover(left) })),
    };
  } catch (e) {
    if (e.code === "ENOENT") return { leftovers: [] };
    return { leftovers: [], warning: `could not check ${skillsDir} for folders left by earlier installs: ${e.message}` };
  }
}

/** Leftover warnings as result rows of install and uninstall. */
function leftoverResults(ops, skillsDir, exclude) {
  const report = leftoverReport(skillsDir, { exclude, realpath: ops.realpathSync });
  const rows = report.leftovers.map((left) => ({ skill: null, action: "warning", path: left.path, warning: left.warning }));
  if (report.warning) rows.push({ skill: null, action: "warning", path: skillsDir, warning: report.warning });
  return rows;
}

/** Move a folder; across file systems (EXDEV) copy it and remove the source instead. */
function moveDir(ops, from, to) {
  try {
    ops.renameSync(from, to);
  } catch (e) {
    if (e.code !== "EXDEV") throw e;
    try {
      ops.cpSync(from, to, { recursive: true });
    } catch (copyError) {
      ops.rmSync(to, { recursive: true, force: true }); // no half-copied skill left where agents look
      throw copyError;
    }
    ops.rmSync(from, { recursive: true, force: true });
  }
}

/**
 * Install (or update) skills. Returns [{skill, action, path, from?, to, reason?, warning?}]; changes nothing when
 * dryRun. The new copy is staged inside the real skills folder under a dot-folder (two levels below it, so no agent
 * loads it as a skill), then swapped in; if the swap fails, the previous folder is put back.
 * `ops` replaces the file-system calls (tests simulate failures with it).
 */
export function install({ target, skills: names, force = false, dryRun = false, ops = DEFAULT_OPS, source = SKILLS_DIR }) {
  const { version, name: packageName } = packageInfo();
  const results = [];
  const thisRun = new Set(); // staging folders this run left behind (already reported with their skill)
  for (const skill of selectSkills(names, source)) {
    const found = inspectInstalled(target.skillsDir, skill.name);
    const result = { skill: skill.name, path: found.path, to: version };
    if (found.state === "foreign" && !force) {
      results.push({ ...result, action: "refused", reason: "a folder with this name exists and was not installed by this package (use --force to replace it)" });
      continue;
    }
    if (found.state === "ours" && found.version === version && !force) {
      results.push({ ...result, action: "unchanged", from: found.version });
      continue;
    }
    const action = found.state === "missing" ? "installed" : found.state === "ours" ? "updated" : "replaced";
    const entry = { ...result, action, from: found.version };
    results.push(entry);
    if (dryRun) continue;
    let work = null;
    let keepWork = false;
    try {
      ops.mkdirSync(target.skillsDir, { recursive: true });
      const skillsDir = ops.realpathSync(target.skillsDir); // a symlinked skills folder: stage where its files are
      const finalPath = join(skillsDir, skill.name);
      // A new, unique folder for this skill and this attempt: nothing that existed before is ever removed.
      work = ops.mkdtempSync(join(skillsDir, stagingPrefix()));
      const staging = join(work, skill.name);
      const previous = `${staging}${PREVIOUS_SUFFIX}`;
      ops.cpSync(skill.dir, staging, { recursive: true });
      ops.writeFileSync(join(staging, MARKER), `${JSON.stringify({ package: packageName, version, skill: skill.name }, null, 2)}\n`);
      const hadPrevious = ops.existsSync(finalPath);
      if (hadPrevious) ops.renameSync(finalPath, previous);
      try {
        moveDir(ops, staging, finalPath);
      } catch (swapError) {
        if (hadPrevious) {
          try {
            ops.renameSync(previous, finalPath);
          } catch (restoreError) {
            keepWork = true;
            try {
              ops.writeFileSync(join(work, KEPT_MARKER), `${JSON.stringify({ skill: skill.name, previous, reason: restoreError.message }, null, 2)}\n`);
            } catch {
              // the folder is kept either way; without the marker it is reported as holding a replaced copy
            }
            throw new Error(`${swapError.message}; the previous folder could not be put back (${restoreError.message}) and is kept at ${previous}`);
          }
        }
        throw swapError;
      }
    } catch (e) {
      entry.action = "failed";
      entry.reason = keepWork ? e.message : `nothing changed: ${e.message}`;
      if (keepWork) {
        thisRun.add(work);
        work = null; // keep it: it holds the user's previous folder
      }
    } finally {
      if (work && !keepWork) {
        try {
          // Windows: a virus scanner or the indexer may hold a file for a moment (EBUSY, EPERM).
          ops.rmSync(work, { recursive: true, force: true, maxRetries: process.platform === "win32" ? 5 : 0, retryDelay: 100 });
        } catch (e) {
          thisRun.add(work);
          entry.warning = `could not remove the temporary folder ${work}: ${e.message}`;
        }
      }
    }
  }
  if (!dryRun) results.push(...leftoverResults(ops, target.skillsDir, thisRun));
  return results;
}

/** Remove skills this package installed. Returns [{skill, action, path, reason?}]; changes nothing when dryRun. */
export function uninstall({ target, skills: names, force = false, dryRun = false, source = SKILLS_DIR }) {
  const results = [];
  for (const skill of selectSkills(names, source)) {
    const found = inspectInstalled(target.skillsDir, skill.name);
    if (found.state === "missing") {
      results.push({ skill: skill.name, path: found.path, action: "absent" });
    } else if (found.state === "foreign" && !force) {
      results.push({ skill: skill.name, path: found.path, action: "refused", reason: "not installed by this package (use --force to remove it anyway)" });
    } else {
      results.push({ skill: skill.name, path: found.path, action: "removed", from: found.version });
      if (!dryRun) rmSync(found.path, { recursive: true, force: true });
    }
  }
  results.push(...leftoverResults(DEFAULT_OPS, target.skillsDir, new Set()));
  return results;
}

/** The bundled skills and their state in the target. */
export function list({ target, source = SKILLS_DIR }) {
  const { version } = packageInfo();
  return bundledSkills(source).map((skill) => {
    const found = inspectInstalled(target.skillsDir, skill.name);
    return { skill: skill.name, bundled: version, state: found.state, installed: found.version, path: found.path };
  });
}
