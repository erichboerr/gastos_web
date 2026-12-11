# Copia diaria de los backups a Google Drive

Cada noche el servidor sube sus backups a una carpeta de Google Drive (cuenta personal de Erich). El servidor no tiene salida a internet el resto del tiempo: una **ventana de internet** la abre solo mientras sube y la cierra siempre al terminar.

## Cómo funciona

```text
00:00  la aplicación hace el backup del día en /var/backups/gastos_web
00:30  gastos-subida.timer → gastos-subida.service
         └─ ventana-internet  agrega la ruta a internet (sin ella el servidor no sale)
              └─ subir-backups  rclone copy + rclone check → Google Drive
         └─ ventana-internet  quita la ruta, pase lo que pase
```

| Pieza | Para qué sirve |
| --- | --- |
| `ventana-internet.sh` | Abre la salida a internet solo mientras corre un comando; la cierra aunque falle o se corte. |
| `subir-backups.sh` | Sube los `.dump`, verifica que quedaron iguales y borra de Drive lo más viejo (180 días). |
| `gastos-subida.service` y `.timer` | Lo disparan cada noche a las 00:30; si el equipo estaba apagado, corre al encenderse. |
| `instalar-subida.sh` | Instala todo lo anterior en el servidor. |
| `copiar-backups.ps1` | Copia manual extra desde la PC (sigue sirviendo). |

Decisiones:

- Los backups **no van cifrados** (decisión de Erich). Contienen los datos del hogar y los hashes de contraseñas: la cuenta de Google debe ser personal y tener verificación en dos pasos.
- `rclone` usa el alcance `drive.file`: solo ve los archivos que él mismo sube, no el resto del Drive.
- El token queda en `/etc/gastos_web/rclone.conf`, legible solo por root.

## 1. En la PC: instalar rclone

Solo se necesita para autorizar el acceso a Drive una vez.

```powershell
winget install Rclone.Rclone
```

Cerrar y abrir PowerShell, y comprobar:

```powershell
rclone version
```

## 2. En el servidor: instalar rclone y los scripts

Este paso necesita internet. Hoy el servidor todavía tiene salida (la puerta de enlace está en netplan), así que se hace antes de cerrarla.

```bash
cd /opt/gastos_web
git pull
sudo apt update
sudo apt install -y rclone
sudo bash deploy/instalar-subida.sh
```

El instalador copia los scripts a `/usr/local/bin`, crea `/etc/gastos_web` (700) y `/var/lib/gastos_web`, instala las unidades de systemd y activa el timer.

## 3. Conectar rclone con Google Drive

En el servidor:

```bash
sudo rclone config --config /etc/gastos_web/rclone.conf
```

Respuestas, en orden:

| Pregunta | Respuesta |
| --- | --- |
| `n/s/q>` | `n` (nuevo remoto) |
| `name>` | `gdrive` |
| `Storage>` | `drive` (Google Drive) |
| `client_id>` | Enter (vacío) |
| `client_secret>` | Enter (vacío) |
| `scope>` | `3` (`drive.file`: solo los archivos que crea rclone) |
| `service_account_file>` | Enter |
| `Edit advanced config?` | `n` |
| `Use web browser to automatically authenticate?` | `n` (el servidor no tiene navegador) |

Entonces rclone muestra un comando parecido a `rclone authorize "drive" "eyJ..."`. Se copia y se ejecuta **en la PC** (PowerShell):

```powershell
rclone authorize "drive" "PEGAR_AQUÍ_EL_CÓDIGO_QUE_MOSTRÓ_EL_SERVIDOR"
```

Se abre el navegador: iniciar sesión con la cuenta de Google personal y aceptar. PowerShell imprime un bloque `{"access_token": ...}`; se copia entero y se pega en el servidor donde pide `config_token>`. Después:

| Pregunta | Respuesta |
| --- | --- |
| `Configure this as a Shared Drive?` | `n` |
| `Keep this remote?` | `y` |
| `e/n/d/r/c/s/q>` | `q` |

Comprobar la conexión (crea la carpeta en Drive):

```bash
sudo rclone mkdir gdrive:gastos_web_backups --config /etc/gastos_web/rclone.conf
sudo rclone lsd gdrive: --config /etc/gastos_web/rclone.conf
sudo chmod 600 /etc/gastos_web/rclone.conf
```

## 4. Primera subida a mano

```bash
sudo /usr/local/bin/subir-backups
cat /var/lib/gastos_web/ultima-subida.txt
```

Tiene que terminar con `resultado=OK`. En Drive aparece la carpeta `gastos_web_backups` con los `.dump`.

## 5. Cerrar la salida a internet

Hasta acá el servidor sigue con salida permanente. Para cerrarla se quita la puerta de enlace del netplan.

Ver qué archivo la define:

```bash
ls /etc/netplan/
sudo grep -n "routes\|via\|gateway" /etc/netplan/*.yaml
```

Hacer una copia de respaldo y editar el archivo que tenga la puerta de enlace (`192.168.1.1`):

```bash
sudo cp /etc/netplan/ARCHIVO.yaml /root/ARCHIVO.yaml.bak
sudo nano /etc/netplan/ARCHIVO.yaml
```

Borrar solo el bloque de la ruta por defecto, por ejemplo:

```yaml
      routes:
        - to: default
          via: 192.168.1.1
```

