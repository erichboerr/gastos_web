# Guía del servidor del hogar — parte 2 (tarea 18.2)

Instalar la aplicación en el mini PC ya preparado con la [parte 1](GUIA_SERVIDOR.md): Node, Nginx, PM2,
HTTPS con certificado local y variables de producción. Hacé los pasos en orden y no sigas si uno falla.

> Los pasos 2 a 4 necesitan internet en el servidor: hacelos con la puerta de enlace habilitada.
> El resto no.

Archivos de esta carpeta que se usan:

| Archivo | Va a |
| --- | --- |
| `ecosystem.config.cjs` | `/opt/gastos_web/deploy/` (PM2) |
| `nginx-gastos.conf` | `/etc/nginx/sites-available/gastos_web` |
| `logrotate-gastos` | `/etc/logrotate.d/gastos_web` |
| `env.produccion.example` | `/opt/gastos_web/backend/.env` (completado) |

## 1. Certificado HTTPS local (en tu PC con Windows)

El certificado se genera en tu PC con `mkcert` y se copia al servidor: así el servidor no necesita instalar nada.

```powershell
# Instalar mkcert (una vez) y crear la autoridad certificadora local en tu PC
winget install FiloSottile.mkcert
mkcert -install

# Certificado válido para el nombre y la IP del servidor (genera dos archivos .pem en la carpeta actual)
mkcert -cert-file gastos.pem -key-file gastos-key.pem gastos.local 192.168.1.50

# Ubicación de la CA (rootCA.pem): hay que instalarla en cada celular y tablet
mkcert -CAROOT
```

**Instalar la CA en cada dispositivo** (si no, el navegador avisa «conexión no privada»):

- **Windows (tu PC):** ya queda instalada con `mkcert -install`.
- **Android:** copiá `rootCA.pem` al celular → Ajustes → Seguridad → Cifrado y credenciales → *Instalar un certificado* → *Certificado de CA*.
- **iPhone/iPad:** enviá `rootCA.pem` (AirDrop o mail), abrilo e instalá el perfil; luego Ajustes → General → Información → Ajustes de confianza de certificados → activá la CA de mkcert.

> `rootCA-key.pem` (la clave de la CA) **no se copia ni se comparte con nadie**: quien la tenga puede emitir
> certificados que tus dispositivos aceptan.

## 2. Programas del sistema (en el servidor)

```bash
# Nginx y herramientas de compilación que pide bcrypt
sudo apt install -y nginx git build-essential python3

# Node.js: la aplicación pide la versión 20 o superior
node -v
```

Si `node -v` no existe o es menor que 20, instalá Node.js con el repositorio oficial de NodeSource (cada comando va
en su propia línea; el servidor necesita internet en este momento):

```bash
sudo apt update
sudo apt install -y curl ca-certificates
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node -v
```

