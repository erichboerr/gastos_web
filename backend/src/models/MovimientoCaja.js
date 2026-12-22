// Modelo MovimientoCaja: depósito (ENTRADA) o retiro (SALIDA) de una caja de ahorro.
// El monto es siempre positivo; el `sentido` indica si suma o resta al saldo.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

// Valores del enum `sentido_caja` de la base
export const SENTIDOS_CAJA = ['ENTRADA', 'SALIDA'];

export const MovimientoCaja = sequelize.define('movimiento_caja', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  cajaId: { type: DataTypes.INTEGER, allowNull: false },
  sentido: { type: DataTypes.ENUM(...SENTIDOS_CAJA), allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  concepto: { type: DataTypes.STRING(100), allowNull: false },
  monto: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  // Detalle libre; en las salidas, en qué se usó el dinero
  nota: { type: DataTypes.STRING(255) },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, { updatedAt: false });
