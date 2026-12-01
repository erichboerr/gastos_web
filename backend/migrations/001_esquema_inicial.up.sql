-- =============================================================
-- 001 · Esquema inicial de gastos_web (ver SCHEMA.md, sección 3)
-- Crea tipos, tablas, vistas e índices. Base nueva y vacía.
-- =============================================================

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
  monto       NUMERIC(12,2) NOT NULL CHECK (monto > 0),
  cuotas      SMALLINT      NOT NULL DEFAULT 1 CHECK (cuotas >= 1),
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
  monto      NUMERIC(12,2) NOT NULL CHECK (monto > 0),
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
  nota       VARCHAR(255)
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
