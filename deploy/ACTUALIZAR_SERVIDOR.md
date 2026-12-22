# Actualizar el servidor: deploy limpio, paso a paso

Esta guía es para **actualizar una instalación que ya funciona** (la del mini PC `gastos`, `192.168.1.50`). La instalación desde cero está en `GUIA_SERVIDOR.md` y `GUIA_SERVIDOR_2.md`.

Resumen del flujo:

| Dónde | Qué se hace |
| --- | --- |
| PC | Probar en `dev`, pasar a `main`, poner etiqueta y publicar. |
| PC | Compilar el frontend desde `main`. |
| Servidor | Actualizar el backend (`git pull`, dependencias, migraciones, reinicio). |
| PC → servidor | Borrar el `dist` viejo y copiar el nuevo. |
| Navegador | Verificar. |

Reglas que no cambian:

- Se trabaja siempre sobre `dev`. A `main` solo llega lo probado, con un `merge` y una etiqueta.
- El servidor corre `main` y nunca se edita a mano: todo cambio sale de Git.
- El frontend **no** se compila en el servidor: se compila en la PC y se copia `dist`.

## 0. Antes de empezar

En la PC, sobre `dev`, con todo lo que se quiere publicar ya commiteado:

```powershell
cd backend
npm run lint
npm test
cd ..\frontend
npm run lint
npm test
npm run build
```

Todo tiene que dar **sin errores ni avisos**. Si algo falla, no se publica.

Anotá la última etiqueta publicada, para decidir la próxima y por si hay que volver atrás:

```powershell
git fetch --tags
git tag --sort=-v:refname | Select-Object -First 3
```

Si la versión nueva trae **migraciones** (hay archivos nuevos en `backend/migrations/`), hacé un backup desde la pantalla **Respaldos** de la app antes de seguir. Si no trae migraciones, es opcional.

## 1. Publicar en `main` (en la PC)

```powershell
git checkout dev
git pull
git checkout main
git pull
git merge --no-ff dev
git tag -a vX.Y.Z -m "vX.Y.Z: qué trae esta versión"
git push origin main --tags
```

Cómo elegir el número:

- `vX.Y.Z+1` para correcciones.
- `vX.Y+1.0` para una función nueva.
- `vX+1.0.0` para un cambio grande o que rompe algo anterior.

Después de publicar, volvé a `dev` para seguir trabajando:

```powershell
git checkout dev
```

Comprobación: en GitHub, `main` tiene el commit del merge y la etiqueta nueva aparece en la lista de etiquetas.

## 2. Compilar el frontend desde `main` (en la PC)

El `dist` tiene que salir de `main`, no de `dev`:

```powershell
git checkout main
cd frontend
npm ci
npm run build
```

Comprobación: existe `frontend\dist\index.html` y la carpeta `frontend\dist\assets`.

No cambies de rama hasta haber copiado el `dist` (paso 4).

## 3. Actualizar el backend (en el servidor)

Entrá al servidor:

```powershell
ssh erich@192.168.1.50
```

Y ejecutá:

```bash
cd /opt/gastos_web
git status --short
```

`git status` **tiene que salir vacío**. Si muestra cambios, no sigas: algo se tocó a mano en el servidor y hay que entender qué antes de actualizar.

```bash
sudo ventana-internet git pull
cd backend
sudo ventana-internet npm ci --omit=dev
npm run migrar
pm2 restart gastos-api
```

Notas:

- **El servidor no tiene salida a internet** (se le quitó la ruta por defecto). `git pull` y `npm ci` la necesitan, por eso van con `sudo ventana-internet` delante: abre la salida, corre el comando y la cierra siempre, aunque falle. `npm run migrar` y `pm2 restart` no necesitan internet.
- Si no se hace el `git pull` el backend queda en la versión vieja, y un frontend nuevo contra un backend viejo puede dejar la pantalla en blanco. Antes de copiar el `dist`, comprobá con `git log --oneline -1` que el servidor quedó en la versión que se publicó.
- `npm ci` (y no `npm install`) respeta el `package-lock.json` y los `overrides` de seguridad. No uses `npm install` en el servidor.
- `npm run migrar` aplica solo las migraciones pendientes. Si no hay, lo dice y no hace nada.
- Si el `git pull` avisa que cambió `package.json`, el `npm ci` es obligatorio (en cualquier caso conviene correrlo siempre).

