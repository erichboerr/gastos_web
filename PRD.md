# PRD — gastos_web

> Documento de requisitos del producto. Se basa en `SPEC.md` (qué hacía la app Java) y `SCHEMA.md` (modelo de datos nuevo).
> No se programa nada hasta aprobar este PRD y el `BACKLOG.md`.

---

## 1. Objetivo

Aplicación web para llevar el control de gastos personales del hogar, usable desde PC, celular y tablet dentro de la red local. Reemplaza a la app de escritorio Java (JavaFX), que se apaga cuando la web esté funcional. Java solo sirve como guía de qué debe hacer el sistema: la web es un diseño nuevo, con base de datos y código nuevos.

## 2. Usuarios y roles

| Usuario | Rol | Qué puede hacer |
| --- | --- | --- |
| Erich | ADMIN | Todo lo del usuario común, más: crear, desactivar y blanquear contraseña de usuarios; crear y renombrar categorías; cambiar la categoría de un comercio; dar de baja comercios. |
| Lorena, Lucía (y los que se creen) | USUARIO | Cargar y ver sus propias tarjetas, resúmenes, egresos, pagos e ingresos. Crear comercios nuevos eligiendo una categoría existente. |

Reglas:

- Cada usuario ve **solo sus propios datos**, el ADMIN incluido.
- No hay registro público: los usuarios los crea el ADMIN.
- Comercios y categorías son un **catálogo compartido** por todos los usuarios, para que no se repitan.
- Todo usuario tiene desde el alta las secciones **Ingresos** y **Débito/Efectivo** (son fijas, no se crean ni se borran).
- Al crear o blanquear una contraseña, el usuario queda obligado a cambiarla en su próximo ingreso.

## 3. Alcance

### Incluye

1. Login con sesión persistente y cierre de sesión.
2. Gestión de usuarios (solo ADMIN).
3. Catálogo de categorías y comercios.
4. Tarjetas de crédito y sus resúmenes (cierre y vencimiento por mes).
5. Egresos de crédito, en un pago o en cuotas, con imputación automática de cuotas a resúmenes.
6. Egresos de contado (Débito/Efectivo): se cargan por mes calendario y se marcan como pagados.
7. Pagos de resúmenes de tarjeta.
8. Ingresos.
9. Dashboard mensual con ingresos, egresos y balance.
10. Detalle de tarjeta por mes, con exportación a PDF.
11. Resumen anual y estadística por categoría, ambos por mes.
12. Carga inicial de compras en cuotas ya en curso (indicando la cuota inicial).
13. Caja de ahorro: varias cajas por usuario con depósitos y retiros (con nota de en qué se usó), saldo que nunca queda negativo y saldo por mes. Va aparte del balance mensual.

### No incluye

- Gastos recurrentes ni "Generar mes": los gastos de contado se cargan mes a mes.
- Migración del historial de Java: la web arranca vacía.
- Restauración de backups desde la interfaz (el backup es una tarea del servidor).
- Multimoneda: todo es ARS.
- Acceso desde internet: solo red local.

## 4. Reglas de negocio

### 4.1 Contado (Débito/Efectivo)

- Son gastos que se abonan en efectivo dentro del mes: ABSA, ARBA, CLYFEMA, patente, peluquería. Nunca tienen cuotas.
- Se agrupan por **mes calendario**, sin cierres.
- Al crear el gasto, la `fecha` es la fecha en que hay que abonarlo.
- Los pagos son siempre completos: al apretar **Pagar** se guarda `fecha_pago` y el gasto queda abonado. Pendiente = sin `fecha_pago`.

### 4.2 Crédito

- Todo egreso de crédito tiene tarjeta, comercio, fecha de compra, monto y cantidad de cuotas (1 o más).
- Las cuotas se calculan con redondeo y **el residuo de centavos va a la primera cuota** (ej.: 100,00 en 3 cuotas → 33,34, 33,33, 33,33). La cuota 1 es siempre `monto − (n−1) × cuota redondeada`, así la suma coincide con el monto.
- **Imputación de cuotas a resúmenes:**
  - La cuota 1 va al resumen cuyo período contiene la fecha de compra.
  - La cuota n va al resumen cuyo `mes` es el de la cuota 1 más (n−1) meses.
  - Si el resumen todavía no existe, la cuota queda sin imputar y se avisa como "compras sin resumen".
  - Al guardar un resumen nuevo, el sistema imputa las cuotas pendientes que le corresponden.
