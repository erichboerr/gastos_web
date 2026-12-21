-- =============================================================
-- 006 · Caja de ahorro: cajas propias de cada usuario y sus movimientos (entradas y salidas)
-- Es una sección APARTE del balance mensual: un depósito no es un egreso del hogar ni un retiro es un
-- ingreso, así que estas tablas no se mezclan con `ingreso` ni `egreso` (ni con las estadísticas).
-- =============================================================

-- -------------------------------------------------------------
-- CAJA_AHORRO — contenedor propio de cada usuario (por banco, por objetivo...), como la tarjeta.
-- Baja soft: se conserva el historial.
-- -------------------------------------------------------------
CREATE TABLE caja_ahorro (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INT          NOT NULL REFERENCES usuario(id),
  nombre     VARCHAR(100) NOT NULL,
  habilitado BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE (usuario_id, nombre),
  -- Permite la clave foránea compuesta (id, usuario_id): un movimiento solo puede apuntar a una caja SUYA
  UNIQUE (id, usuario_id)
);

-- Sentido del movimiento: el monto siempre es positivo y el sentido dice si suma o resta
CREATE TYPE sentido_caja AS ENUM ('ENTRADA', 'SALIDA');

-- -------------------------------------------------------------
-- MOVIMIENTO_CAJA — depósito (ENTRADA) o retiro (SALIDA)
--   concepto: categoría corta con sugerencias ("DEPÓSITO", "INTERESES", "RETIRO"...)
--   nota:     detalle libre; en las salidas sirve para saber en qué se usó el dinero
-- El saldo inicial se carga como una entrada con concepto "SALDO INICIAL".
-- -------------------------------------------------------------
CREATE TABLE movimiento_caja (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INT           NOT NULL REFERENCES usuario(id),
  caja_id    INT           NOT NULL,
  sentido    sentido_caja  NOT NULL,
  fecha      DATE          NOT NULL,
  concepto   VARCHAR(100)  NOT NULL,
  monto      NUMERIC(12,2) NOT NULL CHECK (monto > 0),
  nota       VARCHAR(255),
  created_at TIMESTAMPTZ   NOT NULL DEFAULT now(),
  FOREIGN KEY (caja_id, usuario_id) REFERENCES caja_ahorro (id, usuario_id)
);

CREATE INDEX idx_movimiento_caja_fecha ON movimiento_caja (caja_id, fecha);

-- Saldo de cada caja (entradas − salidas), igual que v_resumen_saldo: el listado de cajas es un SELECT
-- sobre esta vista, sin recorrer movimientos en el código
CREATE VIEW v_caja_saldo AS
SELECT c.id AS caja_id,
       c.usuario_id,
       -- El cast deja siempre 2 decimales (una caja sin movimientos da 0.00 y no 0)
       COALESCE(SUM(CASE WHEN m.sentido = 'ENTRADA' THEN m.monto ELSE -m.monto END), 0)::NUMERIC(12,2) AS saldo
FROM caja_ahorro c
LEFT JOIN movimiento_caja m ON m.caja_id = c.id
GROUP BY c.id, c.usuario_id;
