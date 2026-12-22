# CLAUDE.md — gastos_web

Control de gastos personales del hogar, para PC, celular y tablet dentro de la red local.
Reemplaza a una app de escritorio Java que se apaga cuando esta web funcione.

## Documentos del proyecto (leerlos antes de programar)

| Archivo | Para qué sirve |
| --- | --- |
| `PRD.md` | Qué se construye: roles, alcance y reglas de negocio. |
| `BACKLOG.md` | Sprints y tareas, con su criterio de aceptación y su estado. |
| `SCHEMA.md` | Modelo de datos (el SQL real está en `backend/migrations/`). |
| `SPEC.md` | Cómo se comportaba la app Java y los casos de caracterización. Es solo una guía: no hay que copiar sus defectos (ver sección 12). |

## Flujo de trabajo

1. Se trabaja **de a un sprint por vez**, de 2 o 3 tareas, en el orden del `BACKLOG.md`.
2. No se empieza un sprint nuevo hasta que Erich apruebe el anterior.
3. Al terminar una tarea se marca `[x]` en `BACKLOG.md`.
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

## Autenticación (sprint 2)

- **Access token:** JWT de 15 minutos en el header `Authorization: Bearer`. El frontend lo guarda **en memoria**, no en `localStorage`. Lleva solo el id; el rol y el estado se leen de la base en cada petición.
- **Refresh token:** texto opaco en cookie **httpOnly** y **de sesión** (sin `maxAge`: el navegador la borra al cerrarse y hay que volver a iniciar sesión; recargar o abrir otra pestaña con el navegador abierto recupera la sesión), `SameSite=Strict`, ruta `/api/auth`. `REFRESH_DIAS` es solo el límite de vida del token en el servidor. En la base solo se guarda su hash. Rota en cada uso; si se presenta uno ya usado, se cierran todas las sesiones del usuario.
- **Rutas de datos:** montar con `protegido` (sesión válida + contraseña ya cambiada). `exigirRol('ADMIN')` para las de administración.
- **Códigos de error** estables para el frontend: `TOKEN_EXPIRADO` (renovar y reintentar), `TOKEN_INVALIDO`, `REFRESH_INVALIDO` (ir al login), `PASSWORD_CAMBIO_REQUERIDO` (ir al cambio de contraseña), `CREDENCIALES_INVALIDAS`.
- **Producción:** `JWT_SECRET` obligatorio (32+ caracteres); `TRUST_PROXY=true` detrás de Nginx; `COOKIE_SECURE=true` solo si hay HTTPS.

## Usuarios (sprint 3)

- Solo el ADMIN gestiona usuarios (`/api/usuarios`). Todo usuario creado es `USUARIO`: el rol no se acepta del cliente, y el único ADMIN sale de `npm run seed:admin`.
- El servidor genera la contraseña temporal (12 caracteres) y la devuelve **una sola vez**, con `Cache-Control: no-store`. No se guarda en claro ni aparece en listados ni en logs.
- Desactivar o blanquear cierra todas las sesiones del usuario. El ADMIN no puede desactivarse a sí mismo.

## Catálogo compartido (sprint 4)

- **Categorías** (`/api/categorias`): todos leen; solo el ADMIN crea, renombra y borra (no se borra una con comercios).
- **Comercios** (`/api/comercios`): cualquier usuario crea, con categoría **opcional** (si elige una, debe existir; si no está la que necesita —solo el ADMIN crea categorías— el comercio queda «Sin categoría» y el ADMIN se la asigna después desde `/catalogo`); si el nombre ya existe se devuelve el existente (200) sin tocar su categoría. Solo el ADMIN cambia nombre o categoría, da de baja, reactiva y borra (no se borra uno con egresos).
- Los nombres se guardan **normalizados** (mayúsculas, sin espacios de más, con acentos y Ñ): usar siempre `normalizarNombre` de `utils/texto.js`.
- Un comercio de baja no se puede reutilizar (409 `COMERCIO_DE_BAJA`) y no aparece en el listado de usuarios comunes.
- `GET /api/comercios?q=texto` sirve para el autocompletado del formulario de egreso.

## Tarjetas y resúmenes (sprint 5)

- **Tarjetas** (`/api/tarjetas`): propias de cada usuario, ADMIN incluido. Una ajena responde 404, igual que una inexistente. Nombre y marca en mayúsculas; el nombre es único por usuario. Baja soft (`/baja`, `/reactivar`); no hay borrado.
- **Resúmenes** (`/api/resumenes`): el cliente envía `tarjetaId`, `fechaCierre`, `fechaVencimiento` y, opcionalmente, `mes` (`AAAA-MM`). Sin `mes` se usa el del cierre; con él puede ser el del cierre o el **anterior** (Mercado Pago cierra el 5/12 y su resumen es el "de noviembre"). Vencimiento posterior al cierre y dentro del mes del cierre o el siguiente. Un resumen con cuotas o pagos no se borra.
- **Períodos:** la única fuente es `services/periodosService.js` (vista `v_resumen`). Nunca recalcular períodos en otro lado: usar `periodoDeResumen`, `resumenQueContiene` o `resumenesDeTarjeta`.
- **Fechas** (`utils/fechas.js`): siempre texto `'YYYY-MM-DD'`, nunca `Date`, para que la zona horaria no corra un día. En Joi usar `fechaISO` de `validators/comun.js`.
- **Datos reales de prueba:** `backend/tests/fixtures/casosJava.json` (crédito del backup de Java, sin descripciones) con los resultados esperados por Java. Los casos explicados están en `SPEC.md`, sección 10. Los montos pueden ser **negativos** (devoluciones).
- Para validar que algo es del usuario, reutilizar `buscarPropia` de `services/tarjetasService.js`.

