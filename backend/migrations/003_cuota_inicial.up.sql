-- =============================================================
-- 003 · Cuota inicial: compras en cuotas que ya están en curso
-- Al cargar a mano una compra de 12 cuotas que va por la 5, solo se generan las cuotas 5 a 12.
-- `fecha` pasa a ser cualquier fecha dentro del resumen en que se cobra la cuota inicial.
-- =============================================================

ALTER TABLE egreso ADD COLUMN cuota_inicial SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE egreso ADD CONSTRAINT egreso_cuota_inicial_check
  CHECK (cuota_inicial >= 1 AND cuota_inicial <= cuotas);
