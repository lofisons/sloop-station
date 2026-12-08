#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Installs m-jolnir for this user: the "m-jolnir" command, a menu entry and its icon (~/.local).
set -euo pipefail
HERE="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
BIN="$HOME/.local/bin"; APPS="$HOME/.local/share/applications"; ICONS="$HOME/.local/share/icons/hicolor"
mkdir -p "$BIN" "$APPS" "$ICONS/scalable/apps" "$ICONS/512x512/apps"
ln -sf "$HERE/bin/m-jolnir" "$BIN/m-jolnir"
cp "$HERE/assets/icon.svg" "$ICONS/scalable/apps/m-jolnir.svg"
cp "$HERE/assets/icon-512.png" "$ICONS/512x512/apps/m-jolnir.png"
sed "s|^Exec=.*|Exec=$BIN/m-jolnir|" "$HERE/packaging/m-jolnir.desktop" > "$APPS/m-jolnir.desktop"
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" || true
echo "Listo: busca m-jolnir en tu menú, o ejecuta: m-jolnir"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "(Añade $BIN a tu PATH para usar el comando en la terminal.)";; esac
