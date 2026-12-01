// Modelo Usuario: quién entra a la app. El ADMIN los crea; no hay registro público.
import { DataTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

export const Usuario = sequelize.define('usuario', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  username: { type: DataTypes.CITEXT, allowNull: false, unique: true },
  nombre: { type: DataTypes.STRING(100), allowNull: false },
  passwordHash: { type: DataTypes.STRING(255), allowNull: false },
  rol: { type: DataTypes.ENUM('ADMIN', 'USUARIO'), allowNull: false, defaultValue: 'USUARIO' },
  // TRUE al crear o blanquear: fuerza el cambio de contraseña en el próximo ingreso
  debeCambiarPassword: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  // Nunca se serializa el hash por accidente en una respuesta de la API
  defaultScope: { attributes: { exclude: ['passwordHash'] } },
  scopes: { conPassword: { attributes: { include: ['passwordHash'] } } },
});
