# SCHEMA — Esquema de `gastos_web`

> Borrador para revisar. Es el esquema de una **base nueva y vacía** (`gastos_web`), diseñada desde cero: Java se retira cuando la web esté lista, así que no hay compatibilidad que mantener.
> **Arranca vacía:** no se migra el historial de Java. Las compras en cuotas vigentes se cargan a mano al inicio (sección 5).
> Todo el SQL asume PostgreSQL 13 o superior.

---

## 1. Decisiones que moldean este esquema

| Decisión | Consecuencia en el modelo |
| --- | --- |
| **Multiusuario con datos aislados** (Erich, Lorena, Lucía). Cada uno carga sus tarjetas, egresos e ingresos. | `usuario_id` en tarjeta, egreso e ingreso. Sin registro público. |
| **Erich es ADMIN y usa la app como cualquiera**, más la gestión de usuarios (crear, desactivar, blanquear contraseña) y el mantenimiento del catálogo. Los demás usuarios tienen todo menos eso. | `usuario.rol`. Un solo usuario Erich con rol ADMIN. Blanquear contraseña fuerza el cambio en el próximo ingreso (`debe_cambiar_password`). |
| **Catálogo único y compartido** de comercios/conceptos y de categorías: lo usan todos los usuarios, así no se repiten. **Solo el ADMIN cambia categorías**, para que la estadística de todos sea consistente. | `comercio` y `categoria` **sin** `usuario_id`; nombre único global. Cada comercio tiene su categoría. Desaparece la descripción libre de contado. |
| **Ingresos y Débito/Efectivo** existen para todos los usuarios desde el alta. | No son filas: son secciones fijas de la app (ingreso y egreso `CONTADO`). No hay nada que precargar ni que se pueda borrar por error. |
| **Estadística por cuota, mes a mes.** Una compra de $120.000 en 12 cuotas pesa $10.000 por mes. | El crédito se agrupa por `resumen.mes` de cada cuota; el contado por mes calendario de `fecha`. |
| **Estadística completa** (contado + crédito). | Todo egreso apunta a un comercio, y el comercio a una categoría. |
| **Contado no es una tarjeta.** Son gastos que se abonan en efectivo dentro del mes. | `egreso.medio = 'CONTADO'`, sin tarjeta, sin cierres, sin cuotas. Se agrupa por mes calendario. |
| **Pagos siempre completos.** | Contado: `egreso.fecha_pago` (NULL = pendiente). Ya no hace falta un `PAGO` duplicado ni la marca `pagado`. |
| **No se portan Gastos Recurrentes ni Generar Mes.** | Se elimina `gastos_recurrentes`. |
| Un solo campo de texto libre por gasto. | `egreso.nota` (hoy `comentario`). |
| Moneda siempre ARS. | Se omite la columna `moneda` (reincorporar si algún día hace falta). |

---

## 2. Relaciones

```text
categoria ──< comercio >───────────────┐   (catálogo compartido)
                                      │
usuario                               │
   │                                  │
   ├──< tarjeta ──< resumen           │
   │       │           │              │
   │       └──< pago   │              │
   │                   │              │
   ├──< egreso >───────┼──────────────┘     egreso (CREDITO) ──< cuota >── resumen
   │                   │                    egreso (CONTADO): sin tarjeta ni cuotas
   └──< ingreso
```

**Aislamiento por usuario, reforzado en la base:** `tarjeta` tiene `UNIQUE (id, usuario_id)` y `egreso` la referencia con una **clave foránea compuesta** `(tarjeta_id, usuario_id)`. Así, aunque haya un bug en la API, la base impide que un egreso de Lucía apunte a una tarjeta de Erich. `comercio` y `categoria` son compartidos a propósito, por eso no llevan `usuario_id`.

---

## 3. Esquema