## Cuotas (sprint 6)

- **Generación** (`utils/cuotas.js`, `generarCuotas`): aritmética en centavos con BigInt, redondeo half up y el **residuo en la primera cuota**. Los montos negativos (devoluciones) se reparten igual con su signo; solo se aceptan en CRÉDITO.
- **Cuota inicial** (`egreso.cuota_inicial`): en compras en curso se crean solo las cuotas de `cuotaInicial` a `cuotas`. La primera cargada va al resumen cuyo período contiene `fecha`; la cuota n, al resumen del mes base + (n − cuotaInicial).
- **Imputación** (`services/cuotasService.js`): por **mes**, no por cantidad de cierres. Sin resumen → `resumen_id` NULL ("compra sin resumen").
- Cualquier alta, edición o baja de resumen llama a `reimputarTarjeta` dentro de la misma transacción. Tras crear egresos usar `crearCuotasDeEgreso`.
- Tests que dejan cuotas negativas deben vaciar la base al terminar (revertir la migración 002 falla con datos negativos).

## Egresos de crédito (sprint 7)

- **`/api/egresos`** (solo `medio: 'CREDITO'` por ahora; el contado llega en el sprint 8). Alta: `tarjetaId`, `comercioId`, `fecha`, `monto`, `cuotas` (1–60, por defecto 1), `cuotaInicial` (por defecto 1) y `nota` opcional.
- El monto llega como número o texto con hasta 2 decimales y vuelve como texto con 2 decimales. Puede ser **negativo** (devolución); cero no.
- Alta y edición corren en una transacción. **Editar regenera todas las cuotas** (montos e imputación) con los valores finales; `medio` no se puede cambiar.
- Tarjeta y comercio de baja se rechazan (409) al crear; al editar solo si se cambian, para poder corregir compras viejas.
- La respuesta trae `cuotasDetalle` (cada cuota con su resumen o `null`) y `sinResumen`. `GET /api/egresos/sin-resumen?tarjetaId=` lista las compras con cuotas pendientes y solo esas cuotas.
- Un egreso ajeno responde 404, también para el ADMIN.

## Contado y pagos (sprint 8)

- **Contado** (`medio: 'CONTADO'` en `/api/egresos`, servicio `contadoService.js`): sin `tarjetaId`, `cuotas` ni `cuotaInicial` (se rechazan con 400) y monto siempre positivo. `egresosService` despacha por medio; un crédito y un contado se distinguen solo por `medio`.
- `GET /api/egresos?mes=AAAA-MM` devuelve los gastos de contado del **mes calendario** (por `fecha`) con `totales` (`total`, `pagado`, `pendiente`, calculados en centavos).
- **Pagar:** `POST /api/egresos/:id/pagar` (`fechaPago` opcional, por defecto hoy en hora del servidor). Es idempotente: si ya estaba pagado conserva la fecha original. `DELETE /api/egresos/:id/pago` lo deshace (también idempotente). Editar un gasto no toca su pago.
- **Pagos de resumen** (`/api/pagos`): `resumenId`, `fecha`, `monto` (> 0), `nota`. La tarjeta se toma del resumen; si se envía `tarjetaId` y no coincide, 400. La base lo refuerza con la FK compuesta (migración 004). El resumen de un pago no se cambia al editar. Se puede pagar una tarjeta dada de baja.
- Validadores de monto en `validators/comun.js`: `montoConSigno` (crédito) y `montoPositivo` (contado y pagos).

## Ingresos y dashboard (sprint 9)

- **Ingresos** (`/api/ingresos`): `fecha`, `tipo` (se normaliza a mayúsculas) y `monto` (> 0). `GET /?mes=AAAA-MM` lista el mes calendario con `total`; `GET /tipos` devuelve los tipos ya usados, del más frecuente al menos, para sugerir en el formulario.
- **Dashboard** (`GET /api/dashboard?mes=AAAA-MM`, `dashboardService.js`): **cantidad fija de consultas** (6: la sexta es el saldo de la caja de ahorro), sin importar cuántas tarjetas haya; hay un test que lo verifica. No agregar consultas por tarjeta ni por movimiento.
- Por tarjeta: `aAbonar` (resumen cuyo **vencimiento** cae en M: `consumos`, `pagos`, `resta`) y `consumoDelMes` (resumen cuyo **cierre** cae en M). Sin resumen que venza en M, `aAbonar` es `null` (el frontend avisa "sin cierre definido"). Una tarjeta de baja aparece solo si tiene algo para abonar en M.
- **Encabezado:** `ingresos` del mes; `egresos` = crédito que se abona en M + gastos de contado con fecha en M (`detalleEgresos` los separa); `balance` = ingresos − egresos. Incluye también `contado` (total, pagado, pendiente, cantidades) y `comprasSinResumen` para la alerta.
- Todos los importes salen como texto con 2 decimales; los totales se suman en centavos.

## Detalle y estadísticas (sprint 10)

