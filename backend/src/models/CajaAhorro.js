// Modelo CajaAhorro: contenedor propio de cada usuario para su dinero ahorrado (por banco, por objetivo...).
// Baja soft con `habilitado`: se conserva el historial. No es un catálogo compartido.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const CajaAhorro = sequelize.define('caja_ahorro', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  nombre: { type: DataTypes.STRING(100), allowNull: false },
  habilitado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // baja soft
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, { updatedAt: false });
