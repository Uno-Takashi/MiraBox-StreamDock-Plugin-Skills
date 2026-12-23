# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub's
[security advisories](https://github.com/Uno-Takashi/MiraBox-StreamDock-Plugin-Skills/security/advisories/new),
not in a public issue. You will get an answer within a week.

Relevant problems include: a script in the skill that could run unexpected commands, read files it should not,
send data anywhere or install code; instructions in the skill that would lead an agent to leak credentials or act
on a real device or service without the user's consent; and problems in the npm installer (writing outside the
chosen skills folder, removing folders it did not install).

## What the project does to stay safe

- The skill's scripts and the installer use only the Node.js standard library, make no network requests and never
  install anything. Besides the plugin under test, the only programs a script starts are a browser the user names
  with `svg-tools.mjs --browser` (headless, on local pages, with a throwaway profile and background networking
  off) and, from WSL, `wslpath` to translate paths for it. `npm run check` fails on unpinned package launchers, piped installs and credential-like
  strings in the plugin folder.
- The skill's ground rules forbid touching real services or devices from tests, require the user's consent for any
  real action, and forbid printing or committing secrets.
- npm releases are published from GitHub Actions with provenance (trusted publishing); GitHub Actions are pinned to
  commit SHAs and updated with a cooldown.

## Supported versions

Only the latest release receives fixes.
