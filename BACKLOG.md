# BACKLOG — gastos_web

> Se trabaja de a un sprint por vez, de 2 o 3 tareas. No se empieza el siguiente hasta aprobar el anterior.
> Rama de trabajo: `dev`. Referencias: `PRD.md` (qué), `SCHEMA.md` (datos), `SPEC.md` (comportamiento de Java y casos de caracterización).
> Estado: `[ ]` pendiente, `[~]` en curso, `[x]` hecho.

---

## Antes del sprint 1

- [ ] Completar los casos de caracterización del SPEC (sección 10) con la app Java corriendo. Se necesitan antes del sprint 6.
- [ ] Revisar la sección 12 del SPEC (defectos de Java y su corrección).

---

## Fase A — Backend base

### Sprint 1 — Esqueleto y base de datos

- [x] **1.1 Estructura del backend.** Carpeta `backend/` con Express en ES Modules, configuración por variables de entorno, logging, manejo central de errores y ruta `GET /api/health`. Criterio: arranca con `npm run dev` y `/api/health` responde 200.
- [x] **1.2 Esquema de base de datos.** Migraciones que crean todo `SCHEMA.md` (tipos, tablas, vistas, índices) en una base `gastos_web`, y una base separada `gastos_web_test` para pruebas. Criterio: las migraciones corren de cero y se pueden revertir.
- [x] **1.3 Modelos Sequelize y semilla del ADMIN.** Modelos para todas las tablas y un script que crea el primer usuario ADMIN (Erich) con contraseña temporal y `debe_cambiar_password = true`. Criterio: el script es idempotente.

### Sprint 2 — Autenticación

- [x] **2.1 Login y emisión de tokens.** `POST /api/auth/login` con Joi, bcrypt, access token corto y refresh token guardado como hash. Rate limit en login. Criterio: usuario inactivo o contraseña mala devuelven el mismo error genérico.
- [x] **2.2 Refresh con rotación y logout.** `POST /api/auth/refresh` revoca el token usado y emite uno nuevo; reutilizar un token revocado revoca toda la cadena. `POST /api/auth/logout`. Criterio: tests de rotación y de reutilización.
- [x] **2.3 Middlewares y cambio de contraseña.** Middleware de autenticación, middleware de rol ADMIN y `POST /api/auth/cambiar-password`. Mientras `debe_cambiar_password` sea true, el resto de la API responde 403. Criterio: tests de acceso por rol.

### Sprint 3 — Usuarios (solo ADMIN)

- [x] **3.1 Alta y listado.** `POST` y `GET /api/usuarios`; el alta deja contraseña temporal y `debe_cambiar_password = true`. Criterio: un USUARIO común recibe 403.
- [x] **3.2 Desactivar, reactivar y blanquear contraseña.** Desactivar revoca sus refresh tokens. Blanquear deja una temporal nueva. Criterio: el ADMIN no puede desactivarse a sí mismo.

### Sprint 4 — Catálogo compartido

- [x] **4.1 Categorías.** CRUD solo para ADMIN; lectura para todos. Nombres normalizados a mayúsculas y únicos. Criterio: duplicado devuelve 409.
- [x] **4.2 Comercios.** Alta para cualquier usuario eligiendo una categoría existente; si el nombre ya existe, se devuelve el existente. Cambio de categoría y baja solo ADMIN. Criterio: un comercio con egresos no se borra.

---

## Fase B — Tarjetas, cuotas y egresos

### Sprint 5 — Tarjetas y resúmenes

- [x] **5.1 Tarjetas.** CRUD filtrado por el usuario del token, nombre único por usuario, baja soft. Criterio: un usuario no puede leer ni modificar tarjetas de otro (404).
- [x] **5.2 Resúmenes.** Alta y edición con validaciones: vencimiento posterior al cierre y dentro del mes del cierre o el siguiente; el `mes` es opcional (por defecto, el del cierre) y puede ser el del cierre o el anterior. Servicio único `periodoDeResumen` (usa `v_resumen`). Criterio: tests del cálculo de período.

### Sprint 6 — Servicio de cuotas (el núcleo)

