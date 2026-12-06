// Modelo Egreso: toda compra o gasto.
//   CREDITO: tarjeta obligatoria, 1 o más cuotas, `fecha` = fecha de compra.
//   CONTADO: sin tarjeta ni cuotas, `fecha` = fecha en que hay que abonar, `fechaPago` = cuándo se pagó.
// Las reglas cruzadas las refuerza un CHECK en la base.
// El monto es NUMERIC: Sequelize lo devuelve como string, para no perder centavos con floats.
// En CRÉDITO el monto puede ser negativo (devolución o reintegro); en CONTADO siempre es positivo.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Egreso = sequelize.define('egreso', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  medio: { type: DataTypes.ENUM('CREDITO', 'CONTADO'), allowNull: false },
  tarjetaId: { type: DataTypes.INTEGER },
  comercioId: { type: DataTypes.INTEGER, allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  monto: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  cuotas: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 1 },
  // Primera cuota que se carga (1 salvo en compras ya en curso, ej.: va por la 5 de 12)
  cuotaInicial: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 1 },
  fechaPago: { type: DataTypes.DATEONLY },
  nota: { type: DataTypes.STRING(255) },
  // Etiqueta opcional (ej.: «LUCÍA»); siempre del mismo usuario (lo refuerza la clave compuesta de la base)
  etiquetaId: { type: DataTypes.INTEGER },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});