- **Detalle** (`GET /api/tarjetas/:id/detalle?mes=AAAA-MM` o `?resumenId=`; se pide uno de los dos): filas del resumen que **cierra** en ese mes (o del resumen indicado, que es el que usa el dashboard para "a abonar"). Cada fila trae `tipo`: `PAGO_UNICO`, `CUOTA` (`nroCuota` de `totalCuotas`, "n de N") o `PAGO`; ordenadas por fecha. `totales` = consumos, pagos y saldo. Sin resumen en ese mes: `resumen: null` y sin filas.
- **Resumen anual** (`GET /api/estadisticas/resumen-anual?anio=&tarjetaId=` o `&medio=CONTADO`): por mes y tarjeta, consumo, pago y deuda de crédito del resumen cuyo **cierre** cae en ese mes (igual que Java), y **también consumo, pago y deuda del contado** por mes calendario de su `fecha` (pago = lo ya pagado, `fecha_pago` no nulo). Con `tarjetaId` el contado es `null` (no pertenece a ninguna tarjeta); con `medio=CONTADO` es el crédito el que es `null` y no hay tarjetas. `tarjetaId` y `medio` no se combinan (400).
- **Por categoría** (`GET /api/estadisticas/por-categoria?anio=&tarjetaId=` o `&medio=CONTADO`, que cuenta solo Débito/Efectivo): contado por mes calendario de su `fecha` y crédito **por cuota, en el mes (`mes`) del resumen al que está imputada**; así $120.000 en 12 cuotas pesan $10.000 por mes. Agrupa por categoría del comercio ("Sin categoría" si no tiene), con `porcentaje`, `credito`/`contado` y `meses[12]` para gráficos. Las devoluciones restan. Las cuotas sin resumen no suman a ningún mes y se informan en `cuotasSinResumen`.
- Resumen anual y por categoría usan criterios de mes distintos a propósito: el anual replica a Java (mes de cierre) y la estadística usa el mes del resumen (para Mercado Pago, el consumo de noviembre cuenta en noviembre aunque cierre el 5/12).
- Servicios: `detalleService.js` y `estadisticasService.js`. El resumen que cierra en un mes sale de `resumenQueCierraEn` (`periodosService.js`).

## Frontend base (sprint 11)

- **Carpeta `frontend/`** (React 19, Vite, Tailwind 4, React Router 7, Axios, lucide-react). Comandos: `npm run dev`, `npm run build`, `npm test` (Vitest + Testing Library).
- **Mismo origen:** el navegador llama a `/api/...`; Vite (desarrollo) y Nginx (producción) lo reenvían al backend. No se configura CORS ni URLs absolutas.
- **Sesión:** el access token vive **solo en memoria** (`api/sesion.js`). Al recargar se recupera con el refresh token (cookie httpOnly). Todo pasa por `api/cliente.js`: agrega el token, y si vence (`TOKEN_EXPIRADO`) renueva **una sola vez para todas las peticiones simultáneas** y repite la original. Nunca llamar a `/auth/refresh` por otro camino: el refresh token rota y reusar uno viejo cierra todas las sesiones.
- **Rutas:** `RutaProtegida` (sesión, contraseña temporal → `/cambiar-password`, `rol="ADMIN"` opcional). Páginas en `src/pages/`, piezas compartidas en `src/components/` (`ui.jsx`: `Campo`, `Boton`, `Aviso`, `Encabezado`).
- **Fechas:** siempre texto `'AAAA-MM-DD'`. **Prohibido `new Date('2026-11-30')`** (se interpreta como UTC y en Argentina muestra el día anterior). Usar `utils/fechas.js` (`hoy`, `mesActual`, `sumarMeses`, `formatearFecha`, `nombreDeMes`).
- **Dinero:** los importes llegan como texto con 2 decimales; mostrar con `utils/dinero.js` (`formatearPesos`), nunca con `Number`/`parseFloat`. Los negativos son devoluciones.
- **Errores:** mostrar `mensajeDeError(err)` (`utils/errores.js`): usa los `detalles` del backend. Los códigos estables están en la sección Autenticación.
- **Diseño ("cuaderno de cuentas"):** primero celular (barra inferior; columna lateral desde `md`). Colores como variables en `index.css` (`papel`, `superficie`, `tinta`, `primario`, `marcador` para lo pendiente, `alerta`, `ok`) con modo oscuro automático. Títulos en Fraunces, texto en Hanken Grotesk, importes con `.cifras` (cifras de igual ancho). Las fuentes salen de npm (el servidor no tiene internet): no usar Google Fonts ni CDNs. Los títulos de pantalla llevan la regla doble (`Encabezado`). Textos en español rioplatense, botones con verbos ("Entrar", "Guardar contraseña").
- **Columna lateral contraíble** (`components/Layout.jsx`, desde `md`): botón arriba que la pasa a una tira de íconos (con `title` y nombre accesible por `sr-only`) y la devuelve. La elección se guarda en `localStorage` (`gastos.menuContraido`, solo una comodidad: si no hay almacenamiento igual funciona); sin elección guardada, arranca contraída en ventanas de menos de 1024 px (dos apps lado a lado en Windows). Todo enlace nuevo de la columna debe usar `rail`, `textoDe` y `ayuda` para que se contraiga bien.
- Limitación conocida: si dos pestañas recuperan la sesión en el mismo instante, el refresh token rota dos veces y se cierra la sesión (hay que volver a entrar). Raro en uso hogareño.

## Administración (sprint 12)

