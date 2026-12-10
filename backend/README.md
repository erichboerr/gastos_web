# gastos_web — backend

API REST de gastos_web: Node.js (ES Modules), Express, Sequelize y PostgreSQL.
Las reglas del proyecto están en `../CLAUDE.md` y los sprints en `../BACKLOG.md`.

## Requisitos

- Node.js 20 o superior.
- PostgreSQL 13 o superior (usa `citext` y `gen_random_uuid()`).

## Primera puesta en marcha

Todos los comandos se corren desde la carpeta `backend/`.

### 1. Crear las bases de datos

Se necesitan dos: la real y la de pruebas. Los tests **vacían** la de pruebas en cada corrida, así que nunca deben apuntar a la real.

Desde `psql` (o pgAdmin), conectado como un usuario con permisos de administración:

```sql
CREATE ROLE gastos LOGIN PASSWORD 'elegí-una-contraseña' CREATEDB;
CREATE DATABASE gastos_web OWNER gastos;
CREATE DATABASE gastos_web_test OWNER gastos;
```

Si ya usás tu usuario habitual de PostgreSQL, alcanza con crear las dos bases con él y poner sus datos en el `.env`.

### 2. Configurar el `.env`

Copiá `.env.example` como `.env` y completá:

- `DB_USER` y `DB_PASSWORD` con los del paso anterior.
- `JWT_SECRET` con un valor propio de al menos 32 caracteres. Se genera con:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

El `.env` no se sube a Git (está en `.gitignore`).

### 3. Instalar, migrar y crear el ADMIN

```bash
npm install
npm run migrar
npm run seed:admin
```

- `npm run migrar` crea todas las tablas y vistas en `gastos_web`. Se puede correr las veces que haga falta: solo aplica lo pendiente.
- `npm run seed:admin` crea el usuario ADMIN (por defecto `erich`). Si `ADMIN_PASSWORD_TEMPORAL` está vacía en el `.env`, **muestra una contraseña generada una sola vez**: anotala. Al primer ingreso hay que cambiarla.

### 4. Correr los tests

```bash
npm test
```

Usan la base `gastos_web_test`, que se recrea sola. Si falla con `ERR_MODULE_NOT_FOUND`, falta correr `npm install` (cada sprint puede sumar dependencias).

### 5. Levantar el servidor

```bash
npm run dev
```

Queda escuchando en `http://localhost:3000` y se reinicia al guardar un archivo. Verificación rápida: abrir `http://localhost:3000/api/health` en el navegador; debe mostrar `{"estado":"ok","db":"ok"}`.

## Probar la API a mano (PowerShell)

El login devuelve el access token en el cuerpo y deja el refresh token en una cookie. `-SessionVariable` y `-WebSession` hacen que PowerShell conserve esa cookie entre llamadas.

```powershell
# Iniciar sesión
$cuerpo = @{ username = 'erich'; password = 'LA-TEMPORAL' } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/login `
  -ContentType 'application/json' -Body $cuerpo -SessionVariable sesion
$h = @{ Authorization = "Bearer $($r.accessToken)" }

# Cambiar la contraseña temporal (obligatorio la primera vez)
$cambio = @{ passwordActual = 'LA-TEMPORAL'; passwordNueva = 'UnaClaveNueva123' } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/cambiar-password `
  -ContentType 'application/json' -Body $cambio -Headers $h -WebSession $sesion
$h = @{ Authorization = "Bearer $($r.accessToken)" }

# Listar usuarios (solo ADMIN)
Invoke-RestMethod -Uri http://localhost:3000/api/usuarios -Headers $h

# Crear un usuario: devuelve su contraseña temporal una sola vez
$nuevo = @{ username = 'lorena'; nombre = 'Lorena' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/usuarios `
  -ContentType 'application/json' -Body $nuevo -Headers $h
```

Si preferís una herramienta gráfica, Postman o la extensión REST Client de VS Code sirven igual; el comportamiento es el mismo.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor con recarga automática. |
| `npm start` | Servidor sin recarga (producción, con PM2). |
| `npm run migrar` | Aplica las migraciones pendientes. |
| `npm run migrar:revertir` | Revierte la última migración. |
| `npm run migrar:reset` | Revierte todo y vuelve a migrar. **Borra los datos.** |
| `npm run seed:admin` | Crea el primer ADMIN (idempotente). |
| `npm test` | Corre los tests contra `gastos_web_test`. |

## Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| `ERR_MODULE_NOT_FOUND` | Faltan dependencias: `npm install`. |
| `Falta la variable de entorno ...` | Falta completar esa variable en el `.env`. |
| `JWT_SECRET debe tener al menos 32 caracteres` | Generar uno con el comando del paso 2. |
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL no está corriendo o el puerto del `.env` no coincide. |
| `password authentication failed` | `DB_USER` o `DB_PASSWORD` del `.env` no coinciden con la base. |
| `permission denied to create extension "citext"` | Crear la extensión una vez como superusuario: `CREATE EXTENSION citext;` dentro de cada base. |
| Los tests fallan solo después de tocar la base de pruebas a mano | Correr `npm run migrar:reset` con `NODE_ENV=test`, o simplemente `npm test` (la recrea). |
