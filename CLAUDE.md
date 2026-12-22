# CLAUDE.md — gastos_web

Control de gastos personales del hogar, para PC, celular y tablet dentro de la red local.
Reemplaza a una app de escritorio Java que se apaga cuando esta web funcione.

## Documentos del proyecto (leerlos antes de programar)

| Archivo | Para qué sirve |
| --- | --- |
| `PRD.md` | Qué se construye: roles, alcance y reglas de negocio. |
| `BACKLOG.md` | Sprints y tareas, con su criterio de aceptación y su estado. |
| `SCHEMA.md` | Modelo de datos (el SQL real está en `backend/migrations/`). |
| `docs/ARQUITECTURA.md` | Reglas y decisiones de cada módulo (sprints 2 a 21): leer solo la sección del módulo que se va a tocar. |
| `SPEC.md` | Cómo se comportaba la app Java y los casos de caracterización. Es solo una guía: no hay que copiar sus defectos (ver sección 12). |

## Flujo de trabajo

1. Se trabaja **de a un sprint por vez**, de 2 o 3 tareas, en el orden del `BACKLOG.md`.
2. No se empieza un sprint nuevo hasta que Erich apruebe el anterior.
3. Al terminar una tarea se marca `[x]` en `BACKLOG.md`; las notas del módulo van en `docs/ARQUITECTURA.md`, no acá.
4. Si hay una decisión ambigua, se consulta antes. Lo ya confirmado en el PRD se aplica sin volver a preguntar.
5. Rama de trabajo: **`dev`**. `main` es solo lo probado y desplegable: se actualiza con un `merge` de `dev` cuando Erich lo pide y nunca se trabaja directo sobre ella. El servidor clona `main`. Cada versión que pasa a `main` lleva una etiqueta (`v1.0.0`, `v1.0.1`...) para poder volver atrás.
6. Mensajes de commit claros y accionables, historial limpio.

## Stack

- **Backend:** Node.js con ES Modules (`import`/`export`; `.cjs` solo si algo lo exige), Express, Sequelize, PostgreSQL, Joi, JWT (access corto + refresh con rotación), bcrypt.
- **Frontend:** React, Vite, Tailwind CSS, React Router DOM, Axios, lucide-react.
- **Tests:** runner nativo de Node (`node:test`), contra la base `gastos_web_test`.
- Nginx y PM2 son **solo de producción**: no van en el flujo de desarrollo.
- **`backend/package.json` no se toca a la ligera:** el commit `995f27b` agregó `overrides` (`uuid ^14`, por vulnerabilidades moderadas) y `allowScripts` (`bcrypt`, `unrs-resolver`). Respetarlos al instalar o actualizar dependencias (`npm ci`, no regenerar el `package-lock.json` desde cero).

## Estructura

```text
gastos_web/
├── CLAUDE.md  PRD.md  BACKLOG.md  SPEC.md  SCHEMA.md
├── backend/
│   ├── migrations/     SQL numerado (NNN_nombre.up.sql / .down.sql)
│   ├── src/
│   │   ├── config/     variables de entorno y logger
│   │   ├── db/         conexión Sequelize y ejecutor de migraciones
│   │   ├── models/     modelos y asociaciones
│   │   ├── middlewares/
│   │   ├── routes/ → controllers/ → services/   (más validators/ con los esquemas Joi)
│   │   ├── scripts/    semilla del ADMIN
│   │   └── utils/
│   └── tests/
├── deploy/             guías y archivos para el servidor del hogar (sprint 18)
└── frontend/
```

## Reglas de código

- Comentarios **en español** en todos los archivos, explicando qué hace cada sección.
- Se entregan **archivos completos**, no fragmentos ni diffs sueltos.
- El esquema lo crean **solo las migraciones SQL**; nunca `sequelize.sync()`.
- Dinero: `NUMERIC(12,2)` en la base y strings o decimales en el código, nunca `float`. Fechas sin hora (`DATEONLY`).
- **Aislamiento por usuario:** toda consulta de datos propios (tarjetas, resúmenes, egresos, pagos, ingresos) se filtra por el usuario del JWT, jamás por un `usuario_id` que llegue del cliente. Un recurso ajeno responde 404.
- Comercios y categorías son un catálogo **compartido** (sin `usuario_id`). Solo el ADMIN cambia categorías y gestiona usuarios.
- Alias de asociaciones Sequelize siempre explícitos (`as`): la pluralización automática es inglesa y rompe nombres en español.
- Evitar herramientas innecesarias y datos de más en listados y respuestas de la API.
- Nunca devolver `passwordHash` ni tokens guardados.

## Reglas que se aplican siempre (resumen)

El detalle de cada una está en `docs/ARQUITECTURA.md`.

