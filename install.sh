#!/bin/bash
# Installs Omanative (NativeScript for Omarchy) for the current user:
#   - the kit at ~/.local/share/omanative (this checkout, or a clone of it)
#   - `omanative` on PATH (~/.local/bin)
#   - Node + npm through mise when missing (no sudo)
#   - Omarchy menu → NativeScript (New app…, Doctor)
#
#   curl -fsSL <raw url>/install.sh | bash      or      ./install.sh
set -euo pipefail

# The kit itself; installed apps live beside it in ~/.local/share/omanative/apps.
KIT_HOME="${XDG_DATA_HOME:-$HOME/.local/share}/omanative/kit"
BIN="$HOME/.local/bin"
REPO_URL="${OMANATIVE_REPO:-https://github.com/triniwiz/omanative.git}"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"

say() { printf '\033[36m›\033[0m %s\n' "$*"; }
ok() { printf '\033[32m✓\033[0m %s\n' "$*"; }

# 1. The kit
if [[ -n $SRC && -f $SRC/packages/omanative/package.json ]]; then
  if [[ $SRC != "$KIT_HOME" ]]; then
    say "Copying the kit to $KIT_HOME"
    mkdir -p "$KIT_HOME"
    rsync -a --delete --exclude node_modules --exclude platforms --exclude .ns-vite-build "$SRC/" "$KIT_HOME/"
  fi
elif [[ -d $KIT_HOME/.git ]]; then
  say "Updating $KIT_HOME"
  git -C "$KIT_HOME" pull --ff-only
else
  say "Cloning $REPO_URL"
  git clone --depth 1 "$REPO_URL" "$KIT_HOME"
fi
ok "Kit at $KIT_HOME"

# 2. Node + npm
if ! command -v npm >/dev/null 2>&1; then
  if command -v mise >/dev/null 2>&1; then
    say "Installing Node 24 with mise"
    mise use -g node@24 >/dev/null
    export PATH="$HOME/.local/share/mise/shims:$PATH"
  else
    echo "npm is missing: install Node.js (e.g. 'sudo pacman -S nodejs npm') and run this again" >&2
    exit 1
  fi
fi
ok "Node $(node -v), npm $(npm -v)"

# 3. The CLI
mkdir -p "$BIN"
ln -sf "$KIT_HOME/packages/omanative/cli/omanative.mjs" "$BIN/omanative"
chmod +x "$KIT_HOME/packages/omanative/cli/omanative.mjs"
ok "omanative → $BIN/omanative"

# 4. Omarchy menu: NativeScript → New app…, Doctor (kept current by every `omanative install`)
"$BIN/omanative" setup

command -v omarchy-notification-send >/dev/null &&
  omarchy-notification-send -g "󰣇" "Omanative installed" "Omarchy menu → NativeScript → New app…, or run: omanative new" >/dev/null 2>&1 || true

cat <<EOF

  $(printf '\033[1m')Omanative is ready.$(printf '\033[0m')

  omanative new "My App"              scaffold (app, utility or helper)
  omanative doctor                    check the toolchain

  Or: Omarchy menu (Super + Space) → NativeScript → New app…
EOF
