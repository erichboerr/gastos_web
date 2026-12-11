#!/usr/bin/env bash
# ventana-internet: abre la salida a internet del servidor SOLO mientras corre un comando y la cierra siempre.
#
# El servidor arranca sin puerta de enlace (sin salida a internet). Este script agrega la ruta por defecto,
# espera a que haya conexión, ejecuta el comando que se le pasa y vuelve a quitar la ruta, aunque el comando
# falle, se corte con Ctrl+C o se pase de tiempo.
#
# Uso:
#   sudo ventana-internet COMANDO [argumentos...]
#
# Ejemplos:
#   sudo ventana-internet /usr/local/bin/subir-backups
#   sudo ventana-internet bash -c 'apt-get update && apt-get -y upgrade'
#
# Códigos de salida: el del comando; 2 uso incorrecto; 3 ya hay otra ventana abierta;
#                    4 no se pudo agregar la ruta; 5 no hubo conexión; 124 el comando superó el tiempo máximo.
# Registro: journalctl -t ventana-internet
# Si el servidor se apagara de golpe con la ventana abierta, la ruta no persiste: al reiniciar vuelve a estar cerrada.

set -uo pipefail

# --- 1. Configuración (se cambia con variables de entorno o en /etc/default/ventana-internet) ---
[ -r /etc/default/ventana-internet ] && . /etc/default/ventana-internet
GATEWAY="${GATEWAY:-192.168.1.1}"        # puerta de enlace (el router)
INTERFAZ="${INTERFAZ:-eno2}"             # interfaz de red del servidor
PRUEBA_IP="${PRUEBA_IP:-1.1.1.1}"        # destino con el que se comprueba la conexión
PRUEBA_PUERTO="${PRUEBA_PUERTO:-443}"
ESPERA_MAX="${ESPERA_MAX:-20}"           # segundos máximos esperando que haya conexión
TIEMPO_MAX="${TIEMPO_MAX:-1800}"         # segundos máximos que puede durar el comando (30 minutos)
BLOQUEO="${BLOQUEO:-/run/ventana-internet.lock}"

# Escribe en el registro del sistema y en la pantalla
registrar() {
  logger -t ventana-internet -- "$*" 2>/dev/null || true
  echo "[ventana-internet] $*" >&2
}

# --- 2. Comprobaciones previas ---
if [ "$(id -u)" -ne 0 ]; then
  echo "Ejecutalo con sudo: sudo ventana-internet COMANDO [argumentos...]" >&2
  exit 2
fi
if [ $# -lt 1 ]; then
  echo "Falta el comando. Ejemplo: sudo ventana-internet apt-get update" >&2
  exit 2
fi

# Una sola ventana a la vez: el segundo intento falla en lugar de cerrar la ruta del primero
exec 9>"$BLOQUEO"
if ! flock -n 9; then
  registrar "Ya hay otra ventana abierta: no se abre una segunda"
  exit 3
fi

# --- 3. Cierre garantizado ---
# ABRIO vale 1 solo si ESTE script agregó la ruta; si el servidor ya estaba conectado no se quita nada.
ABRIO=0
cerrar() {
  if [ "$ABRIO" -eq 1 ]; then
    ip route del default via "$GATEWAY" dev "$INTERFAZ" 2>/dev/null || true
    ABRIO=0
    registrar "Ventana cerrada"
  fi
}
trap cerrar EXIT                                       # cualquier salida normal o por error
trap 'registrar "Interrumpida"; exit 130' INT TERM HUP # Ctrl+C, kill, cierre de la sesión SSH

# --- 4. Abrir la ventana ---
if [ -n "$(ip route show default)" ]; then
  registrar "El servidor ya tiene ruta a internet: no se abre ni se cierra nada"
else
  if ! ip route add default via "$GATEWAY" dev "$INTERFAZ"; then
    registrar "No se pudo agregar la ruta por defecto (puerta de enlace $GATEWAY, interfaz $INTERFAZ)"
    exit 4
  fi
  ABRIO=1
  registrar "Ventana abierta (puerta de enlace $GATEWAY por $INTERFAZ)"
fi

# --- 5. Esperar a que haya conexión (prueba con una conexión TCP, no con ping) ---
hay_conexion() {
  timeout 2 bash -c "exec 3<>/dev/tcp/$PRUEBA_IP/$PRUEBA_PUERTO" 2>/dev/null
}
conectado=0
for ((i = 0; i < ESPERA_MAX; i++)); do
  if hay_conexion; then conectado=1; break; fi
  sleep 1
done
if [ "$conectado" -ne 1 ]; then
  registrar "Sin conexión después de ${ESPERA_MAX}s: ¿el router tiene internet?"
  exit 5
fi

# --- 6. Ejecutar el comando con límite de tiempo ---
# --foreground permite que comandos interactivos (como apt pidiendo confirmación) sigan funcionando
registrar "Ejecutando: $*"
timeout --foreground "$TIEMPO_MAX" "$@"
CODIGO=$?
if [ "$CODIGO" -eq 124 ]; then
  registrar "El comando superó los ${TIEMPO_MAX}s y se cortó"
fi
registrar "El comando terminó con código $CODIGO"
exit "$CODIGO"
