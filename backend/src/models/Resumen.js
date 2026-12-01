// Modelo Resumen: una fila por tarjeta y mes de cierre (cierre y vencimiento).
// `mes` es DATEONLY y la base exige que sea el día 1.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Resumen = sequelize.define('resumen', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  tarjetaId: { type: DataTypes.INTEGER, allowNull: false },
  mes: { type: DataTypes.DATEONLY, allowNull: false },
  fechaCierre: { type: DataTypes.DATEONLY, allowNull: false },
  fechaVencimiento: { type: DataTypes.DATEONLY, allowNull: false },
});
