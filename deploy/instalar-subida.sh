#!/usr/bin/env bash
# instalar-subida: instala en el servidor la subida diaria de backups a Google Drive.
#
# Uso (desde la carpeta del repo en el servidor, ej. /opt/gastos_web):
#   sudo bash deploy/instalar-subida.sh
#
# Es seguro correrlo más de una vez: solo reemplaza los scripts y las unidades de systemd.
# No toca la configuración de rclone ni la red (eso se hace a mano, ver deploy/COPIA_NUBE.md).

set -euo pipefail

# Debe correr como root
if [ "$(id -u)" -ne 0 ]; then
  echo "Corré este script con sudo." >&2
  exit 2
fi

# Carpeta donde está este script (deploy/)
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Para que el instalador avise si falta rclone
if ! command -v rclone >/dev/null 2>&1; then
  echo "AVISO: rclone no está instalado. Instalalo mientras el servidor tenga internet: sudo apt install -y rclone" >&2
fi

# 1. Scripts ejecutables en /usr/local/bin (sin la extensión .sh)
install -m 755 "$AQUI/ventana-internet.sh" /usr/local/bin/ventana-internet
install -m 755 "$AQUI/subir-backups.sh"    /usr/local/bin/subir-backups

# 2. Carpeta de configuración (token de rclone, solo root) y de estado
install -d -m 700 -o root -g root /etc/gastos_web
install -d -m 755 -o root -g root /var/lib/gastos_web

# 3. Unidades de systemd
install -m 644 "$AQUI/gastos-subida.service" /etc/systemd/system/gastos-subida.service
install -m 644 "$AQUI/gastos-subida.timer"   /etc/systemd/system/gastos-subida.timer
systemctl daemon-reload
systemctl enable --now gastos-subida.timer

echo
echo "Instalado. Próximos pasos (guía: deploy/COPIA_NUBE.md):"
echo "  1. Configurar rclone:  sudo rclone config --config /etc/gastos_web/rclone.conf"
echo "  2. Probar a mano:      sudo /usr/local/bin/subir-backups"
echo "  3. Quitar la ruta por defecto del netplan y probar:  sudo ventana-internet /usr/local/bin/subir-backups"
echo
systemctl list-timers gastos-subida.timer --no-pager || true
