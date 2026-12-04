// Modelo Ingreso: propio de cada usuario (Sueldo, Extra...).
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Ingreso = sequelize.define('ingreso', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  tipo: { type: DataTypes.STRING(100), allowNull: false },
  monto: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  // Etiqueta opcional (ej.: «LUCÍA» = lo que esa persona le dio al usuario)
  etiquetaId: { type: DataTypes.INTEGER },
});
