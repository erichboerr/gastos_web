-- =============================================================
-- 001 · Reversión del esquema inicial
-- Borra en orden inverso a las dependencias. No borra la extensión citext
-- porque puede estar en uso por otras bases del servidor.
-- =============================================================

DROP VIEW  IF EXISTS v_resumen_saldo;
DROP TABLE IF EXISTS ingreso;
DROP TABLE IF EXISTS pago;
DROP TABLE IF EXISTS cuota;
DROP TABLE IF EXISTS egreso;
DROP VIEW  IF EXISTS v_resumen;
DROP TABLE IF EXISTS resumen;
DROP TABLE IF EXISTS tarjeta;
DROP TABLE IF EXISTS comercio;
DROP TABLE IF EXISTS categoria;
DROP TABLE IF EXISTS refresh_token;
DROP TABLE IF EXISTS usuario;
DROP TYPE  IF EXISTS medio_pago;
DROP TYPE  IF EXISTS rol_usuario;
