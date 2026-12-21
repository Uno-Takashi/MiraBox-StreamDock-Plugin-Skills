#!/usr/bin/env bash
# Runs once after the dev container is created.
set -euo pipefail

cd "$(dirname "$0")/.."

# A named volume may be created owned by root.
if [[ -d "$HOME/.npm" && ! -w "$HOME/.npm" ]]; then
  sudo chown -R "$(id -u):$(id -g)" "$HOME/.npm"
fi

# The bind-mounted workspace may belong to another UID than the container user.
git config --global --add safe.directory "$(pwd)" || true

# Use gh as git's credential helper (push over HTTPS with the host's gh login).
if gh auth status >/dev/null 2>&1; then
  gh auth setup-git || true
fi

echo "==> Node dependencies (npm ci)"
npm ci

# The host's Claude settings run commands through rtk. If the feature failed, install a pass-through shim so
# the hooks keep working.
if ! command -v rtk >/dev/null 2>&1; then
  echo "==> rtk not found: installing a pass-through shim"
  sudo tee /usr/local/bin/rtk >/dev/null <<'SHIM'
#!/usr/bin/env bash
# Pass-through shim for environments without rtk: runs `rtk proxy <cmd>` / `rtk <cmd>` as is.
[[ "${1:-}" == "proxy" ]] && shift
if [[ "${1:-}" == "gain" || "${1:-}" == "discover" ]]; then
  echo "rtk shim: rtk itself is not installed here" >&2
  exit 0
fi
exec "$@"
SHIM
  sudo chmod +x /usr/local/bin/rtk
fi

echo "==> Tool versions"
node --version
npm --version
uv --version
gh --version | head -1
claude --version 2>/dev/null || true

echo "==> Quick check (npm run check)"
npm run check || true