```sql
-- Nombres sin distinguir mayúsculas: "Coto" y "COTO" son el mismo comercio
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE rol_usuario AS ENUM ('ADMIN', 'USUARIO');
CREATE TYPE medio_pago  AS ENUM ('CREDITO', 'CONTADO');

-- -------------------------------------------------------------
-- USUARIO — el ADMIN (Erich) los crea; no hay registro público
-- -------------------------------------------------------------
CREATE TABLE usuario (
  id            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      CITEXT       NOT NULL UNIQUE,
  nombre        VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,              -- bcrypt
  rol           rol_usuario  NOT NULL DEFAULT 'USUARIO',
  debe_cambiar_password BOOLEAN NOT NULL DEFAULT TRUE, -- TRUE al crear o blanquear: fuerza el cambio al ingresar
  activo        BOOLEAN      NOT NULL DEFAULT TRUE, -- baja soft
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Refresh tokens con rotación: cada uso emite uno nuevo y revoca el anterior
CREATE TABLE refresh_token (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  INT         NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  token_hash  CHAR(64)    NOT NULL UNIQUE,          -- SHA-256 del token; nunca el token
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  replaced_by UUID REFERENCES refresh_token(id)
);

-- -------------------------------------------------------------
-- CATEGORIA — compartida por todos los usuarios. Reemplaza el texto libre
-- de comercio.categoria (evita "SERVICIOS" vs "SERVICIO" en la estadística)
-- -------------------------------------------------------------
CREATE TABLE categoria (
  id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre CITEXT NOT NULL UNIQUE
);

-- -------------------------------------------------------------
-- COMERCIO — catálogo único y compartido: COTO, MERCADO LIBRE, ABSA, ARBA...
-- -------------------------------------------------------------
CREATE TABLE comercio (
  id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre       CITEXT NOT NULL UNIQUE,
  categoria_id INT REFERENCES categoria(id),
  habilitado   BOOLEAN NOT NULL DEFAULT TRUE        -- baja soft
);

-- -------------------------------------------------------------
-- TARJETA — solo tarjetas de crédito reales (el "DEBITO/EFECTIVO" ya no existe como tarjeta)
-- -------------------------------------------------------------
CREATE TABLE tarjeta (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INT          NOT NULL REFERENCES usuario(id),
  nombre     VARCHAR(100) NOT NULL,
  marca      VARCHAR(50),                           -- Visa, Mastercard...
  habilitado BOOLEAN      NOT NULL DEFAULT TRUE,    -- baja soft
  UNIQUE (usuario_id, nombre),
  UNIQUE (id, usuario_id)
);

-- -------------------------------------------------------------
-- RESUMEN (hoy cierres_tarjeta) — una fila por tarjeta y mes de cierre
-- -------------------------------------------------------------
CREATE TABLE resumen (
  id                INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tarjeta_id        INT  NOT NULL REFERENCES tarjeta(id),
  mes               DATE NOT NULL CHECK (EXTRACT(DAY FROM mes) = 1),
  fecha_cierre      DATE NOT NULL,
  fecha_vencimiento DATE NOT NULL,
  UNIQUE (tarjeta_id, mes),
  CHECK (fecha_vencimiento > fecha_cierre)
);

CREATE INDEX idx_resumen_tarjeta_cierre ON resumen (tarjeta_id, fecha_cierre);

-- Período de cada resumen sin consultas extra: desde = cierre anterior + 1 día
CREATE VIEW v_resumen AS
SELECT r.*,
       COALESCE(
         LAG(r.fecha_cierre) OVER (PARTITION BY r.tarjeta_id ORDER BY r.fecha_cierre) + 1,
         r.mes
       ) AS fecha_desde
FROM resumen r;

-- -------------------------------------------------------------
-- EGRESO — toda compra o gasto. Un solo campo de texto libre: nota
--   CREDITO: tarjeta obligatoria, 1 o más cuotas; fecha = fecha de compra
--   CONTADO: sin tarjeta, sin cuotas;           fecha = fecha en que hay que abonar
-- -------------------------------------------------------------
CREATE TABLE egreso (
  id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id  INT           NOT NULL REFERENCES usuario(id),
  medio       medio_pago    NOT NULL,
  tarjeta_id  INT,                                  -- solo CREDITO
  comercio_id INT           NOT NULL REFERENCES comercio(id), -- siempre: alimenta la estadística
  fecha       DATE          NOT NULL,
  -- En CREDITO el monto puede ser negativo (devolución o reintegro, migración 002); en CONTADO siempre > 0
  monto       NUMERIC(12,2) NOT NULL CHECK (monto <> 0 AND (medio = 'CREDITO' OR monto > 0)),
  cuotas      SMALLINT      NOT NULL DEFAULT 1 CHECK (cuotas >= 1),
  -- Primera cuota que se carga (1 salvo compras ya en curso; migración 003)
  cuota_inicial SMALLINT    NOT NULL DEFAULT 1 CHECK (cuota_inicial >= 1 AND cuota_inicial <= cuotas),
  fecha_pago  DATE,                                 -- solo CONTADO: NULL = pendiente de pago
  nota        VARCHAR(255),                         -- "VENTILADOR", "CARNICERIA"
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  FOREIGN KEY (tarjeta_id,  usuario_id) REFERENCES tarjeta  (id, usuario_id),
  CHECK (
    (medio = 'CREDITO' AND tarjeta_id IS NOT NULL AND fecha_pago IS NULL)
    OR
    (medio = 'CONTADO' AND tarjeta_id IS NULL AND cuotas = 1)
  )
);

CREATE INDEX idx_egreso_usuario_fecha ON egreso (usuario_id, fecha);

-- -------------------------------------------------------------
-- CUOTA — solo egresos de CREDITO (lo valida el servicio).
-- Toda compra tiene al menos una cuota; las de pago único tienen una sola.
-- resumen_id = resumen en el que se cobra. NULL hasta que se cargue el cierre.
-- -------------------------------------------------------------
CREATE TABLE cuota (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  egreso_id  INT           NOT NULL REFERENCES egreso(id) ON DELETE CASCADE,
  nro_cuota  SMALLINT      NOT NULL,
  monto      NUMERIC(12,2) NOT NULL CHECK (monto <> 0),   -- negativo = devolución (migración 002)
  resumen_id INT REFERENCES resumen(id),
  UNIQUE (egreso_id, nro_cuota)
);

CREATE INDEX idx_cuota_resumen ON cuota (resumen_id);

-- -------------------------------------------------------------
-- PAGO — pago de un resumen de tarjeta de crédito
-- (el pago de un gasto de contado vive en egreso.fecha_pago)
-- -------------------------------------------------------------
CREATE TABLE pago (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tarjeta_id INT           NOT NULL REFERENCES tarjeta(id),
  resumen_id INT           NOT NULL REFERENCES resumen(id),  -- siempre se paga un resumen concreto
  fecha      DATE          NOT NULL,
  monto      NUMERIC(12,2) NOT NULL CHECK (monto > 0),
  nota       VARCHAR(255),
  -- Migración 004: el pago solo puede apuntar a un resumen de su misma tarjeta
  -- (requiere UNIQUE (id, tarjeta_id) en resumen)
  FOREIGN KEY (resumen_id, tarjeta_id) REFERENCES resumen (id, tarjeta_id)
);

-- Consumos, pagos y saldo de cada resumen: el dashboard es un SELECT sobre esta vista,
-- sin recorrer movimientos ni recalcular períodos
CREATE VIEW v_resumen_saldo AS
SELECT r.id AS resumen_id,
       r.tarjeta_id,
       COALESCE((SELECT SUM(c.monto) FROM cuota c WHERE c.resumen_id = r.id), 0) AS consumos,
       COALESCE((SELECT SUM(p.monto) FROM pago  p WHERE p.resumen_id = r.id), 0) AS pagos,
       COALESCE((SELECT SUM(c.monto) FROM cuota c WHERE c.resumen_id = r.id), 0)
     - COALESCE((SELECT SUM(p.monto) FROM pago  p WHERE p.resumen_id = r.id), 0) AS saldo
FROM resumen r;

-- -------------------------------------------------------------
-- INGRESO — propio de cada usuario
-- -------------------------------------------------------------
CREATE TABLE ingreso (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INT           NOT NULL REFERENCES usuario(id),
  fecha      DATE          NOT NULL,
  tipo       VARCHAR(100)  NOT NULL,                -- "Sueldo", "Extra"...
  monto      NUMERIC(12,2) NOT NULL CHECK (monto > 0)
);

CREATE INDEX idx_ingreso_usuario_fecha ON ingreso (usuario_id, fecha);
```

