// Modelo Cuota: solo para egresos de crédito. El monto puede ser negativo (devoluciones). `resumenId` es NULL hasta que exista el resumen
// al que se imputa ("compra sin resumen").
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Cuota = sequelize.define('cuota', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  egresoId: { type: DataTypes.INTEGER, allowNull: false },
  nroCuota: { type: DataTypes.SMALLINT, allowNull: false },
  monto: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  resumenId: { type: DataTypes.INTEGER },
});
