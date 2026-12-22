// Punto único de importación de modelos + sus asociaciones.
// Las claves foráneas ya existen en la base (migraciones); acá solo se declaran para poder usar include.
import { Usuario } from './Usuario.js';
import { RefreshToken } from './RefreshToken.js';
import { Categoria } from './Categoria.js';
import { Comercio } from './Comercio.js';
import { Tarjeta } from './Tarjeta.js';
import { Resumen } from './Resumen.js';
import { Egreso } from './Egreso.js';
import { Cuota } from './Cuota.js';
import { Pago } from './Pago.js';
import { Ingreso } from './Ingreso.js';
import { Etiqueta } from './Etiqueta.js';
import { CajaAhorro } from './CajaAhorro.js';
import { MovimientoCaja } from './MovimientoCaja.js';

// `as` explícito en todas: la pluralización automática de Sequelize es inglesa y rompe nombres
// en español (ej.: "tarjeta" → "tarjetum"). Con alias fijos el código no depende de eso.
// Ojo: Egreso ya tiene un atributo `cuotas` (cantidad), por eso las filas de cuota se llaman
// `detalleCuotas`; con el mismo nombre Sequelize lanza un error de colisión.
// constraints:false evita que Sequelize intente crear/validar claves foráneas propias:
// la base ya las tiene (incluidas las compuestas que no puede expresar).
const sinFk = { constraints: false };

Usuario.hasMany(RefreshToken, { foreignKey: 'usuarioId', as: 'refreshTokens', ...sinFk });
RefreshToken.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario', ...sinFk });

Categoria.hasMany(Comercio, { foreignKey: 'categoriaId', as: 'comercios', ...sinFk });
Comercio.belongsTo(Categoria, { foreignKey: 'categoriaId', as: 'categoria', ...sinFk });

Usuario.hasMany(Tarjeta, { foreignKey: 'usuarioId', as: 'tarjetas', ...sinFk });
Tarjeta.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario', ...sinFk });

Tarjeta.hasMany(Resumen, { foreignKey: 'tarjetaId', as: 'resumenes', ...sinFk });
Resumen.belongsTo(Tarjeta, { foreignKey: 'tarjetaId', as: 'tarjeta', ...sinFk });

Usuario.hasMany(Egreso, { foreignKey: 'usuarioId', as: 'egresos', ...sinFk });
Egreso.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario', ...sinFk });
Tarjeta.hasMany(Egreso, { foreignKey: 'tarjetaId', as: 'egresos', ...sinFk });
Egreso.belongsTo(Tarjeta, { foreignKey: 'tarjetaId', as: 'tarjeta', ...sinFk });
Comercio.hasMany(Egreso, { foreignKey: 'comercioId', as: 'egresos', ...sinFk });
Egreso.belongsTo(Comercio, { foreignKey: 'comercioId', as: 'comercio', ...sinFk });

Egreso.hasMany(Cuota, { foreignKey: 'egresoId', as: 'detalleCuotas', ...sinFk });
Cuota.belongsTo(Egreso, { foreignKey: 'egresoId', as: 'egreso', ...sinFk });
Resumen.hasMany(Cuota, { foreignKey: 'resumenId', as: 'cuotas', ...sinFk });
Cuota.belongsTo(Resumen, { foreignKey: 'resumenId', as: 'resumen', ...sinFk });

Tarjeta.hasMany(Pago, { foreignKey: 'tarjetaId', as: 'pagos', ...sinFk });
Pago.belongsTo(Tarjeta, { foreignKey: 'tarjetaId', as: 'tarjeta', ...sinFk });
Resumen.hasMany(Pago, { foreignKey: 'resumenId', as: 'pagos', ...sinFk });
Pago.belongsTo(Resumen, { foreignKey: 'resumenId', as: 'resumen', ...sinFk });

Usuario.hasMany(Ingreso, { foreignKey: 'usuarioId', as: 'ingresos', ...sinFk });
Ingreso.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario', ...sinFk });

Usuario.hasMany(Etiqueta, { foreignKey: 'usuarioId', as: 'etiquetas', ...sinFk });
Etiqueta.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario', ...sinFk });
Etiqueta.hasMany(Egreso, { foreignKey: 'etiquetaId', as: 'egresos', ...sinFk });
Egreso.belongsTo(Etiqueta, { foreignKey: 'etiquetaId', as: 'etiqueta', ...sinFk });
Etiqueta.hasMany(Ingreso, { foreignKey: 'etiquetaId', as: 'ingresos', ...sinFk });
Ingreso.belongsTo(Etiqueta, { foreignKey: 'etiquetaId', as: 'etiqueta', ...sinFk });

// Caja de ahorro: cada usuario tiene las suyas y cada caja sus movimientos (entradas y salidas)
Usuario.hasMany(CajaAhorro, { foreignKey: 'usuarioId', as: 'cajasAhorro', ...sinFk });
CajaAhorro.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario', ...sinFk });
CajaAhorro.hasMany(MovimientoCaja, { foreignKey: 'cajaId', as: 'movimientos', ...sinFk });
MovimientoCaja.belongsTo(CajaAhorro, { foreignKey: 'cajaId', as: 'caja', ...sinFk });

export {
  Usuario, RefreshToken, Categoria, Comercio, Tarjeta, Resumen, Egreso, Cuota, Pago, Ingreso, Etiqueta,
  CajaAhorro, MovimientoCaja,
};