- **Período de un resumen:** desde el día siguiente al cierre del resumen anterior (o el día 1 del mes si es el primero) hasta su `fecha_cierre`.
- **Resumen:** una fila por tarjeta y mes. El vencimiento es posterior al cierre.
- **Pagos:** siempre se imputan a un resumen concreto. El saldo del resumen es consumos menos pagos.

### 4.3 Comercio y nota

- El **comercio** es lo que es el gasto (MERCADO LIBRE, COTO). La **nota** es una referencia libre (ventilador, carnicería).
- Los nombres se normalizan a mayúsculas y son únicos en el catálogo.
- Un comercio con egresos no se borra: se da de baja.

### 4.4 Estadística

- Es **completa**: incluye contado y crédito.
- El contado cuenta en el mes calendario de su `fecha`.
- El crédito cuenta **por cuota, mes a mes**, en el mes del resumen al que está imputada (una compra de $120.000 en 12 cuotas pesa $10.000 por mes).
- Se agrupa por la categoría del comercio. Los comercios sin categoría van a "Sin categoría".

## 5. Funcionalidades y pantallas

| Pantalla | Qué muestra y qué permite |
| --- | --- |
| Login | Usuario y contraseña. Si `debe_cambiar_password`, redirige al cambio obligatorio. |
| Dashboard (mes M) | Una tarjeta por cada tarjeta de crédito: lo que se **abona** en M (resumen cuyo vencimiento cae en M, con gastos, pagos y resta) y lo que se **consume** en M (resumen cuyo cierre cae en M). Sección Débito/Efectivo del mes. Encabezado con Ingresos, Egresos y Balance. Botón Pagar. Alerta de compras sin resumen. Card «Caja de ahorro» con el saldo total de hoy (fuera del balance). |
| Detalle de tarjeta (mes M) | Consumos, pagos y saldo del resumen que cierra en M. Filas con tipo (pago único, "n de N", pago). Editar, eliminar. Exportar a PDF. |
| Débito/Efectivo (mes M) | Lista de gastos del mes calendario, pendientes y pagados. Alta, edición, borrado y Pagar. |
| Egresos | Alta de crédito o de contado. Comercio obligatorio (se puede crear al vuelo). Para crédito, cuota inicial opcional (carga de compras ya en curso). |
| Pagos | Alta manual de un pago a un resumen de tarjeta. |
| Ingresos | Alta, edición y borrado. Listado por mes. Tipos sugeridos y editables. |
| Caja de ahorro | Cajas propias de cada usuario, con su saldo. Por caja y mes: saldo anterior, depósitos, retiros y saldo final. Depositar y Retirar con nota opcional. Un retiro que deje el saldo negativo se rechaza. |
| Tarjetas | Alta, edición y baja soft. Nombre único por usuario. |
| Resúmenes | Alta y edición de mes, cierre y vencimiento, con validaciones. Al guardar, imputa cuotas pendientes. |
| Comercios | Alta (cualquier usuario). Edición de categoría y baja (solo ADMIN). |
| Categorías | Alta y renombrado (solo ADMIN). |
| Resumen anual (año Y) | Por mes: consumo, pago y deuda de crédito, y gasto de contado. Filtro por tarjeta o todas. |
| Por categoría (año Y) | Totales por categoría con porcentaje, según la regla 4.4. |
| Usuarios | Solo ADMIN: crear, listar, desactivar, blanquear contraseña. |

## 6. Requisitos no funcionales

- **Dispositivos:** diseño responsive, pensado primero para celular. Debe usarse cómodo en PC, celular y tablet.
- **Seguridad:**
  - Contraseñas con bcrypt.
  - JWT de acceso corto y refresh token con rotación, guardado como hash.
  - Todas las consultas se filtran por el usuario del token, nunca por un id que mande el cliente.
  - La base refuerza el aislamiento con claves foráneas compuestas.
  - Validación de entrada con Joi.
  - Límite de intentos de login.
