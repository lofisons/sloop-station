#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Installs SLOOP Station for this user: the "sloop-station" command, a menu entry and its icon (~/.local).
set -euo pipefail
HERE="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
BIN="$HOME/.local/bin"; APPS="$HOME/.local/share/applications"; ICONS="$HOME/.local/share/icons/hicolor"
mkdir -p "$BIN" "$APPS" "$ICONS/scalable/apps" "$ICONS/512x512/apps"
ln -sf "$HERE/bin/sloop-station" "$BIN/sloop-station"
cp "$HERE/assets/icon.svg" "$ICONS/scalable/apps/sloop-station.svg"
cp "$HERE/assets/icon-512.png" "$ICONS/512x512/apps/sloop-station.png"
sed "s|^Exec=.*|Exec=$BIN/sloop-station|" "$HERE/packaging/sloop-station.desktop" > "$APPS/sloop-station.desktop"
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" || true
echo "Done: find SLOOP Station in your menu, or run: sloop-station"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "(Add $BIN to your PATH to use the command in a terminal.)";; esac
