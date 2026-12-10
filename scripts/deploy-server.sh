#!/usr/bin/env bash
# Actualiza la app en tu servidor (por ejemplo un contenedor LXC en Proxmox con nginx y Tailscale).
# Uso: bash scripts/deploy-server.sh [carpeta-web]   (por defecto /var/www/html)
# Descarga la última versión de main, la compila y copia el resultado a la carpeta que sirve nginx.
set -euo pipefail

WEB_DIR="${1:-/var/www/html}"
cd "$(dirname "$0")/.."

echo "→ Descargando la última versión…"
git fetch origin main
git checkout main
git pull --ff-only origin main

echo "→ Instalando dependencias…"
npm ci

echo "→ Probando y compilando…"
npm test
npm run build

echo "→ Publicando en $WEB_DIR…"
mkdir -p "$WEB_DIR"
if command -v rsync >/dev/null; then
  # rsync además borra los archivos de versiones anteriores.
  rsync -a --delete dist/ "$WEB_DIR/"
else
  cp -r dist/. "$WEB_DIR/"
fi

echo "✅ Listo. Abre la app; aparecerá el aviso \"Hay una versión nueva\" para actualizar."
