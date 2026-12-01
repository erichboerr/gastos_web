// Conexión única a PostgreSQL con Sequelize.
// El esquema lo crean las migraciones SQL (src/db/migrar.js), nunca sequelize.sync().
import { Sequelize } from 'sequelize';
import { config } from '../config/env.js';

export const sequelize = new Sequelize(config.db.nombre, config.db.usuario, config.db.password, {
  host: config.db.host,
  port: config.db.puerto,
  dialect: 'postgres',
  logging: false,
  // Reglas de convención compartidas por todos los modelos
  define: {
    freezeTableName: true, // las tablas se llaman igual que el modelo (usuario, egreso...)
    underscored: true,     // campos camelCase en JS, snake_case en la base
    timestamps: false,     // created_at/updated_at se declaran a mano donde existen
  },
});