- [x] **6.0 Montos negativos y cuota inicial.** Migraciones 002 y 003: devoluciones (monto negativo) solo en crédito y columna `cuota_inicial`.
- [x] **6.1 Generación de cuotas.** Dado monto y cantidad de cuotas, genera las cuotas con redondeo HALF_UP y el residuo en la **primera** (`cuota 1 = monto − (n−1) × cuota redondeada`). Criterio: la suma de cuotas es siempre igual al monto; 100,00 en 3 cuotas da 33,34, 33,33, 33,33.
- [x] **6.2 Imputación a resúmenes.** (Incluye re-imputar las cuotas cuando se edita la fecha de cierre de un resumen: hoy `PATCH /api/resumenes/:id` solo cambia las fechas.) Cuota 1 al resumen cuyo período contiene la compra; cuota n al resumen del mes de la cuota 1 más (n−1). Sin resumen: cuota sin imputar. Al guardar un resumen, imputa las pendientes. Soporta cuota inicial (compras ya en curso). Criterio: tests con `backend/tests/fixtures/casosJava.json`: cada cuota cae en el mismo resumen que en Java, y los totales por resumen coinciden salvo los centavos del residuo (Java lo deja en la última cuota, la web en la primera). Casos puntuales del SPEC, sección 10: compra en el día de cierre y el siguiente, resumen faltante, compra en 18 cuotas con casi todos los resúmenes sin cargar, tarjeta con `mes` anterior al cierre.

### Sprint 7 — Egresos de crédito

- [x] **7.1 Alta de egreso de crédito.** `POST /api/egresos` con medio CREDITO: valida tarjeta propia, comercio existente, genera e imputa cuotas en una sola transacción. Criterio: el CHECK de la base y la validación Joi coinciden.
- [x] **7.2 Edición, borrado y compras sin resumen.** Editar regenera las cuotas; borrar las elimina en cascada. `GET /api/egresos/sin-resumen` lista las compras con alguna cuota sin imputar. Criterio: editar el monto o las cuotas deja las cuotas bien imputadas.

### Sprint 8 — Contado y pagos

- [x] **8.1 Egresos de contado.** Alta, edición y borrado con medio CONTADO (sin tarjeta, sin cuotas). Listado por mes calendario. Criterio: no se acepta tarjeta ni cuotas > 1 en un contado.
- [x] **8.2 Pagar un gasto de contado.** `POST /api/egresos/:id/pagar` guarda `fecha_pago`; se puede deshacer. Criterio: pagar dos veces no duplica nada.
- [x] **8.3 Pagos de resumen.** CRUD de pagos imputados a un resumen propio. Criterio: un pago no puede apuntar a un resumen de otra tarjeta.

---

## Fase C — Ingresos, dashboard y estadística

### Sprint 9 — Ingresos y dashboard

- [x] **9.1 Ingresos.** CRUD filtrado por usuario, listado por mes. Criterio: aislamiento por usuario con test.
- [x] **9.2 Endpoint del dashboard.** `GET /api/dashboard?mes=` devuelve por tarjeta lo que se abona en M y lo que se consume en M, el contado del mes, y el encabezado de Ingresos, Egresos y Balance, desde vistas y consultas agrupadas. Criterio: coincide con los casos de caracterización; sin consultas por tarjeta (sin N+1).

### Sprint 10 — Detalle, resumen anual y estadística

- [x] **10.1 Detalle de tarjeta.** `GET /api/tarjetas/:id/detalle?mes=` con filas, consumos, pagos y saldo. Criterio: tipos "pago único", "n de N" y pago correctos.
- [x] **10.2 Resumen anual.** Por mes y tarjeta: consumo, pago y deuda de crédito, más gasto de contado. Criterio: coincide con Java en crédito.
- [x] **10.3 Estadística por categoría.** Contado por mes calendario y crédito por cuota en el mes de su resumen; agrupa por categoría con porcentaje y "Sin categoría". Criterio: una compra de $120.000 en 12 cuotas aporta $10.000 por mes.

---

## Fase D — Frontend

### Sprint 11 — Base del frontend

- [x] **11.1 Proyecto Vite.** `frontend/` con React, Tailwind, React Router y lucide-react; layout responsive (primero celular) con navegación.
- [x] **11.2 Cliente Axios y sesión.** Instancia de Axios con access token en memoria, renovación automática (`POST /api/auth/refresh`, el refresh viaja en cookie httpOnly) y reintento de la petición original; las renovaciones simultáneas deben compartir una sola llamada (si no, la reutilización del token se interpreta como robo). En desarrollo, proxy de Vite de `/api` a `localhost:3000` para que la cookie funcione sin CORS. Rutas protegidas por sesión y por rol. Criterio: al vencer el access token, el usuario no ve el error.
- [x] **11.3 Login y cambio de contraseña obligatorio.**