- **Usuarios** (`/usuarios`, solo ADMIN, `pages/Usuarios.jsx`): alta, desactivar, reactivar y blanquear. La contraseña temporal se muestra **una sola vez** en un diálogo con botón Copiar (`utils/portapapeles.js`: en `http://IP` no hay `navigator.clipboard`, por eso usa un `textarea` de respaldo dentro del `<dialog>` activo). Sobre uno mismo no hay acciones.
- **Catálogo** (`/catalogo`, solo ADMIN, `pages/Catalogo.jsx`): pestañas Comercios (búsqueda, ver bajas, editar nombre y categoría, baja/reactivar, borrar) y Categorías (alta, renombrar, borrar). Un comercio con egresos o una categoría en uso no se borran: se muestra el motivo del backend.
- **`components/SelectorComercio.jsx`:** combobox reutilizable para el formulario de egreso (sprint 13). Busca con `GET /comercios?q=`, y si no hay coincidencia exacta (normalizada igual que el backend) ofrece "Crear «NOMBRE»", permite elegir una categoría existente o dejarlo «Sin categoría» y crea. Si el backend responde `creado: false`, usa el existente. Props: `valor`, `onCambio`, `etiqueta`, `error`, `demora`.
- **Diálogos:** `components/Dialogo.jsx` usa `<dialog>` nativo (`Dialogo` y `Confirmar`). jsdom no implementa `showModal`: el polyfill está en `tests/setup.js`.
- Accesos: "Catálogo" y "Usuarios" aparecen solo para el ADMIN en la columna lateral y en "Más".

## Tarjetas y carga (sprint 13)

- **Tarjetas** (`/tarjetas`, `pages/Tarjetas.jsx`): alta, edición, baja/reactivación y botón «Nuevo gasto». Arriba muestra el aviso de compras con cuotas **sin resumen** (`GET /egresos/sin-resumen`). **Resúmenes** (`/tarjetas/:id`, `pages/TarjetaResumenes.jsx`): alta, edición y borrado; cada fila muestra el período que calcula el backend. El campo «mes» es opcional (para tarjetas que cierran a principios de mes y su resumen es el del mes anterior).
- **`components/FormularioEgreso.jsx`:** alta y edición de crédito y contado dentro de un `<Dialogo>`. El importe de crédito es el **total** de la compra; muestra la vista previa del reparto con `repartirEnCuotas` (`utils/dinero.js`, misma regla que el backend: half up y residuo en la primera cuota; los tests lo verifican). «Compra en curso» habilita la **cuota inicial**. Si al guardar alguna cuota queda sin resumen, avisa con un mensaje que hay que aceptar. Para editar se pasa `egreso`; el medio no se cambia.
- **Montos escritos por la persona:** `parsearMonto` acepta coma o punto, signo y hasta 2 decimales; no acepta separador de miles. Se envían como texto, nunca como número.
- **Débito/Efectivo** (`/contado`, `pages/Contado.jsx`): navegación por mes calendario, totales (total, pagado, pendiente), Pagar/Deshacer, edición y borrado.
- Nombres de mes en pantalla: usar `first-letter:uppercase`, no `capitalize` (que escribe «De» con mayúscula).
- La edición de gastos de **crédito** ya está soportada por el formulario, pero se enlaza desde el detalle de tarjeta (sprint 14).

## Dashboard y detalle (sprint 14)

- **Dashboard** (`/`, `pages/Inicio.jsx`): una sola llamada, `GET /dashboard?mes=` (`api/dashboard.js`). Muestra el encabezado (ingresos, egresos, balance), una card por tarjeta con **«A abonar este mes»** (resumen que vence en el mes; botón Pagar) y **«Se consume este mes»** (resumen que cierra en el mes), la card de Débito/Efectivo y la alerta de compras en cuotas sin resumen. Navega por mes; si se cambia de mes con una respuesta en vuelo, se descarta la vieja.
- **Cards de a dos por fila** (desde `md`): el inicio usa `max-w-6xl` (el resto de las pantallas `max-w-4xl`, decidido en `Layout.jsx` por la ruta) y una grilla de 2 columnas. Cada card es un `@container`: sus datos (`Dato apilable`) van en 3 columnas si la card mide 28 rem o más y, si es más angosta (tablet vertical), en una línea rótulo-importe. En celular (<`md`) sigue una card por fila y 3 columnas.
- **Pagar** (`components/FormularioPago.jsx`, `api/pagos.js`): alta y edición de pagos de resumen dentro de un `<Dialogo>`. Precarga el saldo que resta. El pago va **siempre a un resumen** (`resumenId`); el importe es positivo y se envía como texto.
- **Detalle** (`/tarjetas/:id/detalle/:resumenId`, `pages/DetalleTarjeta.jsx`): filas del resumen (`PAGO_UNICO`, `CUOTA` n de N, `PAGO`), totales y flechas para recorrer los resúmenes de la tarjeta. Se llega desde el dashboard y desde la lista de resúmenes. Editar una cuota abre el formulario con el **egreso completo** (`obtenerEgreso`), no con el monto de la cuota; borrar una cuota borra la compra con todas sus cuotas (el diálogo lo advierte). Los pagos se pueden registrar a mano, editar y borrar.
- **Filtro por categoría en el detalle:** el backend (`detalleService.js`) agrega `categoria` ({ id, nombre }; `id` null y «Sin categoría» si el comercio no tiene) a cada fila de consumo y `porCategoria` (`categoriaId`, `nombre`, `total`, `porcentaje`) con el consumo del resumen de mayor a menor, sumado en centavos (las devoluciones restan; los pagos no tienen categoría). `components/FiltroCategorias.jsx` es un bloque plegable que **arranca contraído**: al elegir una categoría la lista se filtra y «Consumos» pasa a ser el de esa categoría (pagos y saldo muestran «—»). Contraer el bloque **no** quita el filtro: su nombre queda en la barra con una ✕. El filtro se limpia al cambiar de resumen y, si la categoría ya no existe tras recargar, deja de aplicarse. El bloque lleva `no-imprimir`; con filtro activo el título impreso lo aclara.
- `esPositivo` (`utils/dinero.js`) decide el signo de un importe mirando el texto, sin pasar por `Number`.
- **Exportar a PDF (14.3):** botón «Imprimir / PDF» en el detalle, con `window.print()`; el PDF lo genera el navegador («Guardar como PDF») y no hay dependencias. Los estilos de impresión están en `index.css` (`@media print`): fuerzan colores claros, pasan el marco a una columna y ocultan lo marcado con `no-imprimir`; lo marcado con `solo-imprimir` (título con tarjeta, mes y período) solo se ve en papel. Todo botón o navegación nueva de una pantalla imprimible debe llevar `no-imprimir`.

