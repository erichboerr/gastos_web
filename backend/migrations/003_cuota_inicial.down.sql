-- =============================================================
-- 003 · Reversión de la cuota inicial
-- =============================================================

ALTER TABLE egreso DROP CONSTRAINT egreso_cuota_inicial_check;
ALTER TABLE egreso DROP COLUMN cuota_inicial;
