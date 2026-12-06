-- =============================================================
-- 005 · Reversión de las etiquetas (se pierden las marcas de los movimientos)
-- =============================================================

DROP INDEX idx_ingreso_etiqueta;
DROP INDEX idx_egreso_etiqueta;
ALTER TABLE ingreso DROP CONSTRAINT ingreso_etiqueta_fk;
ALTER TABLE egreso  DROP CONSTRAINT egreso_etiqueta_fk;
ALTER TABLE ingreso DROP COLUMN etiqueta_id;
ALTER TABLE egreso  DROP COLUMN etiqueta_id;
DROP TABLE etiqueta;
