-- =============================================================
-- 002 · Devoluciones: montos negativos en egresos de CRÉDITO
-- Una devolución (reintegro) se carga como un egreso de crédito con monto negativo: se divide en cuotas
-- negativas que restan del resumen, igual que en la app Java. Caso real: -2000 en 2 cuotas de -1000.
-- Contado y pagos siguen exigiendo monto positivo.
-- =============================================================

ALTER TABLE egreso DROP CONSTRAINT egreso_monto_check;
ALTER TABLE egreso ADD CONSTRAINT egreso_monto_check
  CHECK (monto <> 0 AND (medio = 'CREDITO' OR monto > 0));

ALTER TABLE cuota DROP CONSTRAINT cuota_monto_check;
ALTER TABLE cuota ADD CONSTRAINT cuota_monto_check CHECK (monto <> 0);
