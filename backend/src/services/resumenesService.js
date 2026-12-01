// Lógica de resúmenes de tarjeta (cierre y vencimiento de cada mes).
// El `mes` del resumen se deduce de la fecha de cierre: así no puede quedar inconsistente con ella,
// y hay como máximo un resumen por tarjeta y mes (lo garantiza la base).
import { UniqueConstraintError } from 'sequelize';
import { Cuota, Pago, Resumen } from '../models/index.js';
import { conflicto, datosInvalidos, noEncontrado } from '../utils/errores.js';
import { mesDeFecha, primerDiaDelMes, sumarMeses } from '../utils/fechas.js';
import { resumenPropio, resumenesDeTarjeta } from './periodosService.js';
import { buscarPropia } from './tarjetasService.js';

// Reglas sobre las dos fechas finales (las que van a quedar guardadas)
function validarFechas(fechaCierre, fechaVencimiento) {
  const errores = [];
  if (fechaVencimiento <= fechaCierre) {
    errores.push('El vencimiento debe ser posterior al cierre');
  }
  // El vencimiento cae en el mes del cierre o en el siguiente. (Si cae más lejos casi seguro es un error
  // de tipeo en el año o el mes; así igual se permiten tarjetas que cierran a principio de mes.)
  const mesCierre = mesDeFecha(fechaCierre);
  const mesVenc = mesDeFecha(fechaVencimiento);
  if (mesVenc !== mesCierre && mesVenc !== sumarMeses(mesCierre, 1)) {
    errores.push('El vencimiento debe caer en el mes del cierre o en el siguiente');
  }
  if (errores.length) throw datosInvalidos(errores[0], errores);
}

const yaExiste = () =>
  conflicto('Esa tarjeta ya tiene un resumen para ese mes', 'RESUMEN_EXISTENTE');

// Busca un resumen del usuario o responde 404 (también si es de una tarjeta ajena)
async function buscarOFallar(id, usuarioId) {
  const resumen = await resumenPropio(id, usuarioId);
  if (!resumen) throw noEncontrado('Resumen no encontrado');
  return resumen;
}

export async function listar(usuarioId, { tarjetaId, anio }) {
  await buscarPropia(tarjetaId, usuarioId); // 404 si la tarjeta no es suya
  return resumenesDeTarjeta(tarjetaId, { anio });
}

export async function obtener(id, usuarioId) {
  return buscarOFallar(id, usuarioId);
}

export async function crear(usuarioId, { tarjetaId, fechaCierre, fechaVencimiento }) {
  const tarjeta = await buscarPropia(tarjetaId, usuarioId);
  if (!tarjeta.habilitado) {
    throw conflicto('La tarjeta está dada de baja: reactivala para cargarle resúmenes', 'TARJETA_DE_BAJA');
  }
  validarFechas(fechaCierre, fechaVencimiento);
  try {
    const resumen = await Resumen.create({
      tarjetaId, mes: primerDiaDelMes(fechaCierre), fechaCierre, fechaVencimiento,
    });
    return buscarOFallar(resumen.id, usuarioId); // releído desde la vista, con su fechaDesde
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw yaExiste();
    throw err;
  }
}

export async function modificar(id, usuarioId, cambios) {
  const actual = await buscarOFallar(id, usuarioId);
  const fechaCierre = cambios.fechaCierre ?? actual.fechaCierre;
  const fechaVencimiento = cambios.fechaVencimiento ?? actual.fechaVencimiento;
  validarFechas(fechaCierre, fechaVencimiento);
  try {
    await Resumen.update(
      { mes: primerDiaDelMes(fechaCierre), fechaCierre, fechaVencimiento }, { where: { id } });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw yaExiste();
    throw err;
  }
  return buscarOFallar(id, usuarioId);
}

// Un resumen con cuotas imputadas o pagos registrados no se borra: se perdería el historial de la deuda
export async function eliminar(id, usuarioId) {
  await buscarOFallar(id, usuarioId);
  const [cuotas, pagos] = await Promise.all([
    Cuota.count({ where: { resumenId: id } }),
    Pago.count({ where: { resumenId: id } }),
  ]);
  if (cuotas > 0 || pagos > 0) {
    throw conflicto(
      `El resumen tiene ${cuotas} cuota(s) y ${pagos} pago(s) asociados: no se puede borrar`,
      'RESUMEN_CON_MOVIMIENTOS');
  }
  await Resumen.destroy({ where: { id } });
}