**Etiquetas (migración 005, `backend/migrations/005_etiquetas.up.sql`):** tabla `etiqueta` propia de cada usuario (`nombre` CITEXT único por usuario, `color` entre azul, verde, ámbar, rojo y violeta, `habilitado` para la baja soft) y columna opcional `etiqueta_id` en `egreso` e `ingreso`. Igual que con las tarjetas, la referencia es una **clave foránea compuesta** `(etiqueta_id, usuario_id)`: la base impide que un movimiento use una etiqueta de otro usuario. Con `etiqueta_id` en NULL la clave no se evalúa.

**Caja de ahorro (migración 006, `backend/migrations/006_caja_ahorro.up.sql`):** sección aparte del balance mensual, sin relación con `ingreso` ni `egreso` (un depósito no es un egreso del hogar ni un retiro es un ingreso, y mezclarlos rompería el Balance del dashboard y la estadística por categoría).

```text
usuario ──< caja_ahorro ──< movimiento_caja
```

- `caja_ahorro`: propia de cada usuario (`nombre` único por usuario, `habilitado` para la baja soft). Tiene `UNIQUE (id, usuario_id)` para la clave foránea compuesta.
- `movimiento_caja`: `sentido` (enum `sentido_caja`: `ENTRADA` o `SALIDA`), `fecha`, `concepto` (categoría corta con sugerencias), `monto` (siempre `> 0`; el sentido dice si suma o resta) y `nota` opcional (en las salidas, en qué se usó el dinero). Referencia a su caja con la clave foránea compuesta `(caja_id, usuario_id)`: la base impide cargar un movimiento en la caja de otro usuario. El saldo inicial se carga como una entrada con concepto «SALDO INICIAL».
- `v_caja_saldo`: saldo de cada caja (entradas − salidas, siempre con 2 decimales; una caja sin movimientos vale `0.00`).
- Que el saldo no quede negativo **no lo resuelve el esquema**: lo controla el servicio (ver sección 4).

