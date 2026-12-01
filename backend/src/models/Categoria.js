// Modelo Categoria: catálogo COMPARTIDO por todos los usuarios (sin usuario_id).
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Categoria = sequelize.define('categoria', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  nombre: { type: DataTypes.CITEXT, allowNull: false, unique: true },
});