## Ingresos y estadísticas (sprint 15)

- **Ingresos** (`/ingresos`, `pages/Ingresos.jsx`, `api/ingresos.js`): lista por mes calendario con el total del mes; alta, edición y borrado. En un mes distinto del actual, el alta propone el día 1 de ese mes (para que el ingreso quede en la lista que se está viendo). **`components/FormularioIngreso.jsx`:** el tipo es texto libre con los ya usados como botones de sugerencia (los 6 más frecuentes, `GET /ingresos/tipos`); si las sugerencias no llegan, el formulario funciona igual. El backend normaliza el tipo a mayúsculas.
- **Estadísticas** (`/estadisticas`, `pages/Estadisticas.jsx`, `api/estadisticas.js`): dos pestañas (Resumen anual y Por categoría) con selector de año y filtro de tarjeta (incluye las de baja). Cada pestaña pide solo lo suyo y **la respuesta guarda a qué pestaña pertenece**: así, al cambiar de pestaña no se dibuja la nueva con datos de la vieja.
  - *Resumen anual:* totales, gráfico por mes, tabla de 12 meses con fila de total, y totales por tarjeta (solo con «Todas»). Con una tarjeta elegida no hay contado (el backend lo devuelve `null`).
  - *Por categoría:* una fila por categoría con total, porcentaje, reparto crédito/contado y un gráfico «Mes a mes» desplegable; aviso de cuotas sin resumen (no suman a ningún mes).
- **`components/GraficoBarras.jsx`:** gráfico de barras propio, sin librería de gráficos. Recibe `series` y `filas` con importes en texto: los pasa a número **solo para la altura de las barras**; lo que se muestra sale de `formatearPesos`. Cada columna es un `role="img"` con su descripción completa y hay leyenda con nombres (el color no es la única pista). Los negativos no dibujan barra.
- **Filtro «Tarjeta»** (ambas pestañas): «Todas», «Débito/Efectivo» (`api.FILTRO_CONTADO`, se envía como `medio=CONTADO`) y cada tarjeta. En el resumen anual la tabla agrupa columnas «Crédito» y «Débito/Efectivo» (consumo, pago, deuda) según lo que trae la respuesta (`totales.credito`/`totales.contado` en `null` = no corresponde).
- **Eje vertical de los gráficos:** `GraficoBarras` dibuja marcas y líneas de guía con `utils/escala.js` (`escalaEje`: pasos de 1, 2 o 5 × 10^n, a lo sumo 6 tramos; 10.000 en 10.000 para datos de decenas de miles, 20.000 en 20.000 para ~100.000...). Los rótulos salen de `rotuloEje`, no de `Number` sobre importes.
- Se eliminó `pages/Pendiente.jsx` (pantalla provisoria): ya no queda ninguna sección sin construir.

## Respaldos (sprint 16)

