// Modelo RefreshToken: tokens de renovación con rotación. Se guarda solo el hash SHA-256.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const RefreshToken = sequelize.define('refresh_token', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  usuarioId: { type: DataTypes.INTEGER, allowNull: false },
  tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  revokedAt: { type: DataTypes.DATE },
  replacedBy: { type: DataTypes.UUID },
});