- **Dinero:** `NUMERIC(12,2)` en la base; nunca `float` en el código.
- **Fechas:** se manejan como fecha sin hora (`DATE`), sin conversiones de zona horaria.
- **Rendimiento:** el dashboard sale de consultas agrupadas (vistas `v_resumen` y `v_resumen_saldo`), sin consultas por tarjeta ni por movimiento.
- **Hosting:** mini PC con Ubuntu Server solo en la LAN del hogar, sin salida a internet; una vez por mes se habilita la puerta de enlace para actualizar. Sin dominio público. En producción se usan Nginx y PM2.
- **Operación:** backup nocturno con `pg_dump` y copia periódica a otro equipo; reloj sincronizado con `chrony` en la ventana de actualización.
- **Desarrollo:** rama `dev` (no `main`) salvo indicación contraria. Sin Nginx ni PM2 en el flujo de desarrollo.

## 7. Stack y estructura

| Capa | Tecnología |
| --- | --- |
| Backend | Node.js (ES Modules), Express, Sequelize, PostgreSQL, Joi, JWT, bcrypt |
| Frontend | React, Vite, Tailwind CSS, React Router DOM, Axios, lucide-react |
| Pruebas | Runner nativo de Node (`node:test`) contra la base `gastos_web_test` |
| Producción | Nginx y PM2 en el mini PC |

Estructura del repositorio:

```text
gastos_web/
├── CLAUDE.md
├── PRD.md
├── BACKLOG.md
├── SPEC.md          # referencia del comportamiento de Java
├── SCHEMA.md        # modelo de datos
├── backend/
└── frontend/
```

## 8. Decisiones tomadas

1. Java se retira cuando la web funcione; es solo una guía.
2. Contado por mes calendario, sin cierres; pagos siempre completos.
3. Estadística completa y por cuota, mes a mes.
4. Catálogo único y compartido de comercios y categorías.
5. Sin gastos recurrentes ni "Generar mes".
6. Multiusuario con datos aislados; Erich es ADMIN; cada uno ve solo lo suyo; solo el ADMIN gestiona usuarios y cambia categorías.
7. La web arranca vacía; las cuotas en curso se cargan a mano.
8. Servidor solo en la LAN, sin salida a internet.
9. Ingresos y Débito/Efectivo son secciones fijas, no filas de tarjeta.
10. Caja de ahorro separada del balance mensual (sus movimientos no son ingresos ni egresos del hogar), con varias cajas por usuario, saldo nunca negativo y sin etiquetas en la primera versión.

## 9. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Errores en el cálculo de cuotas y períodos (era lo más frágil en Java). | Una sola función de imputación y de período, con tests por cada caso de caracterización del SPEC (sección 10). |
| Los casos de caracterización del SPEC todavía no están completos. | Completarlos con la app Java corriendo, antes del sprint 6. |
| Reloj del servidor desfasado sin internet: los JWT pueden fallar. | `chrony` y sincronización en la ventana mensual. |
| Pérdida de datos por falla del disco del mini PC. | Backup nocturno más copia a otro equipo. |
| Otro equipo de la LAN intenta acceder. | Firewall que limita a la subred, SSH solo con clave, Postgres solo en `localhost`, rate limit de login. |

## 10. Criterios de aceptación del MVP

1. Erich entra, crea a Lorena y a Lucía, y cada una entra con su usuario y cambia la contraseña.
2. Lorena carga una tarjeta, un resumen y una compra en 12 cuotas; las cuotas caen en los resúmenes correctos, y Lucía y Erich no ven nada de eso.
3. Los números de crédito del dashboard coinciden con los casos de caracterización de la app Java.
4. Un gasto de contado se carga, se ve en su mes y se marca como pagado.
5. La estadística por categoría suma contado y crédito, con el crédito repartido por cuota.
6. Una compra anterior al primer resumen aparece como "sin resumen" y se imputa sola al cargar el resumen.
7. Todo funciona desde un celular dentro de la LAN.