### Sprint 12 — Administración

- [x] **12.1 Pantalla de usuarios (ADMIN).** Alta, listado, desactivar y blanquear.
- [x] **12.2 Categorías y comercios.** Alta de comercio al vuelo desde el formulario de egreso; edición de categoría y baja solo para ADMIN.

### Sprint 13 — Tarjetas y carga

- [x] **13.1 Tarjetas y resúmenes.**
- [x] **13.2 Formulario de egreso.** Crédito con cuotas y cuota inicial opcional, y contado. Aviso de compras sin resumen.
- [x] **13.3 Débito/Efectivo del mes.** Lista con alta, edición y botón Pagar.

### Sprint 14 — Dashboard y detalle

- [x] **14.1 Dashboard.** Cards por tarjeta, sección de contado, encabezado, botón Pagar y alerta de compras sin resumen.
- [x] **14.2 Detalle de tarjeta y pagos.** Tabla del mes, alta de pago manual.
- [x] **14.3 Exportar detalle a PDF.** Misma información que el PDF de Java (título, mes, resumen y tabla).

### Sprint 15 — Ingresos y estadística

- [x] **15.1 Ingresos.**
- [x] **15.2 Resumen anual y Por categoría**, con gráficos simples.

---

## Fase E — Puesta en producción

### Sprint 16 — Respaldos desde la aplicación

- [x] **16.1 Backend de respaldos.** `pg_dump`/`pg_restore` desde la API (solo ADMIN). Un archivo por día (`gastos_web_AAAA-MM-DD.dump`): un backup manual del mismo día pisa al anterior. Se conservan los 10 días más recientes. Backup automático a las 00:00 y, si el servidor estaba apagado a esa hora, al arrancar (si todavía no existe el del día). Restaurar elige un archivo de la carpeta, guarda antes una copia de seguridad (`antes-de-restaurar_...`, fuera de la rotación) y bloquea la API con 503 mientras dura.
- [x] **16.2 Pantalla «Respaldos» (solo ADMIN).** Botón «Hacer backup» que lo ejecuta y avisa con un toast; lista de los archivos de la carpeta para elegir cuál restaurar, con confirmación. Componente de toast reutilizable.
- [x] **16.3 Pruebas y documentación.** Tests de rotación, pisado del mismo día, nombres inválidos, permisos y restauración real; `CLAUDE.md`, `.env.example` y `.gitignore`.

### Sprint 17 — Endurecimiento previo al despliegue (aprobado el 03/12/2026)

Surge de la auditoría de seguridad e higiene. Todo se prueba en localhost, para llegar al servidor con el código listo. Lo que solo se puede verificar en el servidor (HTTPS, Nginx, firewall, usuario de base) queda en el sprint 18.

- [x] **17.1 Linter (ESLint).** En backend y frontend, con las reglas recomendadas; se corrige lo que marque y `npm run lint` queda documentado. Sin Prettier por ahora (reformatearía todo el código y ensuciaría el historial).
- [x] **17.2 Auditoría de eventos.** Registrar en el log: login correcto y fallido, cierre de sesiones por reutilización de token, cambio de contraseña, alta/desactivación/reactivación/blanqueo de usuarios y restauración de backups. Nunca contraseñas, tokens ni hashes.
- [x] **17.3 Aviso de configuración insegura.** Al arrancar en producción, advertir en el log si `COOKIE_SECURE` o `TRUST_PROXY` están en `false`. Solo advierte (no frena el arranque): sin HTTPS, `COOKIE_SECURE=true` rompería el login.

### Sprint 18 — Servidor del hogar

- [x] **18.1 Preparar el mini PC.** Ubuntu Server, Postgres solo en `localhost`, `ufw` con política de entrada denegada y reglas solo desde la subred, SSH solo con clave, `chrony`.
- [x] **18.2 Despliegue.** _(en producción desde el 08/12/2026; actualizaciones con `deploy/ACTUALIZAR_SERVIDOR.md`)_ Nginx sirviendo el frontend compilado y haciendo proxy de `/api`, PM2 para el backend, variables de entorno de producción. HTTPS con CA local (`mkcert`), decidido por Erich; también habilita instalar como PWA.
- [x] **18.3 Copia de los backups a otro equipo.** _(instalada el 11/12/2026: subida a Google Drive verificada con `rclone check`, ventana de internet probada y servidor sin salida fuera de ella; restauración probada por Erich, pasos en `deploy/COPIA_NUBE.md`, sección «Restaurar desde Drive»)_ El `pg_dump` nocturno y la rotación ya los hace la aplicación (sprint 16): acá solo falta la copia periódica de la carpeta de backups fuera del equipo (Google Drive, con ventana de internet automática; `copiar-backups.ps1` como copia manual extra), porque un backup en el mismo disco no protege si el disco falla. Prueba de restauración documentada.

