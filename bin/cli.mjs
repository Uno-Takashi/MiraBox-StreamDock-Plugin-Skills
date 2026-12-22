#!/usr/bin/env node
// mirabox-streamdock-plugin-skills: install the bundled agent skills into Claude Code or another agent.
// Node.js 18+, no dependencies, no network access, no prompts.

import { AGENTS, install, leftoverReport, list, packageInfo, resolveTarget, uninstall, UsageError } from "../lib/installer.mjs";

const HELP = `Usage: npx mirabox-streamdock-plugin-skills <command> [options]

Installs the skills for building MiraBox Stream Dock plugins (unofficial, not affiliated with MiraBox) into
an agent's skills folder.

Commands:
  install     copy the skills into the skills folder (updates a copy this package installed earlier)
  list        show the bundled skills and what is installed in the skills folder
  uninstall   remove the skills this package installed

Options:
  --agent <name>   claude (default): ~/.claude/skills, or $CLAUDE_CONFIG_DIR/skills when that is set
                   agents: ~/.agents/skills, read by Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode and others
  --project        use the current project's folder instead (.claude/skills or .agents/skills)
  --dir <path>     use this skills folder instead
  --skill <name>   only this skill (repeatable); default: all bundled skills
  --force          replace or remove a folder of the same name that this package did not install,
                   or reinstall the same version
  --dry-run        print what would happen and change nothing
  --json           print the result as JSON
  -h, --help       show this help
  -v, --version    show the version

Exit codes: 0 done, 1 something was refused or failed (see the message: a failed install puts the previous folder
back, or, if even that fails, keeps it and prints where), 2 usage error.

Examples:
  npx mirabox-streamdock-plugin-skills install
  npx mirabox-streamdock-plugin-skills install --project --dry-run
  npx mirabox-streamdock-plugin-skills install --agent agents
  npx mirabox-streamdock-plugin-skills uninstall`;

function parse(argv) {
  const options = { command: null, agent: "claude", project: false, dir: null, skills: [], force: false, dryRun: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length || argv[i + 1].startsWith("--")) throw new UsageError(`${arg} needs a value`);
      return argv[++i];
    };
    if (arg === "-h" || arg === "--help") options.help = true;
    else if (arg === "-v" || arg === "--version") options.version = true;
    else if (arg === "--agent") options.agent = value();
    else if (arg === "--project") options.project = true;
    else if (arg === "--dir") options.dir = value();
    else if (arg === "--skill") options.skills.push(value());
    else if (arg === "--force") options.force = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--json") options.json = true;
    else if (arg.startsWith("-")) throw new UsageError(`unknown option ${arg}`);
    else if (!options.command) options.command = arg;
    else throw new UsageError(`unexpected argument ${arg}`);
  }
  if (options.dir && options.project) throw new UsageError("use either --project or --dir, not both");
  if (!(options.agent in AGENTS)) throw new UsageError(`unknown agent "${options.agent}"; use ${Object.keys(AGENTS).join(" or ")}`);
  return options;
}

const VERBS = {
  installed: "installed",
  updated: "updated",
  replaced: "replaced (--force)",
  unchanged: "already installed, unchanged",
  refused: "refused",
  failed: "failed",
  removed: "removed",
  absent: "not installed",
  warning: "warning",
};

function main(argv) {
  let options;
  try {
    options = parse(argv);
  } catch (e) {
    console.error(`error: ${e.message}\n\n${HELP}`);
    return 2;
  }
  if (options.version) {
    console.log(packageInfo().version);
    return 0;
  }
  if (options.help || !options.command || options.command === "help") {
    console.log(HELP);
    return options.command || options.help ? 0 : 2;
  }
  try {
    const target = resolveTarget(options);
    if (options.command === "list") {
      const rows = list({ target });
      const report = leftoverReport(target.skillsDir);
      if (options.json) console.log(JSON.stringify({ target: target.skillsDir, skills: rows, ...report }, null, 2));
      else {
        console.log(`Skills folder: ${target.skillsDir} (${target.description})`);
        for (const row of rows) {
          const state = row.state === "ours" ? `installed ${row.installed}` : row.state === "foreign" ? "a different folder of this name exists" : "not installed";
          console.log(`  ${row.skill}  bundled ${row.bundled}, ${state}`);
        }
        for (const l of report.leftovers) console.log(`warning: ${l.warning}`);
        if (report.warning) console.log(`warning: ${report.warning}`);
      }
      return 0;
    }
    if (options.command !== "install" && options.command !== "uninstall") throw new UsageError(`unknown command ${options.command}`);
    const run = options.command === "install" ? install : uninstall;
    const results = run({ target, skills: options.skills, force: options.force, dryRun: options.dryRun });
    if (options.json) console.log(JSON.stringify({ target: target.skillsDir, dryRun: options.dryRun, results }, null, 2));
    else {
      const prefix = options.dryRun ? "[dry run] would be " : "";
      for (const r of results) {
        if (r.action === "warning") {
          console.log(`warning: ${r.warning}`);
          continue;
        }
        const versions = r.action === "updated" ? ` (${r.from} -> ${r.to})` : r.action === "installed" ? ` (${r.to})` : "";
        console.log(`${prefix}${VERBS[r.action]}: ${r.skill}${versions} at ${r.path}${r.reason ? `\n  ${r.reason}` : ""}${r.warning ? `\n  warning: ${r.warning}` : ""}`);
      }
      if (options.command === "install" && !options.dryRun && results.some((r) => ["installed", "updated", "replaced"].includes(r.action))) {
        console.log("Start a new agent session (or restart it) to pick up the skills.");
      }
    }
    return results.some((r) => r.action === "refused" || r.action === "failed") ? 1 : 0;
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`error: ${e.message}`);
      return 2;
    }
    console.error(`error: ${e.message}`);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
