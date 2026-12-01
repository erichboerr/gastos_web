// Modelo Pago: pago de un resumen de tarjeta de crédito (siempre apunta a un resumen concreto).
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Pago = sequelize.define('pago', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  tarjetaId: { type: DataTypes.INTEGER, allowNull: false },
  resumenId: { type: DataTypes.INTEGER, allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  monto: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  nota: { type: DataTypes.STRING(255) },
});
