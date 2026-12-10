# Guía del servidor del hogar — parte 1 (tarea 18.1)

Preparar el mini PC (Asus PB60, i3, 4 GB de RAM, SSD de 256 GB) con **Ubuntu Server 26.04.1**.
Al terminar esta parte el equipo queda con IP fija, acceso solo por SSH con clave, firewall, hora sincronizada,
nombre `gastos.local` y PostgreSQL listo. La aplicación (Nginx, PM2, HTTPS) se instala en la parte 2.

**Datos de esta instalación** (corregí lo que no coincida):

| Dato | Valor |
| --- | --- |
| IP fija | `192.168.1.50` (fuera del rango DHCP, que arranca en la `.100`) |
| Subred | `192.168.1.0/24` |
| Puerta de enlace | `192.168.1.1` (el router; máscara `255.255.255.0`) |
| Nombre del equipo | `gastos` → se accede como `gastos.local` |
| Usuario administrador | `erich` (podés elegir otro; reemplazalo en los comandos) |

> La instalación y la primera configuración **necesitan internet** (paquetes del sistema y de PostgreSQL).
> Hacelas con la puerta de enlace habilitada; después el servidor queda sin salida al exterior,
> y vos la habilitás una vez por mes para actualizar.

## 1. Preparar el pendrive de instalación (en tu PC con Windows)

1. Bajá la ISO «Ubuntu Server 26.04.1 LTS» desde ubuntu.com/download/server.
2. Grabala en un pendrive de 8 GB o más con Rufus (esquema GPT, modo UEFI) o balenaEtcher.
3. Conectá al mini PC un monitor, un teclado y el cable de red (mejor por cable que por Wi-Fi).
4. Arrancá con el pendrive (en el PB60 se entra al menú de arranque con `F8` o `Esc`; si no responde, con `F2` a la BIOS).

## 2. Opciones del instalador

| Pantalla | Qué elegir |
| --- | --- |
| Idioma y teclado | Español y la distribución de tu teclado |
| Tipo de instalación | **Ubuntu Server** (la versión completa, no la «minimized») |
| Red | Editá la interfaz cableada → *Edit IPv4* → **Manual**: subred `192.168.1.0/24`, dirección `192.168.1.50`, puerta de enlace `192.168.1.1`, DNS `1.1.1.1` (o la IP del router) |
| Proxy y mirror | Dejar lo que viene por defecto |
| Disco | **Use an entire disk** con LVM. El instalador crea el volumen lógico con la mitad del disco: después se agranda (paso 3.1) |
| Perfil | Nombre del servidor: `gastos`. Usuario: `erich`. Contraseña larga (la usás hasta pasar a clave SSH) |
| Ubuntu Pro | Omitir |
| SSH | **Marcar «Install OpenSSH server»**. No importes claves (lo hacemos a mano en el paso 4) |
| Snaps destacados | **No marcar ninguno** |

Al terminar, retirá el pendrive y reiniciá. Desde ahí el equipo se administra por SSH: monitor y teclado solo si algo falla.

## 3. Primer ingreso y sistema al día

Desde tu PC (PowerShell o la terminal de VS Code):

```powershell
# Primer ingreso con contraseña (la última vez que se usa)
ssh erich@192.168.1.50
```

Ya dentro del servidor:

```bash
# 3.1 Agrandar el volumen lógico para usar todo el SSD
sudo lvextend -r -l +100%FREE /dev/mapper/ubuntu--vg-ubuntu--lv
df -h /     # debe mostrar ~230 GB

# 3.2 Actualizar el sistema
sudo apt update && sudo apt upgrade -y

# 3.3 Zona horaria: IMPORTANTE, el «día» del backup es el del reloj local del servidor
sudo timedatectl set-timezone America/Argentina/Buenos_Aires
timedatectl      # verificar «Time zone» y «System clock synchronized: yes»
```

## 4. SSH solo con clave

**4.1 Crear la clave en tu PC con Windows** (PowerShell, no en el servidor):