- **Servicio** (`services/respaldosService.js`): `pg_dump --format=custom`, `pg_restore` y `psql` con `execFile` (sin shell). La contraseña viaja solo por `PGPASSWORD`; nunca en argumentos ni en logs. Los tests inyectan un `ejecutar` falso.
- **Un archivo por día**: `gastos_web_AAAA-MM-DD.dump` (fecha local del servidor). Un backup del mismo día **pisa** al anterior (se escribe a `.tmp` y se renombra: si falla, el bueno queda). Rotación por **cantidad** (`BACKUP_DIAS`, 10), no por antigüedad.
- **Restaurar** (`POST /api/respaldos/restaurar`, `{ nombre }`): el nombre debe cumplir `NOMBRE_VALIDO` y figurar en la carpeta (el cliente nunca manda rutas). Antes guarda `antes-de-restaurar_AAAA-MM-DD_HH-MM-SS.dump` (fuera de la rotación de 10; se conservan las últimas 3) y reemplaza la base en una transacción: `pg_restore` convierte el backup a SQL y `psql` vacía el esquema `public` y lo carga (no se usa `--clean`, que fallaba con backups anteriores a una migración). Si falla, la base queda como estaba. Tras restaurar un backup viejo sin volver de versión, correr `npm run migrar`. Se pierden las sesiones: el frontend cierra sesión y va a `/login`.
- **Exclusión mutua** (`conBloqueo`): una sola operación a la vez (409 `RESPALDO_EN_CURSO`). Mientras se restaura, `middlewares/mantenimiento.js` responde 503 `EN_MANTENIMIENTO` a todo menos `/api/health`.
- **Automático** (`services/programadorRespaldos.js`, sin dependencias): `setTimeout` hasta la próxima medianoche local; al arrancar el servidor hace el backup del día si todavía no existe (equipo apagado a las 00:00). Nunca tumba el proceso: si falla, queda en el log y en `ultimoErrorAutomatico` (la pantalla lo avisa). En tests no corre; se desactiva con `BACKUP_AUTOMATICO=false`.
- **API** (solo ADMIN): `GET /api/respaldos` (`respaldos`, `conservarDias`, `ocupado`, `ultimoErrorAutomatico`), `POST /api/respaldos`.
- **Entorno:** `BACKUP_DIR`, `BACKUP_DIAS`, `PG_BIN_DIR` (si `pg_dump` no está en el PATH, típico en Windows) y `BACKUP_AUTOMATICO`. La carpeta `backups/` está en `.gitignore`. En tests `BACKUP_DIR` apunta a una carpeta temporal por proceso (`tests/setup.js`).
- **Frontend:** `/respaldos` (`pages/Respaldos.jsx`, solo ADMIN, en la columna lateral y en «Más»). «Hacer backup ahora» avisa con un toast; «Restaurar» pide confirmación y explica el reemplazo. Toast reutilizable: `ToastProvider` (en `main.jsx`) y `useToast().mostrar(texto, 'ok' | 'error')`, con `role="status"` y autodescarte a los 4 s.
- **Tests:** `respaldosArchivos.test.js` (sin base, ejecutor falso) y `respaldos.test.js` (con `pg_dump`/`pg_restore`/`psql` reales: requieren las herramientas cliente de PostgreSQL).

## Endurecimiento (sprint 17)

- **Linter:** ESLint 10 en `backend/` y `frontend/` (`npm run lint`, debe quedar sin errores ni avisos antes de cada commit). El frontend usa `@eslint-react/eslint-plugin` (incluye `rules-of-hooks` y `exhaustive-deps`) y no `eslint-plugin-react`, que no soporta la 10; el backend usa solo las reglas recomendadas con `globals.node`. Sin Prettier a propósito (reformatearía todo el código). En el frontend está desactivada **solo** `@eslint-react/set-state-in-effect` (marca el patrón «cargar datos al abrir la pantalla»), además de reglas de nomenclatura y, en tests, `no-context-provider`/`no-use-context`. Se ignora `dist/`; los tests y `*.config.js` tienen globals de Node. Se permite no usar variables con `_` y omitir campos al desestructurar. React 19: contextos con `<Contexto value>` y `use(Contexto)`.
- **Auditoría** (`utils/auditoria.js`, `auditar(evento, datos)`): una línea `AUDITORIA EVENTO clave=valor` en el log por login correcto/fallido/bloqueado, cierre de sesiones por reutilización de token, cambio de contraseña, alta/baja/reactivación/blanqueo de usuarios, backup manual y restauración. Solo se aceptan los campos de `CAMPOS_PERMITIDOS` (nunca contraseñas, tokens ni hashes) y los valores se limpian (sin saltos de línea). En un login fallido de un usuario inexistente **no** se registra lo escrito (`username=desconocido`), por si alguien pegó su contraseña en ese campo. Los eventos de usuarios y respaldos se registran en el **controlador**, después de que el servicio tuvo éxito. Un evento nuevo se agrega primero a `EVENTOS`. Los tests reemplazan `destino.escribir` para leer lo registrado.
- **Avisos de configuración** (`config/advertencias.js`, función pura que usa `server.js` al arrancar): en producción advierte `COOKIE_SECURE=false`, `TRUST_PROXY=false`, `BCRYPT_RONDAS` < 10, usuario de base `postgres` y `BACKUP_AUTOMATICO=false`. **Solo advierte, no frena el arranque**: sin HTTPS, `COOKIE_SECURE=true` haría que el navegador descarte la cookie de sesión.
- **Lo que se dejó para el servidor (sprint 18, ya resuelto):** HTTPS (certificado local), Nginx con límites y cabeceras de seguridad (helmet solo cubre la API), usuario de PostgreSQL con permisos mínimos (necesita ser dueño de la base para que restaurar funcione), copia de los backups a otro equipo y PM2 con log rotado (la auditoría sale por la consola).

## Servidor del hogar (sprint 18)

