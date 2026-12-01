// Esquemas Joi de la gestión de usuarios.
import Joi from 'joi';

// Alta: solo username y nombre. El rol NO se acepta del cliente: todo usuario creado es USUARIO
// (stripUnknown descarta cualquier `rol` que llegue). El único ADMIN sale de la semilla.
export const crearUsuarioSchema = Joi.object({
  username: Joi.string().trim().pattern(/^[a-zA-Z0-9._-]{3,30}$/).required().label('usuario')
    .messages({ 'string.pattern.base': 'El usuario debe tener de 3 a 30 caracteres: letras, números, punto, guion o guion bajo' }),
  nombre: Joi.string().trim().min(1).max(100).required().label('nombre'),
});

// Parámetro :id de la ruta
export const idSchema = Joi.object({
  id: Joi.number().integer().min(1).required().label('id'),
});
