#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

REPO="$HOME/projects/ai-companion-affiliate"
BACKUP_DIR="$HOME/.pro_admin_data/git_backups"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

[ -d "$REPO/.git" ] || { echo "[GAGAL] Repo tiada"; exit 1; }

TS="$(date +%Y%m%d_%H%M%S)"
git -C "$REPO" bundle create "$BACKUP_DIR/candy_auto_${TS}.bundle" --all
chmod 600 "$BACKUP_DIR/candy_auto_${TS}.bundle"

# Semak sintaks modul JS yang wujud
while IFS= read -r -d '' jsfile; do
  node --check "$jsfile"
done < <(find "$REPO/config" "$REPO/routes" "$REPO/services" "$REPO/telemetry" -type f -name '*.js' -print0 2>/dev/null || true)

# Muat semula hanya proses port 3000 jika berdaftar di PM2
if command -v pm2 >/dev/null 2>&1; then
  if pm2 jlist 2>/dev/null | grep -q '"ai-companion-affiliate"'; then
    pm2 reload ai-companion-affiliate --update-env || true
  fi
fi

echo "[OK] Semakan sintaks & sandaran selesai ($TS)"
