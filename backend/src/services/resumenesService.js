// Lógica de resúmenes de tarjeta (cierre y vencimiento de cada mes).
// `mes` es la etiqueta del resumen y hay como máximo uno por tarjeta y mes (lo garantiza la base).
// Si no se envía, se usa el mes de la fecha de cierre. Puede ser también el mes ANTERIOR al del cierre:
// una tarjeta que cierra el 5/12 tiene su resumen "de noviembre" (período del 6/11 al 5/12).
import { UniqueConstraintError } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { Cuota, Pago, Resumen } from '../models/index.js';
import { conflicto, datosInvalidos, noEncontrado } from '../utils/errores.js';
import { mesDeFecha, primerDiaDelMes, sumarMeses } from '../utils/fechas.js';
import { resumenPropio, resumenesDeTarjeta } from './periodosService.js';
import { reimputarTarjeta } from './cuotasService.js';
import { buscarPropia } from './tarjetasService.js';

// Reglas sobre mes, cierre y vencimiento finales (los que van a quedar guardados)
function validarFechas(mes, fechaCierre, fechaVencimiento) {
  const errores = [];
  // El mes es el del cierre o el anterior (un mes posterior al cierre o muy anterior es un error de carga)
  const mesCierre = mesDeFecha(fechaCierre);
  if (mesDeFecha(mes) !== mesCierre && mesDeFecha(mes) !== sumarMeses(mesCierre, -1)) {
    errores.push('El mes del resumen debe ser el del cierre o el anterior');
  }
  if (fechaVencimiento <= fechaCierre) {
    errores.push('El vencimiento debe ser posterior al cierre');
  }
  // El vencimiento cae en el mes del cierre o en el siguiente. (Si cae más lejos casi seguro es un error
  // de tipeo en el año o el mes; así igual se permiten tarjetas que cierran a principio de mes.)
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

export async function crear(usuarioId, { tarjetaId, mes, fechaCierre, fechaVencimiento }) {
  const tarjeta = await buscarPropia(tarjetaId, usuarioId);
  if (!tarjeta.habilitado) {
    throw conflicto('La tarjeta está dada de baja: reactivala para cargarle resúmenes', 'TARJETA_DE_BAJA');
  }
  const mesFinal = mes ?? primerDiaDelMes(fechaCierre);
  validarFechas(mesFinal, fechaCierre, fechaVencimiento);
  try {
    // Todo en una transacción: el resumen nuevo y la re-imputación de las cuotas de la tarjeta
    const resumen = await sequelize.transaction(async (t) => {
      const nuevo = await Resumen.create(
        { tarjetaId, mes: mesFinal, fechaCierre, fechaVencimiento }, { transaction: t });
      await reimputarTarjeta(tarjetaId, { transaction: t });
      return nuevo;
    });
    return buscarOFallar(resumen.id, usuarioId); // releído desde la vista, con su fechaDesde
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw yaExiste();
    throw err;
  }
}

export async function modificar(id, usuarioId, cambios) {
  const actual = await buscarOFallar(id, usuarioId);
  // Lo que no se envía se conserva (incluido el mes: si el cierre pasa a otro mes y el mes viejo ya no
  // es válido, la validación pide enviarlo)
  const mes = cambios.mes ?? actual.mes;
  const fechaCierre = cambios.fechaCierre ?? actual.fechaCierre;
  const fechaVencimiento = cambios.fechaVencimiento ?? actual.fechaVencimiento;
  validarFechas(mes, fechaCierre, fechaVencimiento);
  try {
    await sequelize.transaction(async (t) => {
      await Resumen.update({ mes, fechaCierre, fechaVencimiento }, { where: { id }, transaction: t });
      // Cambiar el cierre o el mes mueve períodos: las cuotas se vuelven a ubicar
      await reimputarTarjeta(actual.tarjetaId, { transaction: t });
    });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw yaExiste();
    throw err;
  }
  return buscarOFallar(id, usuarioId);
}

// Un resumen con cuotas imputadas o pagos registrados no se borra: se perdería el historial de la deuda
export async function eliminar(id, usuarioId) {
  const actual = await buscarOFallar(id, usuarioId);
  const [cuotas, pagos] = await Promise.all([
    Cuota.count({ where: { resumenId: id } }),
    Pago.count({ where: { resumenId: id } }),
  ]);
  if (cuotas > 0 || pagos > 0) {
    throw conflicto(
      `El resumen tiene ${cuotas} cuota(s) y ${pagos} pago(s) asociados: no se puede borrar`,
      'RESUMEN_CON_MOVIMIENTOS');
  }
  await sequelize.transaction(async (t) => {
    await Resumen.destroy({ where: { id }, transaction: t });
    await reimputarTarjeta(actual.tarjetaId, { transaction: t });
  });
}
