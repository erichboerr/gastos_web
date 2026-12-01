// Modelo Tarjeta: solo tarjetas de crédito; cada una pertenece a un usuario.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Tarjeta = sequelize.define('tarjeta', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  nombre: { type: DataTypes.STRING(100), allowNull: false },
  marca: { type: DataTypes.STRING(50) },
  habilitado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // baja soft
});
