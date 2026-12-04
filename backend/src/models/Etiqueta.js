// Modelo Etiqueta: marca propia de cada usuario para resaltar egresos e ingresos de una persona
// (ej.: «LUCÍA») y llevar la cuenta corriente con ella. No es un catálogo compartido.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

// Colores permitidos (los refuerza un CHECK en la base); el frontend les asigna su tono en cada tema
export const COLORES_ETIQUETA = ['azul', 'verde', 'ambar', 'rojo', 'violeta'];

export const Etiqueta = sequelize.define('etiqueta', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  nombre: { type: DataTypes.STRING(100), allowNull: false },
  color: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'azul' },
  habilitado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // baja soft
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, { updatedAt: false });