```powershell
# Crea la clave; ponele una frase de paso cuando la pida
ssh-keygen -t ed25519 -C "erich-pc"

# Copia la parte pública al servidor (pide la contraseña por última vez)
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh erich@192.168.1.50 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

**4.2 Probar la clave ANTES de desactivar la contraseña.** Abrí una terminal nueva:

```powershell
ssh erich@192.168.1.50     # debe entrar pidiendo la frase de paso de la clave, no la contraseña del usuario
```

**4.3 Desactivar contraseña y root** (en el servidor). Dejá abierta otra sesión SSH mientras lo hacés:

```bash
sudo tee /etc/ssh/sshd_config.d/99-endurecimiento.conf > /dev/null <<'CONF'
# Solo clave pública: sin contraseña ni acceso directo de root
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
CONF

sudo sshd -t && sudo systemctl reload ssh   # valida la sintaxis y recarga
```

Verificá desde una terminal nueva que sigue entrando. Si no entra, la otra sesión abierta sirve para deshacerlo
(`sudo rm /etc/ssh/sshd_config.d/99-endurecimiento.conf` y recargar).

## 5. Firewall (`ufw`)

Todo lo entrante se deniega salvo desde la subred del hogar:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing

# SSH, web y HTTPS solo desde la red del hogar
sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp
sudo ufw allow from 192.168.1.0/24 to any port 80 proto tcp
sudo ufw allow from 192.168.1.0/24 to any port 443 proto tcp
# mDNS: permite que el equipo se anuncie como gastos.local
sudo ufw allow from 192.168.1.0/24 to any port 5353 proto udp

sudo ufw enable
sudo ufw status verbose
```

PostgreSQL (5432) y el backend (3000) **no se abren**: solo se usan desde el propio equipo.

## 6. Hora exacta (`chrony`) y nombre `gastos.local`

```bash
# 6.1 Sincronización de hora (necesita salida a internet en la ventana mensual)
sudo apt install -y chrony
chronyc tracking

# 6.2 Nombre local por mDNS: gastos.local
sudo apt install -y avahi-daemon
sudo systemctl enable --now avahi-daemon
hostnamectl      # «Static hostname» debe ser gastos
```

Sin salida a internet, `chrony` no puede corregir el reloj; el equipo mantiene la hora y se ajusta solo cuando
habilitás la puerta de enlace una vez por mes. Es aceptable para uso hogareño.

Desde tu PC probá `ping gastos.local`. Si el celular no resuelve el nombre, entrá por `192.168.1.50`.

## 7. PostgreSQL solo en `localhost`

```bash
# 7.1 Instalar (la versión que trae Ubuntu 26.04) y las herramientas cliente (pg_dump / pg_restore)
sudo apt install -y postgresql postgresql-client

# 7.2 Verificar que escucha SOLO en 127.0.0.1 (no debe aparecer 0.0.0.0 ni la IP de la red)
sudo ss -ltnp | grep 5432

# 7.3 Crear el usuario y la base de la aplicación (pedirá la contraseña del usuario de base: elegí una larga)
sudo -u postgres createuser --pwprompt gastos
sudo -u postgres createdb --owner=gastos gastos_web
```

El usuario `gastos` es **dueño** de la base: es lo que permite restaurar backups desde la pantalla «Respaldos»
(vacía el esquema `public` y lo vuelve a cargar con `psql`). No hace falta crear `gastos_web_test`: los tests se corren en tu PC, no en el servidor.

## 8. Lista de verificación

Antes de seguir con la parte 2 tienen que cumplirse todas:

- [ ] `ssh erich@192.168.1.50` entra solo con clave y la contraseña ya no se acepta.
- [ ] `sudo ufw status` muestra `Status: active` y las reglas desde `192.168.1.0/24`.
- [ ] `timedatectl` muestra `America/Argentina/Buenos_Aires` y reloj sincronizado.
- [ ] `ping gastos.local` responde desde tu PC.
- [ ] `sudo ss -ltnp | grep 5432` muestra solo `127.0.0.1`.
- [ ] `psql -h localhost -U gastos gastos_web -c "select 1"` conecta con la contraseña elegida.
- [ ] `df -h /` muestra el disco completo.

## Si algo sale mal

- **No entro por SSH tras el paso 4.3:** conectá monitor y teclado, iniciá sesión en el equipo y borrá
  `/etc/ssh/sshd_config.d/99-endurecimiento.conf`.
- **Me bloqueé con `ufw`:** desde el monitor, `sudo ufw disable` y revisá las reglas.
- **No resuelve `gastos.local`:** comprobá `systemctl status avahi-daemon` y que el puerto UDP 5353 esté permitido.

Cualquier duda o pantalla que no coincida con esta guía: consultá antes de seguir.
