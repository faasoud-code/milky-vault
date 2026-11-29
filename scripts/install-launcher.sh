#!/usr/bin/env bash
# Installs the `vault` terminal command and an app-menu entry for Milky Vault.
# Run it again any time; it just overwrites its own two files.
#   bash scripts/install-launcher.sh      (or: npm run install-launcher)
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_DIR="$HOME/.local/bin"
DESKTOP_DIR="$HOME/.local/share/applications"
mkdir -p "$BIN_DIR" "$DESKTOP_DIR"

# 1. The `vault` command.
cat > "$BIN_DIR/vault" <<SCRIPT
#!/usr/bin/env bash
# Opens Milky Vault (installed by $APP_DIR/scripts/install-launcher.sh).
#   vault          open the app (the terminal stays free)
#   vault --fg     run in this terminal and show its log messages
#   vault --demo   show a big fake galaxy to test the looks (your notes are not touched)
APP_DIR="$APP_DIR"
export PATH="\$HOME/.local/bin:\$PATH"
LOG_DIR="\$HOME/.cache/milky-vault"
mkdir -p "\$LOG_DIR"

# Rebuild automatically when the app's code changed since the last build.
if [ ! -f "\$APP_DIR/out/main/index.js" ] || [ -n "\$(find "\$APP_DIR/src" "\$APP_DIR/package.json" -newer "\$APP_DIR/out/main/index.js" -print -quit)" ]; then
  echo "Updating Milky Vault..."
  (cd "\$APP_DIR" && npm run build >"\$LOG_DIR/build.log" 2>&1) || {
    echo "Build failed. Details: \$LOG_DIR/build.log"
    exit 1
  }
fi

ELECTRON="\$APP_DIR/node_modules/.bin/electron"
if [ "\${1:-}" = "--fg" ]; then
  shift
  exec "\$ELECTRON" "\$APP_DIR" "\$@"
fi
setsid -f "\$ELECTRON" "\$APP_DIR" "\$@" >"\$LOG_DIR/app.log" 2>&1 </dev/null
SCRIPT
chmod +x "$BIN_DIR/vault"

# 2. The app-menu entry (shows up in rofi / dmenu / the Mint menu).
cat > "$DESKTOP_DIR/milky-vault.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Milky Vault
GenericName=Knowledge Vault
Comment=Your notes as a living Milky Way
Exec=$BIN_DIR/vault %U
Icon=$APP_DIR/resources/icon.png
Terminal=false
Categories=Office;
StartupWMClass=milky-vault
Keywords=notes;vault;study;galaxy;
DESKTOP
command -v update-desktop-database >/dev/null && update-desktop-database "$DESKTOP_DIR" 2>/dev/null || true

echo "Installed:"
echo "  $BIN_DIR/vault                 (type 'vault' in a terminal)"
echo "  $DESKTOP_DIR/milky-vault.desktop (app menu entry)"