### Sprint 19 — Etiquetas y cuentas por persona (pedido por Erich el 04/12/2026, para la v1.0.0)

Extras del mismo pedido, ya hechos: botón de tema claro/oscuro (sol y luna) arriba a la derecha y columna lateral contraíble.

- [x] **19.1 Etiquetas en el backend.** Migración 005 (`etiqueta` propia de cada usuario, con nombre y color; `etiqueta_id` opcional en egresos e ingresos con clave foránea compuesta que impide usar una etiqueta ajena), CRUD con baja soft en `/api/etiquetas` y `etiquetaId` en altas y ediciones de crédito, contado e ingresos. Criterio: una etiqueta ajena responde 404, una de baja 409 `ETIQUETA_DE_BAJA`. _(Tests escritos; falta correrlos contra PostgreSQL.)_
- [x] **19.2 Etiquetas en pantalla.** Selector opcional en los formularios de egreso e ingreso; filas resaltadas con chip de nombre en Débito/Efectivo, Ingresos y detalle de tarjeta (tema claro: fondo de color con letra oscura; tema oscuro: letra del color). Criterio: el color nunca es la única pista (siempre se lee el nombre).
- [x] **19.3 Cuentas por etiqueta.** `GET /api/etiquetas/saldos?mes=` y pantalla `/etiquetas`: por etiqueta, gastos (crédito por el mes del resumen donde se consumió, contado por fecha) menos ingresos = lo que te debe, del mes y acumulado; aviso de cuotas sin resumen; alta, edición, color, baja y reactivación. Criterio: los saldos salen en una cantidad fija de consultas y se suman en centavos.

### Sprint 20 — Cierre del proyecto

- [x] **20.1 Carga inicial.** _(hecha por Erich en el servidor; diciembre 2026 en adelante)_ Crear usuarios, tarjetas y resúmenes, y cargar las compras en cuotas en curso.
- [x] **20.2 Verificación contra Java.** _(cerrada por Erich el 11/12/2026)_ Con ambas apps en paralelo un mes, comparar los números de crédito.
- [x] **20.3 Apagar Java.** _(la app de escritorio ya no se usa ni se toma en cuenta, desde el 10/12/2026)_ `pg_dump` final de la base Java guardado como archivo histórico.

---

### Sprint 21 — Caja de ahorro (pedido por Erich el 21/12/2026)

Sección aparte del balance mensual: un depósito no es un egreso del hogar ni un retiro es un ingreso. Decisiones confirmadas por Erich: varias cajas por usuario, separada del balance del dashboard, saldo que nunca queda negativo, sin etiquetas en la primera versión y nota opcional en los movimientos (en los retiros, «¿En qué se usó?»).

- [x] **21.1 Backend de la caja de ahorro.** Migración 006 (`caja_ahorro`, `movimiento_caja` con sentido ENTRADA o SALIDA, vista `v_caja_saldo`), `/api/cajas` con baja soft y `/api/cajas/:id/movimientos` con listado por mes (saldo anterior, entradas, salidas y saldo final), concepto con sugerencias y nota opcional. Criterio: un retiro que deje el saldo negativo responde 409 `SALDO_INSUFICIENTE` (también al editar o borrar), dos retiros simultáneos no se saltean el control y una caja ajena responde 404.
- [x] **21.2 Pantallas de la caja de ahorro.** `/ahorro` con la lista de cajas y su saldo; `/ahorro/:id` con selector de mes, resumen (saldo anterior, entradas, salidas, saldo final), lista de movimientos con su nota, y botones Depositar y Retirar sobre un mismo formulario. Acceso desde «Más» y la columna lateral.
- [x] **21.3 Integración con el dashboard y documentación.** Card «Caja de ahorro» con el saldo total en el inicio (una consulta agregada más, sin romper la cantidad fija de consultas del dashboard).

---

## Ideas para después (no comprometidas)

- Instalación como PWA en el celular.
- Aviso de vencimientos próximos de resúmenes y de gastos de contado pendientes.
- Acceso desde fuera del hogar mediante VPN (WireGuard), sin abrir puertos.