---

## 4. Reglas que NO resuelve el esquema (van en la API)

- **Todas las consultas se filtran por el usuario del JWT.** Nunca por un `usuario_id` que venga del cliente.
- El rol `ADMIN` suma dos cosas al uso normal: **gestionar usuarios** (crear, desactivar, blanquear contraseña con una temporal y `debe_cambiar_password = TRUE`) y **mantener el catálogo** (crear y renombrar categorías, cambiar la categoría de un comercio). Los usuarios comunes reciben 403 en esos endpoints. Los datos personales (tarjetas, egresos, ingresos) son siempre los del usuario del JWT, también para el ADMIN: no ve los de Lorena ni los de Lucía.
- Al crear un usuario no se crea nada más: Ingresos y Débito/Efectivo son secciones fijas de la app, y comercios y categorías ya existen en el catálogo compartido.
- **Catálogo compartido:** cualquier usuario puede crear un comercio, eligiendo una categoría **existente**; el nombre se normaliza a mayúsculas y es único, así que si ya existe se reutiliza. Después, solo el ADMIN puede cambiarle la categoría, y solo el ADMIN crea o renombra categorías. Un comercio con egresos no se borra, solo se da de baja (también solo el ADMIN).
- Al guardar un egreso de CREDITO, el servicio genera las cuotas (residuo de centavos en la primera cuota) y las imputa así: la **cuota 1** va al resumen cuyo período contiene la fecha de compra (`fecha_desde <= fecha <= fecha_cierre` en `v_resumen`); la **cuota n** va al resumen cuyo `mes` es el `mes` de la cuota 1 más (n−1) meses. Se cuenta por **mes**, no por cantidad de cierres cargados: un resumen que falte no corre las cuotas siguientes (en Java sí).
- Si el resumen correspondiente todavía no existe, la cuota queda con `resumen_id` NULL y la API la muestra como "compra sin resumen". **Al guardar un resumen nuevo, el servicio imputa las cuotas pendientes** que le corresponden. Es la única pieza de escritura que reemplaza la lógica de períodos repetida en tres lugares de Java.
- **Estadística por categoría (decidido):** el contado va por el mes calendario de `fecha`. El crédito va **por cuota**, en el mes (`resumen.mes`) del resumen al que está imputada. Las cuotas sin resumen todavía no entran en la estadística y se avisan como "compras sin resumen". Ojo: el mes de un resumen es el de su cierre, no el de su vencimiento.
- **Caja de ahorro (decidido):** el saldo total de una caja nunca queda negativo. Un retiro, y también una edición o un borrado que lo provoque (por ejemplo, borrar un depósito ya gastado), responde 409 `SALDO_INSUFICIENTE`. Toda escritura corre en una transacción con la fila de la caja bloqueada (`FOR UPDATE`), así que dos pedidos simultáneos no pueden saltearse el control. Una caja dada de baja es de solo lectura (409 `CAJA_DE_BAJA`) y solo se da de baja con saldo cero (409 `CAJA_CON_SALDO`).

---

## 5. Arranque: sin migración de datos

La base `gastos_web` arranca vacía y Java se apaga cuando la web esté lista. No hay script de migración.

**Carga inicial (a mano, una sola vez):**

1. Crear el usuario ADMIN (semilla del primer despliegue) y desde ahí crear los usuarios comunes (Erich, Lorena, Lucía).
2. Cada usuario carga sus tarjetas.
3. Cada usuario carga los resúmenes (cierre y vencimiento) de los meses que tengan compras en cuotas vigentes.
4. Cargar las compras en cuotas que todavía se están pagando. **Para cargarlas con las cuotas ya pagadas hay que poder indicar la cuota inicial** (ej.: "cuota 5 de 12"). Es una necesidad de la carga manual: queda anotada en el backlog.
5. Contado e ingresos: se empieza a cargar desde el mes en curso.

**Antes de apagar Java:** guardar un `pg_dump` final de la base Java como archivo histórico de consulta.
