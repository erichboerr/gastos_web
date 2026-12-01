// Modelo Comercio: catálogo COMPARTIDO de "qué es el gasto" (COTO, MERCADO LIBRE, ABSA...).
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Comercio = sequelize.define('comercio', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  nombre: { type: DataTypes.CITEXT, allowNull: false, unique: true },
  categoriaId: { type: DataTypes.INTEGER },
  habilitado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // baja soft
});
