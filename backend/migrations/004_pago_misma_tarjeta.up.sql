-- Un pago solo puede apuntar a un resumen de SU MISMA tarjeta: lo refuerza la base con una clave
-- foránea compuesta (resumen_id, tarjeta_id), igual que el aislamiento por usuario.
ALTER TABLE resumen ADD CONSTRAINT resumen_id_tarjeta_unico UNIQUE (id, tarjeta_id);

ALTER TABLE pago ADD CONSTRAINT pago_resumen_tarjeta_fk
  FOREIGN KEY (resumen_id, tarjeta_id) REFERENCES resumen (id, tarjeta_id);
