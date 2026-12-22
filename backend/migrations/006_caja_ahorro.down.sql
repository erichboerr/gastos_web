-- =============================================================
-- 006 · Reversión de la caja de ahorro (se pierden las cajas y todos sus movimientos)
-- =============================================================

DROP VIEW v_caja_saldo;
DROP INDEX idx_movimiento_caja_fecha;
DROP TABLE movimiento_caja;
DROP TYPE sentido_caja;
DROP TABLE caja_ahorro;