(o la línea `gateway4: 192.168.1.1` si usa esa forma). También hay que cerrar IPv6, porque el router puede anunciar su propia ruta por defecto: en la misma interfaz poner `dhcp6: false` y `accept-ra: false`. La dirección fija `192.168.1.50/24` y el resto se dejan igual. Si hay un `50-cloud-init.yaml`, evitar que cloud-init lo regenere:

```bash
echo 'network: {config: disabled}' | sudo tee /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg
```

Aplicar con vuelta atrás automática (si no se confirma en 120 segundos, revierte; no se pierde el acceso por SSH):

```bash
sudo netplan try
```

Confirmar con Enter y comprobar que ya no hay ruta por defecto (ninguna de las dos salidas debe tener una línea con `default`):

```bash
ip route
ip -6 route
curl -sS -m 5 -o /dev/null https://www.google.com && echo "TIENE INTERNET" || echo "sin internet (correcto)"
```

La aplicación sigue funcionando igual dentro de la casa: `192.168.1.0/24` sigue conectada.

## 6. Probar la ventana

```bash
sudo ventana-internet /usr/local/bin/subir-backups
ip route
journalctl -t ventana-internet -n 20 --no-pager
```

Tiene que mostrar "Ventana abierta", la subida, "Ventana cerrada", y `ip route` final sin `default`.

Si dice "Sin conexión", revisar que la puerta de enlace y la interfaz de `ventana-internet` coincidan con el router y con `ip -br link` (por defecto `192.168.1.1` y `eno2`). Se cambian en `/etc/default/ventana-internet`:

```text
GATEWAY=192.168.1.1
INTERFAZ=eno2
```

## 7. Verificar la tarea nocturna

```bash
systemctl list-timers gastos-subida.timer --no-pager
```

Al día siguiente:

```bash
cat /var/lib/gastos_web/ultima-subida.txt
journalctl -u gastos-subida -n 30 --no-pager
```

Forzar una corrida del servicio completo ahora mismo:

```bash
sudo systemctl start gastos-subida.service
```

## 8. Actualizaciones del sistema (ventana mensual)

Con la salida cerrada, `apt` no puede actualizar solo. Una vez por mes (o cuando haya avisos de seguridad):

```bash
sudo ventana-internet bash -c 'apt-get update && apt-get -y upgrade'
```

Si el sistema pide reinicio:

```bash
ls /var/run/reboot-required
sudo reboot
```

Para saber si Ubuntu actualiza solo, comprobar `unattended-upgrades`:

```bash
systemctl is-enabled unattended-upgrades
apt-config dump | grep -E 'Periodic::(Update-Package-Lists|Unattended-Upgrade)'
tail -n 20 /var/log/unattended-upgrades/unattended-upgrades.log
```

Con la salida cerrada esas actualizaciones automáticas fallan en silencio, por eso se hacen a mano en la ventana.

### El aviso «Active ESM Apps…» al entrar por SSH

Es un aviso de Ubuntu Pro. ESM Apps agrega parches de seguridad para paquetes del repositorio `universe` (gratis para uso personal, hasta 5 equipos). No dice nada sobre si el sistema se actualiza solo: eso lo decide `unattended-upgrades`. Se puede ignorar; activarlo es opcional (`sudo pro status` muestra el estado).

## 9. Restaurar desde Drive

Si el servidor perdió los backups o se reinstaló:

1. En la PC, bajar el `.dump` que se necesite desde la carpeta `gastos_web_backups` de Drive (desde el navegador).
2. Copiarlo al servidor:

    ```powershell
    scp .\gastos_web_AAAA-MM-DD.dump erich@192.168.1.50:/tmp/
    ```

3. En el servidor, dejarlo donde la aplicación lo lee:

    ```bash
    sudo mv /tmp/gastos_web_AAAA-MM-DD.dump /var/backups/gastos_web/
    sudo chown --reference=/var/backups/gastos_web /var/backups/gastos_web/gastos_web_AAAA-MM-DD.dump
    ```

4. En la aplicación, pantalla **Respaldos**, elegir el archivo y **Restaurar**. Después, si el backup es anterior a alguna migración:

    ```bash
    cd /opt/gastos_web/backend
    npm run migrar
    ```

## Si algo falla

| Síntoma | Causa probable | Qué hacer |
| --- | --- | --- |
| `ultima-subida.txt` con `resultado=ERROR` y «rclone no pudo subir» | Token vencido o sin conexión | Probar `sudo ventana-internet /usr/local/bin/subir-backups` y leer el mensaje; si pide autorizar, repetir el paso 3 |
| `Sin conexión después de 20s` | Router sin internet o puerta de enlace equivocada | Revisar el router y `/etc/default/ventana-internet` |
| `Ya hay otra ventana abierta` | Otra ventana en curso (otra sesión SSH o la subida nocturna) | Esperar a que termine |
| `AVISO: el backup más nuevo tiene N horas` | La aplicación no hizo el backup del día | Revisar la pantalla Respaldos y `pm2 logs gastos-api` |
| Después de `netplan try` no hay acceso | No se confirmó a tiempo | Esperar 120 s: vuelve solo a la configuración anterior |
| `ip route` muestra `default` fuera de una ventana | Quedó la puerta de enlace en netplan o una ventana colgada | Revisar netplan; `sudo ip route del default` |
