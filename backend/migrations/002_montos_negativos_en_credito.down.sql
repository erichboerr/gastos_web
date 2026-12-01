-- =============================================================
-- 002 · Reversión: vuelve a exigir montos positivos
-- Falla si ya existen devoluciones (montos negativos) cargadas: hay que borrarlas antes.
-- =============================================================

ALTER TABLE cuota DROP CONSTRAINT cuota_monto_check;
ALTER TABLE cuota ADD CONSTRAINT cuota_monto_check CHECK (monto > 0);

ALTER TABLE egreso DROP CONSTRAINT egreso_monto_check;
ALTER TABLE egreso ADD CONSTRAINT egreso_monto_check CHECK (monto > 0);
