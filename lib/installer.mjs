// Install, list and remove the bundled skills in an agent's skills folder. Node.js 18+, standard library only.
//
// Each installed skill folder gets a marker file naming this package and version, so updates replace only
// folders this package installed and uninstall never removes someone else's skill without --force.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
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

function selectSkills(names) {
  const all = bundledSkills();
  if (!names || names.length === 0) return all;
  const unknown = names.filter((n) => !all.some((s) => s.name === n));
  if (unknown.length) throw new UsageError(`unknown skill ${unknown.join(", ")}; bundled: ${all.map((s) => s.name).join(", ")}`);
  return all.filter((s) => names.includes(s.name));
}

/** Install (or update) skills. Returns [{skill, action, path, from?, to, reason?}]; changes nothing when dryRun. */
export function install({ target, skills: names, force = false, dryRun = false }) {
  const { version, name: packageName } = packageInfo();
  const results = [];
  for (const skill of selectSkills(names)) {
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
    results.push({ ...result, action, from: found.version });
    if (dryRun) continue;
    mkdirSync(target.skillsDir, { recursive: true });
    // Stage next to the skills folder, not inside it, so an interrupted install never leaves a second copy of the
    // skill where agents look for skills. The final step is a rename on the same file system.
    const work = join(dirname(target.skillsDir), `.${packageName}-${process.pid}`);
    const staging = join(work, "new");
    const old = join(work, "old");
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    try {
      cpSync(skill.dir, staging, { recursive: true });
      writeFileSync(join(staging, MARKER), `${JSON.stringify({ package: packageName, version, skill: skill.name }, null, 2)}\n`);
      if (found.state !== "missing") renameSync(found.path, old);
      renameSync(staging, found.path);
    } finally {
      try {
        rmSync(work, { recursive: true, force: true });
      } catch (e) {
        results[results.length - 1].warning = `could not remove the temporary folder ${work}: ${e.message}`;
      }
    }
  }
  return results;
}

/** Remove skills this package installed. Returns [{skill, action, path, reason?}]; changes nothing when dryRun. */
export function uninstall({ target, skills: names, force = false, dryRun = false }) {
  const results = [];
  for (const skill of selectSkills(names)) {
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
  return results;
}

/** The bundled skills and their state in the target. */
export function list({ target }) {
  const { version } = packageInfo();
  return bundledSkills().map((skill) => {
    const found = inspectInstalled(target.skillsDir, skill.name);
    return { skill: skill.name, bundled: version, state: found.state, installed: found.version, path: found.path };
  });
}