Comprobación:

```bash
pm2 status
pm2 logs gastos-api --lines 30 --nostream
curl -sk https://gastos.local/api/health
```

- `gastos-api` debe figurar `online`, con **0 reinicios nuevos**.
- Los logs no deben mostrar errores al arrancar.
- `/api/health` debe responder que la API y la base están bien.

## 4. Copiar el frontend (de la PC al servidor)

Primero se borra el `dist` viejo. `scp` no borra los archivos que dejaron de usarse (se acumulan `index-*.js` y `index-*.css` viejos), y si el `dist` ya existe puede crear un `dist/dist` anidado.

Desde la PC, en la carpeta `frontend`:

```powershell
ssh erich@192.168.1.50 "rm -rf /opt/gastos_web/frontend/dist"
scp -r dist erich@192.168.1.50:/opt/gastos_web/frontend/
```

Entre esos dos comandos la app no tiene frontend: son unos segundos. Hacelo cuando nadie la esté usando.

Después, en el servidor, dejá los permisos como corresponde:

```bash
find /opt/gastos_web/frontend/dist -type d -exec chmod 755 {} \;
find /opt/gastos_web/frontend/dist -type f -exec chmod 644 {} \;
```

Comprobación:

```bash
ls -la /opt/gastos_web/frontend/dist
grep -o 'assets/index-[^"]*' /opt/gastos_web/frontend/dist/index.html
```

- `index.html`, `favicon.svg`, `tema-inicial.js` y `assets/` tienen que estar **directamente** dentro de `dist`, con la fecha de hoy.
- En `assets/` debe haber un solo `index-*.css` y un solo `index-*.js`, y son los que nombra `index.html`.

Nginx no hace falta reiniciarlo: sirve `dist` tal como está y `index.html` va sin caché.

## 5. Verificar en el navegador

1. Abrí `https://gastos.local` y recargá con **Ctrl + F5** (en el celular, cerrá y abrí la pestaña).
2. Iniciá sesión y recorré lo que cambió en esta versión.
3. Revisá también lo más importante de siempre: el inicio (dashboard), el detalle de una tarjeta y la pantalla de **Respaldos**.

## 6. Si algo sale mal: volver a la versión anterior

El servidor corre `main`, y cada versión tiene su etiqueta. Para volver a la anterior (por ejemplo `v1.0.1`):

**Backend** (en el servidor):

```bash
cd /opt/gastos_web
sudo ventana-internet git fetch --tags
git checkout v1.0.1
cd backend
sudo ventana-internet npm ci --omit=dev
pm2 restart gastos-api
```

**Frontend** (en la PC): compilá el `dist` desde esa misma etiqueta y copialo como en el paso 4.

```powershell
git checkout v1.0.1
cd frontend
npm ci
npm run build
```

Si la versión que se está abandonando **aplicó migraciones**, hay que deshacerlas **antes** de cambiar de etiqueta, mientras el servidor todavía tiene los archivos de esa versión:

```bash
cd /opt/gastos_web/backend
npm run migrar:revertir
```

Se corre una vez por cada migración nueva. Si falla (por ejemplo, con datos que la versión vieja no admite), la alternativa es **restaurar el backup** de antes del deploy desde la pantalla Respaldos.

Cuando el problema esté corregido en `dev`, se vuelve a `main` y al flujo normal:

```bash
cd /opt/gastos_web
git checkout main
sudo ventana-internet git pull
```

## Puntos a tener presentes

- **`git status` limpio en el servidor** antes de cada `git pull`. Nunca se edita código en el servidor.
- **Sparse-checkout:** el servidor baja solo `backend/` y `deploy/` (en `frontend/` solo vive `dist`). Se configura una sola vez, con el repo ya clonado:

  ```bash
  cd /opt/gastos_web
  git sparse-checkout set backend deploy
  mkdir -p frontend
  ```

- **Variables de entorno** (`backend/.env`): no están en Git. Si una versión nueva agrega una variable, se anota en `env.produccion.example` y hay que agregarla a mano al `.env` del servidor antes de reiniciar.
- **Backups:** se hacen solos a la medianoche y quedan en `/var/backups/gastos_web`. Una copia a la PC se hace con `copiar-backups.ps1`.
- **Una sola instancia de PM2:** el programador de backups corre dentro del proceso; no se aumentan `instances`.
