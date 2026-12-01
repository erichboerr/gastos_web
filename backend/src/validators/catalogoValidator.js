// Esquemas Joi del catálogo compartido (categorías y comercios).
import Joi from 'joi';

const nombre = Joi.string().trim().min(1).max(100).label('nombre');
const categoriaId = Joi.number().integer().min(1).label('categoría');

export const categoriaSchema = Joi.object({
  nombre: nombre.required(),
});

// Alta de comercio: nombre y categoría obligatorios (la estadística depende de la categoría)
export const crearComercioSchema = Joi.object({
  nombre: nombre.required(),
  categoriaId: categoriaId.required(),
});

// Modificación (solo ADMIN): al menos uno de los dos campos
export const modificarComercioSchema = Joi.object({
  nombre,
  categoriaId,
}).min(1);

// Filtros del listado de comercios: ?q=texto&incluirBajas=true
export const listarComerciosSchema = Joi.object({
  q: Joi.string().trim().max(100).allow('').label('búsqueda'),
  incluirBajas: Joi.boolean().label('incluirBajas'),
});