- **Equipo:** mini PC Asus PB60 (i3, 4 GB de RAM, SSD de 256 GB) con Ubuntu Server 26.04.1, IP fija `192.168.1.50`, acceso como `gastos.local` (mDNS con `avahi`). Sin salida a internet salvo una **ventana** que abre `ventana-internet` (agrega la ruta por defecto, corre un comando y la quita siempre); la subida nocturna de backups y la actualización mensual del sistema pasan por ella.
- **Guía de instalación:** `deploy/GUIA_SERVIDOR.md` (parte 1, tarea 18.1: instalación, SSH con clave, `ufw`, `chrony`, PostgreSQL en `localhost`). Parte 2 (tarea 18.2) en `deploy/GUIA_SERVIDOR_2.md`, con `nginx-gastos.conf`, `ecosystem.config.cjs` (PM2, una sola instancia por el programador de backups), `logrotate-gastos` y `env.produccion.example`. El frontend se compila en la PC y se copia `dist/` por `scp`; el servidor solo corre el backend. `index.html` se sirve sin caché para evitar un frontend viejo en el navegador.
- **Ramas:** el servidor corre `main` (`git clone --branch main`); se trabaja y prueba en `dev`. Para publicar: `git checkout main && git merge --no-ff dev && git tag vX.Y.Z && git push origin main --tags`. Para actualizar el servidor: `git pull` (en `main`) y los pasos de «Actualizar la aplicación» de la guía 2.
- **Deploy limpio:** `deploy/ACTUALIZAR_SERVIDOR.md` es la guía paso a paso de cada actualización (verificaciones previas, publicar en `main` con etiqueta, backend, `dist` y vuelta atrás). En el servidor solo se baja `backend/` y `deploy/` (`git sparse-checkout set backend deploy`) y `frontend/` contiene solo `dist`; antes de copiar un `dist` nuevo se borra el viejo (`scp` no elimina los archivos que dejaron de usarse).
- **Copia de backups a Google Drive** (tarea 18.3, guía `deploy/COPIA_NUBE.md`): `gastos-subida.timer` dispara a las 00:30 `ventana-internet /usr/local/bin/subir-backups`, que sube los `.dump` con `rclone` (config en `/etc/gastos_web/rclone.conf`, alcance `drive.file`, carpeta `gastos_web_backups`), verifica con `rclone check` y borra de Drive lo de más de 180 días; el resultado queda en `/var/lib/gastos_web/ultima-subida.txt`. Sin cifrar, por decisión de Erich (cuenta personal). Se instala con `deploy/instalar-subida.sh`; el servidor arranca sin ruta por defecto (se quita del netplan). Instalada y probada en el servidor el 11/12/2026 (el servidor ya no tiene ruta por defecto, ni IPv4 ni IPv6: `dhcp6: false` y `accept-ra: false` en netplan). `deploy/copiar-backups.ps1` queda como copia manual extra desde la PC. Los `.sh`, `.service` y `.timer` van con saltos de línea LF (`.gitattributes`).
- **HTTPS con certificado local** (`mkcert`, generado en la PC de Erich y copiado al servidor; la CA se instala en cada dispositivo); con él `COOKIE_SECURE=true`.

## Etiquetas, cuentas y tema (sprint 19)

- **Etiquetas** (`/api/etiquetas`, `etiquetasService.js`): propias de cada usuario (ADMIN incluido); una ajena responde 404. Nombre normalizado con `normalizarNombre` (único por usuario, 409 `ETIQUETA_EXISTENTE`), `color` ∈ `COLORES_ETIQUETA` (`azul` por defecto, `verde`, `ambar`, `rojo`, `violeta`), baja soft (`/baja`, `/reactivar`), sin borrado. Egresos (crédito y contado) e ingresos aceptan `etiquetaId` (entero o `null` para quitarla). Se valida con `exigirUsable` (404 ajena, 409 `ETIQUETA_DE_BAJA`) solo si se crea o se cambia: así se pueden corregir movimientos viejos. La base lo refuerza con la FK compuesta de la migración 005.
- **Saldos** (`GET /api/etiquetas/saldos?mes=AAAA-MM`): cantidad fija de consultas (3 SQL + `Etiqueta.findAll`) sin importar cuántas etiquetas haya; sumas en centavos (`aCentavos`/`deCentavos`). Criterios: crédito en el mes del resumen al que está imputada cada cuota (`resumen.mes`: cuándo se **consumió**, igual que la estadística por categoría; decidido por Erich el 05/12/2026 porque la deuda de la persona nace al comprar, no al vencer el resumen — distinto de «Egresos» del dashboard, que cuenta al vencer), contado e ingresos por su `fecha`. `saldo` = gastos − ingresos: **positivo = la persona te debe, negativo = saldo a favor**. Cada etiqueta trae `mes` y `acumulado` (hasta el fin del mes pedido, arrastra meses anteriores) y `cuotasSinResumen` aparte. Una etiqueta de baja solo aparece si tiene movimiento.
- **Detalle de tarjeta:** cada fila trae `etiqueta` (`{ id, nombre, color }` o `null`); las filas de pago, siempre `null`.
- **Frontend:** `api/etiquetas.js`; `components/SelectorEtiqueta.jsx` (lista opcional «Sin etiqueta»; mantiene la etiqueta actual aunque esté de baja y envía `etiquetaId: null` para quitarla); `components/EtiquetaChip.jsx` (chip con el nombre, exporta `COLORES_ETIQUETA`); `pages/Etiquetas.jsx` (`/etiquetas`, «Cuentas por etiqueta»: navegación por mes, acumulado y mes por persona, alta, edición, color, baja y reactivación; en la columna lateral y en «Más»).
- **Resaltado:** la fila lleva `fila-etiqueta` y `data-etiqueta="color"`; el nombre y el importe llevan `texto-etiqueta`. Los colores salen de `--et` en `index.css`: en tema claro, fondo suave del color con letra de la tinta; en oscuro, sin fondo y letra del color (tono más claro). Siempre hay chip con el nombre, así que el color no es la única pista. En impresión se anula el color (blanco y negro). Toda lista nueva con movimientos etiquetables debe usar estas clases.
- **Tema claro/oscuro** (`components/BotonTema.jsx`, arriba a la derecha del marco, sol y luna a los lados): fija `data-tema="claro"|"oscuro"` en `<html>` y lo recuerda en `localStorage` (`gastos.tema`, solo una comodidad). Sin elección manda el del sistema. `public/tema-inicial.js` lo aplica antes de pintar (script externo, porque la CSP de Nginx no admite inline). Los colores nuevos deben definirse en los tres lugares de `index.css`: base, `prefers-color-scheme: dark` con `:not([data-tema="claro"])` y `[data-tema="oscuro"]`.
- **Migración 005 en el servidor:** primero un backup desde la pantalla Respaldos y después `npm run migrar` en `backend/`.

