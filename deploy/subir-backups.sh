#!/usr/bin/env bash
# subir-backups: copia los backups de la base (.dump) a Google Drive con rclone y verifica que quedaron bien.
#
# Está pensado para correr DENTRO de una ventana de internet (el servidor no tiene salida el resto del tiempo):
#   sudo ventana-internet /usr/local/bin/subir-backups
# La tarea programada gastos-subida.timer lo hace todas las noches. Se puede correr a mano con el mismo comando.
#
# Qué hace, en orden:
#   1. Revisa que haya backups, que el más nuevo no esté vacío y que no sea viejo.
#   2. Sube los .dump que falten o hayan cambiado (nunca borra nada de la carpeta del servidor).
#   3. Verifica que cada .dump local exista en Drive con el mismo contenido.
#   4. Borra de Drive los backups más viejos que RETENCION_DIAS (van a la papelera de Drive).
#   5. Guarda el resultado en ESTADO y en el registro del sistema (journalctl -t subir-backups).
#
# Códigos de salida: 0 todo bien; 10 no hay backups; 11 el más nuevo está vacío; 12 falló la subida;
#                    13 falló la verificación.

set -uo pipefail

# --- 1. Configuración (se cambia con variables de entorno o en /etc/default/subir-backups) ---
[ -r /etc/default/subir-backups ] && . /etc/default/subir-backups
ORIGEN="${ORIGEN:-/var/backups/gastos_web}"                    # carpeta de backups (BACKUP_DIR del .env)
DESTINO="${DESTINO:-gdrive:gastos_web_backups}"                # remoto de rclone y carpeta en Drive
CONFIG_RCLONE="${CONFIG_RCLONE:-/etc/gastos_web/rclone.conf}"  # configuración de rclone (con el token; solo root)
RETENCION_DIAS="${RETENCION_DIAS:-180}"                        # días que se guardan en Drive (0 = no borrar nunca)
ANTIGUEDAD_MAX_HORAS="${ANTIGUEDAD_MAX_HORAS:-36}"             # avisa si el backup más nuevo es más viejo que esto
ESTADO="${ESTADO:-/var/lib/gastos_web/ultima-subida.txt}"      # resultado de la última corrida
RCLONE="${RCLONE:-rclone}"

# Opciones comunes de rclone: solo los .dump de la carpeta principal
OPCIONES=(--config "$CONFIG_RCLONE" --include "*.dump" --max-depth 1)

# Escribe en el registro del sistema y en la pantalla
registrar() {
  logger -t subir-backups -- "$*" 2>/dev/null || true
  echo "[subir-backups] $*" >&2
}

# Guarda el resultado de esta corrida (se puede leer con: cat /var/lib/gastos_web/ultima-subida.txt)
guardar_estado() {
  local resultado="$1" detalle="$2"
  mkdir -p "$(dirname "$ESTADO")" 2>/dev/null || true
  {
    echo "fecha=$(date '+%Y-%m-%d %H:%M:%S')"
    echo "resultado=$resultado"
    echo "detalle=$detalle"
  } > "$ESTADO" 2>/dev/null || true
}

# Termina con error: lo registra, lo guarda y sale con el código indicado
fallar() {
  local codigo="$1" mensaje="$2"
  registrar "ERROR: $mensaje"
  guardar_estado "ERROR" "$mensaje"
  exit "$codigo"
}

# --- 2. Revisar los backups locales ---
shopt -s nullglob
archivos=("$ORIGEN"/*.dump)
shopt -u nullglob
[ "${#archivos[@]}" -gt 0 ] || fallar 10 "no hay ningún .dump en $ORIGEN"

# El más nuevo es el último por fecha de modificación
mas_nuevo="$(ls -1t "${archivos[@]}" | head -n 1)"
[ -s "$mas_nuevo" ] || fallar 11 "el backup más nuevo está vacío: $(basename "$mas_nuevo")"

horas=$(( ($(date +%s) - $(stat -c %Y "$mas_nuevo")) / 3600 ))
aviso=""
if [ "$horas" -gt "$ANTIGUEDAD_MAX_HORAS" ]; then
  aviso="el backup más nuevo ($(basename "$mas_nuevo")) tiene $horas horas: revisá la pantalla Respaldos"
  registrar "AVISO: $aviso"
fi

# --- 3. Subir lo que falte o haya cambiado (compara por contenido) ---
registrar "Subiendo ${#archivos[@]} archivos de $ORIGEN a $DESTINO"
if ! "$RCLONE" copy "$ORIGEN" "$DESTINO" "${OPCIONES[@]}" --checksum --retries 3; then
  fallar 12 "rclone no pudo subir los backups (revisá el token y la conexión)"
fi

# --- 4. Verificar: todo .dump local tiene que estar en Drive igual ---
if ! "$RCLONE" check "$ORIGEN" "$DESTINO" "${OPCIONES[@]}" --one-way; then
  fallar 13 "la verificación encontró diferencias entre el servidor y Drive"
fi

# --- 5. Retención: borrar de Drive lo más viejo que RETENCION_DIAS ---
# Un fallo acá no invalida la subida: solo se avisa.
if [ "$RETENCION_DIAS" -gt 0 ]; then
  if ! "$RCLONE" delete "$DESTINO" "${OPCIONES[@]}" --min-age "${RETENCION_DIAS}d"; then
    aviso="${aviso:+$aviso; }no se pudieron borrar los backups viejos de Drive"
    registrar "AVISO: no se pudieron borrar los backups viejos de Drive"
  fi
fi

# --- 6. Resultado ---
detalle="${#archivos[@]} archivos verificados; el más nuevo: $(basename "$mas_nuevo")"
if [ -n "$aviso" ]; then
  guardar_estado "AVISO" "$detalle; $aviso"
else
  guardar_estado "OK" "$detalle"
fi
registrar "Listo: $detalle"
exit 0