- **Períodos de resumen:** la única fuente es `services/periodosService.js`; nunca se recalculan en otro lado.
- **Fechas:** texto `'AAAA-MM-DD'`, nunca `Date`. En el backend, `utils/fechas.js` y `fechaISO` (Joi); en el frontend, **prohibido** `new Date('2026-11-30')` (muestra el día anterior en Argentina): usar `utils/fechas.js`.
- **Dinero:** en el backend, centavos con BigInt (`aCentavos` / `deCentavos`); en el frontend, `formatearPesos`, `parsearMonto` y `esMayorQue`, nunca `Number` ni `parseFloat`. Los importes viajan como texto con 2 decimales.
- **Nombres normalizados:** `normalizarNombre` de `utils/texto.js` para comercios, tarjetas, etiquetas y cajas.
- **Sesión en el frontend:** todo pasa por `api/cliente.js`; nunca llamar a `/auth/refresh` por otro camino (el refresh token rota y reusar uno viejo cierra todas las sesiones). El access token vive solo en memoria.
- **Cantidad fija de consultas:** el dashboard (6) y los saldos de etiquetas no crecen con la cantidad de tarjetas, etiquetas o movimientos; hay tests que lo verifican.
- **Caja de ahorro:** sección aparte del balance mensual; el saldo nunca es negativo (409 `SALDO_INSUFICIENTE`) y toda escritura usa `conCajaBloqueada`.
- **Tests:** los que dejan cuotas negativas deben vaciar la base al terminar.
- **Frontend:** nada de Google Fonts ni CDNs (el servidor no tiene internet); todo color nuevo se define en los tres lugares de `index.css`; todo botón o navegación de una pantalla imprimible lleva `no-imprimir`; todo enlace nuevo de la columna lateral usa `rail`, `textoDe` y `ayuda`; las listas con movimientos etiquetables usan `fila-etiqueta`.
- **Antes de cada commit:** `npm run lint` sin errores ni avisos en `backend/` y `frontend/`, y los tests en verde.
- **Servidor sin internet:** en el servidor, `git pull`, `git fetch` y `npm ci` van con `sudo ventana-internet` delante. Cada migración nueva exige antes un backup desde la pantalla Respaldos y después `npm run migrar`. Guía: `deploy/ACTUALIZAR_SERVIDOR.md`.

## Dónde está el detalle de cada módulo

Todo en `docs/ARQUITECTURA.md`, en la sección indicada.

| Si vas a tocar... | Leé la sección |
| --- | --- |
| Login, tokens, rutas protegidas | Autenticación (sprint 2) |
| Usuarios y contraseñas temporales | Usuarios (sprint 3), Administración (sprint 12) |
| Comercios y categorías | Catálogo compartido (sprint 4), Administración (sprint 12) |
| Tarjetas, resúmenes y períodos | Tarjetas y resúmenes (sprint 5), Tarjetas y carga (sprint 13) |
| Cuotas e imputación | Cuotas (sprint 6) |
| Egresos de crédito, contado y pagos | Egresos de crédito (sprint 7), Contado y pagos (sprint 8), Tarjetas y carga (sprint 13) |
| Ingresos y dashboard | Ingresos y dashboard (sprint 9), Dashboard y detalle (sprint 14), Ingresos y estadísticas (sprint 15) |
| Detalle de tarjeta y estadísticas | Detalle y estadísticas (sprint 10), Dashboard y detalle (sprint 14), Ingresos y estadísticas (sprint 15) |
| Base del frontend: sesión, fechas, diseño, menú | Frontend base (sprint 11) |
| Respaldos y restauración | Respaldos (sprint 16) |
| Linter, auditoría, avisos de configuración | Endurecimiento (sprint 17) |
| Servidor, deploy, Nginx, PM2, copia a Drive | Servidor del hogar (sprint 18) |
| Etiquetas, saldos por persona, tema claro/oscuro | Etiquetas, cuentas y tema (sprint 19) |
| Caja de ahorro | Caja de ahorro (sprint 21) |

## Comandos (desde `backend/`)

```bash
npm run dev               # servidor con recarga
npm run migrar            # aplica migraciones pendientes
npm run migrar:revertir   # revierte la última
npm run seed:admin        # crea el primer ADMIN (idempotente)
npm test                  # tests contra gastos_web_test
npm run lint              # ESLint (también existe en frontend/)
```

## Documentación en Markdown

Los `.md` pasan por markdownlint **en su última versión**: se escriben con las reglas actuales para que el editor (VS Code) no marque avisos. Nada de escribir con las convenciones viejas.

- Cada bloque de código lleva una línea en blanco antes y después, y **siempre indica el lenguaje** según su contenido (MD040): `bash` o `powershell` para comandos, `text` para diagramas, plantillas y salidas, `js`, `sql`, `json`, etc. Nunca se abre un bloque sin lenguaje.
- **Tablas con un espacio a cada lado de cada barra `|`, en todas las filas** (encabezado, separadora y datos): `| Dónde | Qué se hace |`, `| --- | --- |` y `| PC | Probar en dev |`; nunca `|Dónde|Qué|`, `|---|---|` ni `|**Texto**|` (regla MD060). Con negrita queda `| **Texto** | **Texto** |`.
- No usar negrita ni cursiva en lugar de un título (MD036): si es un título, se escribe como título. Una **etiqueta en negrita** que introduce una lista o un bloque lleva los dos puntos dentro de la negrita y **una línea en blanco después**, y recién entonces sigue el contenido (MD036 y MD032): `**Tarjetas:**`, línea en blanco, `- Alta: ...`.
- Los niveles de título no se saltan (`##` sigue a `#`, `###` sigue a `##`), y las listas y los bloques de código van separados del texto por una línea en blanco.
- El largo de línea (MD013) no se aplica: los párrafos largos están permitidos.
- Para comprobar un archivo antes de subirlo: `npx markdownlint-cli2 archivo.md` (baja siempre la última versión; se ignoran los avisos MD013).
