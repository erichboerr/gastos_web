// Esquemas Joi de tarjetas.
import Joi from 'joi';

const nombre = Joi.string().trim().min(1).max(100).label('nombre');
// La marca es opcional; en la modificación se puede mandar null o vacío para borrarla
const marca = Joi.string().trim().max(50).label('marca');

export const crearTarjetaSchema = Joi.object({
  nombre: nombre.required(),
  marca: marca.allow('', null),
});

export const modificarTarjetaSchema = Joi.object({
  nombre,
  marca: marca.allow('', null),
}).min(1);

// ?incluirBajas=true para ver también las dadas de baja (y poder reactivarlas)
export const listarTarjetasSchema = Joi.object({
  incluirBajas: Joi.boolean().label('incluirBajas'),
});