El `24.x` es la versión LTS: si en [nodejs.org](https://nodejs.org) figura otra LTS más nueva, cambiá ese número. La
aplicación pide 20 o superior. Luego PM2:

```bash
sudo npm install -g pm2
pm2 -v
```

## 3. Código y carpetas

```bash
# Carpeta de la aplicación, del usuario que corre PM2
sudo mkdir -p /opt/gastos_web && sudo chown erich:erich /opt/gastos_web
# Siempre se clona main: es la rama probada. El trabajo en curso vive en dev y no llega al servidor hasta pasar a main
git clone --branch main https://github.com/erichboerr/gastos_web.git /opt/gastos_web

# Logs y backups fuera de la aplicación
sudo mkdir -p /var/log/gastos_web /var/backups/gastos_web
sudo chown erich:erich /var/log/gastos_web /var/backups/gastos_web
sudo chmod 700 /var/backups/gastos_web

# Dependencias del backend: npm ci respeta el package-lock.json, los overrides y allowScripts
cd /opt/gastos_web/backend && npm ci --omit=dev
```

## 4. Frontend compilado (en tu PC, no en el servidor)

```powershell
# Compilar en tu PC y copiar solo la carpeta dist al servidor
cd frontend
npm ci
npm run build
scp -r dist erich@192.168.1.50:/opt/gastos_web/frontend/
```

Antes del `scp`, creá la carpeta en el servidor: `mkdir -p /opt/gastos_web/frontend`.

## 5. Variables de entorno

```bash
cd /opt/gastos_web/backend
cp ../deploy/env.produccion.example .env
chmod 600 .env
nano .env       # completar DB_PASSWORD y JWT_SECRET
```

Generá el `JWT_SECRET` con:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`COOKIE_SECURE=true` y `TRUST_PROXY=true` ya vienen puestos: la aplicación se usa siempre por HTTPS.

## 6. Base de datos

```bash
cd /opt/gastos_web/backend
npm run migrar        # crea las tablas con las migraciones SQL
npm run seed:admin    # crea el ADMIN y muestra su contraseña temporal UNA sola vez: anotala
```

## 7. Nginx con HTTPS

Desde tu PC copiá el certificado al servidor:

```powershell
scp gastos.pem gastos-key.pem erich@192.168.1.50:~
```

En el servidor:

```bash
# Certificado en su lugar, con la clave legible solo por root
sudo mkdir -p /etc/ssl/gastos
sudo mv ~/gastos.pem ~/gastos-key.pem /etc/ssl/gastos/
sudo chown root:root /etc/ssl/gastos/*.pem
sudo chmod 644 /etc/ssl/gastos/gastos.pem
sudo chmod 600 /etc/ssl/gastos/gastos-key.pem

# Sitio de la aplicación
sudo cp /opt/gastos_web/deploy/nginx-gastos.conf /etc/nginx/sites-available/gastos_web
sudo ln -sf /etc/nginx/sites-available/gastos_web /etc/nginx/sites-enabled/gastos_web
sudo rm -f /etc/nginx/sites-enabled/default

# Validar la configuración antes de recargar
sudo nginx -t && sudo systemctl reload nginx
```

## 8. PM2 y arranque automático

```bash
cd /opt/gastos_web/deploy
pm2 start ecosystem.config.cjs
pm2 save

# Que PM2 arranque con el equipo: ejecutá el comando que imprime este paso (empieza con «sudo env PATH=...»)
pm2 startup systemd

# Rotación de logs
sudo cp /opt/gastos_web/deploy/logrotate-gastos /etc/logrotate.d/gastos_web
```

## 9. Lista de verificación

Desde tu PC y el celular:

- [ ] `https://gastos.local` abre sin aviso de seguridad (en el celular, con la CA instalada).
- [ ] `http://gastos.local` redirige a HTTPS.
- [ ] `curl -skI https://localhost/` (en el servidor) muestra `Content-Security-Policy` y `X-Frame-Options`.
- [ ] Se puede iniciar sesión con el ADMIN y pide cambiar la contraseña temporal.
- [ ] Después de iniciar sesión, recargar la página mantiene la sesión.
- [ ] En el servidor: `pm2 status` muestra `gastos-api` en `online` y `tail /var/log/gastos_web/api.log` no tiene `CONFIGURACIÓN:` (los avisos de la aplicación).
- [ ] `sudo reboot` y, al volver, la aplicación responde sola (PM2 y Nginx arrancan con el equipo).
- [ ] Pantalla «Respaldos» → «Hacer backup ahora» crea el archivo en `/var/backups/gastos_web`.
- [ ] Ensayo de restauración (antes de cargar datos reales): crear un ingreso de prueba, «Restaurar» el backup anterior y comprobar que el ingreso desapareció.
- [ ] Desde el celular, fuera del Wi-Fi del hogar, `https://192.168.1.50` no abre.

## Si algo sale mal

- **Pantalla en blanco o 502:** `pm2 logs gastos-api` y `sudo tail /var/log/nginx/error.log`.
- **El login no mantiene la sesión:** revisá que entrás por `https://` (con `COOKIE_SECURE=true` el navegador descarta la cookie por HTTP).
- **La consola del navegador muestra errores de «Content Security Policy»:** pasame el mensaje exacto; se ajusta la cabecera en `nginx-gastos.conf`.
- **`npm ci` falla compilando bcrypt:** confirmá que instalaste `build-essential` y `python3`.
- **Actualizar la aplicación más adelante:** primero se prueba en `dev` y se pasa a `main` (en tu PC: `git checkout main`, `git merge --no-ff dev`, `git tag vX.Y.Z`, `git push origin main --tags`). Después, en el servidor: `git pull` en `/opt/gastos_web`, `npm ci --omit=dev` y `npm run migrar` en `backend/`, `pm2 restart gastos-api`, y copiar de nuevo `dist` desde tu PC (compilado desde `main`).
- **Volver a una versión anterior:** en el servidor, `git checkout vX.Y.Z` (la etiqueta anterior), `npm ci --omit=dev` y `pm2 restart gastos-api`. Si la versión nueva había cambiado la base, restaurá además el backup anterior a la actualización desde la pantalla «Respaldos». Se pierde lo cargado después de ese backup; queda guardado en la copia `antes-de-restaurar_*` (se conservan las últimas 3).
- **Restaurar un backup anterior a una actualización pero seguir con la versión nueva:** después de restaurar corré `npm run migrar` en `backend/`.

Cualquier duda o pantalla que no coincida con esta guía: consultá antes de seguir.
