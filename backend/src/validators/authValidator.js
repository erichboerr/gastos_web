// Esquemas Joi de los endpoints de autenticación.
import Joi from 'joi';

export const loginSchema = Joi.object({
  username: Joi.string().trim().max(100).required().label('usuario'),
  password: Joi.string().max(200).required().label('contraseña'),
});

// bcrypt solo usa los primeros 72 bytes: una contraseña más larga daría una falsa sensación de seguridad
export const cambiarPasswordSchema = Joi.object({
  passwordActual: Joi.string().max(200).required().label('contraseña actual'),
  passwordNueva: Joi.string().min(8).max(72).required().label('contraseña nueva'),
});
