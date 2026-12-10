# gastos_web — frontend

React + Vite + Tailwind CSS 4 + React Router + Axios + lucide-react.
Las reglas del proyecto están en `../CLAUDE.md` y los sprints en `../BACKLOG.md`.

## Requisitos

- Node.js 20.19 o superior.
- El backend corriendo en `http://localhost:3000` (ver `../backend/README.md`).

## Puesta en marcha

Desde la carpeta `frontend/`:

```bash
npm install
npm run dev
```

Abre en `http://localhost:5173`. El primer ingreso es con el usuario ADMIN que creó `npm run seed:admin` en el backend: la app pide cambiar la contraseña temporal antes de seguir.

### Probar desde el celular

`npm run dev` escucha en toda la red local. Desde el celular, conectado al mismo wifi, abrir `http://IP-DE-LA-PC:5173` (la IP se ve con `ipconfig` en Windows). Si no abre, permitir Node.js en el Firewall de Windows para redes privadas.

### Cómo se conecta con el backend

El navegador siempre habla con el **mismo origen** (`/api/...`). En desarrollo, Vite reenvía `/api` al backend; en producción lo hará Nginx. Por eso no hace falta configurar CORS y la cookie del refresh token (`SameSite=Strict`) viaja sin problemas. Si el backend está en otra dirección:

```powershell
$env:VITE_API_DESTINO = 'http://localhost:3001'; npm run dev
```

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con recarga. |
| `npm run build` | Compila a `dist/` (lo que sirve Nginx en producción). |
| `npm run preview` | Sirve `dist/` para revisarlo. |
| `npm test` | Tests (Vitest + Testing Library). |

## Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| Pantalla de login con "No se pudo conectar con el servidor" | El backend no está corriendo o está en otro puerto. |
| `vite http proxy error ... ECONNREFUSED` en la consola | Idem: levantar el backend (`npm run dev` en `backend/`). |
| Me manda al login cada vez que recargo | La cookie del refresh token no llega: abrir la app por `http://localhost:5173` (no por otra dirección que el backend no conozca) y revisar que el backend esté en `COOKIE_SECURE=false` mientras no haya HTTPS. |
