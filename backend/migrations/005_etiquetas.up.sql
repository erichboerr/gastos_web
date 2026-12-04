-- =============================================================
-- 005 · Etiquetas: marcan egresos e ingresos de una persona (ej.: «Lucía»)
-- Sirven para resaltar los movimientos en pantalla y para llevar la cuenta corriente con esa persona:
-- lo que se gastó con la tarjeta del usuario menos lo que esa persona ya le dio.
-- Son PROPIAS de cada usuario (no un catálogo compartido).
-- =============================================================

CREATE TABLE etiqueta (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INT         NOT NULL REFERENCES usuario(id),
  nombre     CITEXT      NOT NULL,
  color      VARCHAR(20) NOT NULL DEFAULT 'azul'
             CHECK (color IN ('azul', 'verde', 'ambar', 'rojo', 'violeta')),
  habilitado BOOLEAN     NOT NULL DEFAULT TRUE,   -- baja soft: se conserva el historial
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (usuario_id, nombre),
  -- Permite la clave foránea compuesta (id, usuario_id): un movimiento solo puede llevar una etiqueta SUYA
  UNIQUE (id, usuario_id)
);

-- Egresos e ingresos: etiqueta opcional. Con NULL la clave compuesta no se evalúa (MATCH SIMPLE).
ALTER TABLE egreso  ADD COLUMN etiqueta_id INT;
ALTER TABLE ingreso ADD COLUMN etiqueta_id INT;

ALTER TABLE egreso  ADD CONSTRAINT egreso_etiqueta_fk
  FOREIGN KEY (etiqueta_id, usuario_id) REFERENCES etiqueta (id, usuario_id);
ALTER TABLE ingreso ADD CONSTRAINT ingreso_etiqueta_fk
  FOREIGN KEY (etiqueta_id, usuario_id) REFERENCES etiqueta (id, usuario_id);

-- Solo se indexan los movimientos que tienen etiqueta (son pocos)
CREATE INDEX idx_egreso_etiqueta  ON egreso  (etiqueta_id) WHERE etiqueta_id IS NOT NULL;
CREATE INDEX idx_ingreso_etiqueta ON ingreso (etiqueta_id) WHERE etiqueta_id IS NOT NULL;