## Caja de ahorro (sprint 21)

- **Sección aparte del balance mensual:** sus movimientos **no** son `ingreso` ni `egreso` y no entran en el Balance del dashboard ni en las estadísticas. Un retiro para pagar algo no cuenta dos veces: ese gasto se carga aparte como contado.
- **Cajas** (`/api/cajas`, `cajasService.js`): propias de cada usuario, ADMIN incluido; una ajena responde 404. Nombre normalizado con `normalizarNombre` (único por usuario, 409 `CAJA_EXISTENTE` o `CAJA_DE_BAJA` si choca con una de baja), baja soft (`/baja`, `/reactivar`), sin borrado. `GET /` trae las cajas **con su saldo en una sola consulta** (vista `v_caja_saldo`) y un `total`; `?incluirBajas=true` incluye las de baja. Solo se da de baja una caja **sin saldo** (409 `CAJA_CON_SALDO`).
- **Movimientos** (`/api/cajas/:id/movimientos`, `movimientosCajaService.js`): `sentido` (`ENTRADA` o `SALIDA`), `fecha`, `monto` (siempre > 0), `concepto` (se normaliza a mayúsculas; si falta queda `DEPÓSITO` o `RETIRO` según el sentido) y `nota` opcional. En los retiros la nota es el «¿En qué se usó?» de la pantalla. El saldo inicial se carga como entrada con concepto «SALDO INICIAL». Un movimiento solo se alcanza por **su** caja (si no, 404).
- **Saldo nunca negativo:** un retiro, y también una edición o un borrado que lo provoque, responde 409 `SALDO_INSUFICIENTE`. Se controla el **saldo total** de la caja, no el acumulado día por día. Toda escritura corre en una transacción con la fila de la caja bloqueada (`FOR UPDATE`, vía `conCajaBloqueada`), así dos pedidos simultáneos no se saltean el control; hay un test que lo verifica. Una caja de baja es de solo lectura (409 `CAJA_DE_BAJA`).
- **Listado del mes** (`GET /api/cajas/:id/movimientos?mes=AAAA-MM`): `saldoAnterior` (todo lo anterior al mes), `entradas` y `salidas` del mes, `saldoFinal` (saldo al cierre de ese mes) y `saldoActual` (con todos los movimientos, de cualquier fecha), más la lista ordenada por fecha y orden de carga. Todo se suma en centavos.
- **Sugerencias:** `GET /api/cajas/conceptos?sentido=` devuelve los conceptos que el usuario ya usó (de todas sus cajas), del más frecuente al menos. Va antes de `/:id` en el router.
- **Base:** migración 006. La vista `v_caja_saldo` devuelve siempre 2 decimales (cast a `NUMERIC(12,2)`). `nombre` de `caja_ahorro` es `VARCHAR`, no `CITEXT`: el servicio normaliza a mayúsculas antes de guardar.
- **Frontend (21.2):** `api/cajas.js`; `pages/Ahorro.jsx` (`/ahorro`: total ahorrado y una card por caja con Depositar, Retirar, Editar y Dar de baja o Reactivar; «Mostrar cajas dadas de baja» como en Tarjetas) y `pages/CajaDetalle.jsx` (`/ahorro/:id`: navegación por mes, resumen con saldo anterior, depósitos, retiros y saldo final, y la lista con la nota debajo del concepto). En la columna lateral y en «Más» el acceso es «Caja de ahorro» con el ícono `PiggyBank`; **no** va en la barra inferior (ya tiene 4 secciones más «Más»).
- **Formularios:** `components/FormularioCaja.jsx` (alta con «Saldo inicial» opcional: crea la caja y después carga una entrada «SALDO INICIAL» de hoy; si esa segunda llamada falla, la caja queda creada y la pantalla lo avisa) y `components/FormularioMovimientoCaja.jsx` (**uno solo** para depositar y retirar según `sentido`: en los retiros la nota se llama «¿En qué se usó?», muestra el saldo disponible y frena antes de enviar un retiro mayor al saldo con `esMayorQue` de `utils/dinero.js`; el concepto es opcional y se sugieren los ya usados). El título del diálogo sale de `tituloDeMovimiento` (`utils/cajas.js`). Al editar un campo se borra su error, para que un aviso viejo no quede a la vista con el dato ya corregido.
- **Botones deshabilitados en vez de errores:** Retirar sin saldo, y Dar de baja con saldo (con el aviso «Retirá el saldo antes de darla de baja»). El backend sigue siendo la barrera real (409). Una caja de baja se ve atenuada y es de solo lectura en el detalle.
- **Dashboard (21.3):** `GET /api/dashboard` suma `cajaAhorro` (`total` y `cantidad`): saldo **de hoy** de las cajas habilitadas del usuario, en **una consulta agregada** sobre `v_caja_saldo` (no cambia con el mes que se mira y no entra en ingresos, egresos ni balance). En `Inicio.jsx`, `CardAhorro` muestra el total ahorrado y enlaza a `/ahorro`; sin cajas invita a crear una.
- **Migración 006 en el servidor:** primero un backup desde la pantalla Respaldos y después `npm run migrar` en `backend/`.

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
