// Egresos: punto de entrada único. Despacha según el medio — CREDITO se resuelve acá (tarjeta, cuotas,
// imputación) y CONTADO en contadoService.js (Débito/Efectivo, pagos completos).
// Toda consulta se filtra por el usuario de la sesión: un egreso ajeno responde 404.
// Alta y edición corren en UNA transacción: el egreso, sus cuotas y la imputación quedan juntos o no quedan.
import { sequelize } from '../db/sequelize.js';
import { Comercio, Cuota, Egreso, Etiqueta, Resumen, Tarjeta } from '../models/index.js';
import { generarCuotas } from '../utils/cuotas.js';
import { conflicto, datosInvalidos, noEncontrado } from '../utils/errores.js';
import { exigirComercioHabilitado } from './comerciosService.js';
import * as contado from './contadoService.js';
import { crearCuotasDeEgreso } from './cuotasService.js';
import { exigirUsable as exigirEtiquetaUsable } from './etiquetasService.js';
import { buscarPropia } from './tarjetasService.js';

const INCLUIR_BASE = [
  { model: Tarjeta, as: 'tarjeta', attributes: ['id', 'nombre'] },
  { model: Comercio, as: 'comercio', attributes: ['id', 'nombre'] },
  { model: Etiqueta, as: 'etiqueta', attributes: ['id', 'nombre', 'color'] },
];

// Egreso con todas sus cuotas y el resumen de cada una (una sola consulta)
const INCLUIR_CUOTAS = [
  ...INCLUIR_BASE,
  {
    model: Cuota, as: 'detalleCuotas', attributes: ['nroCuota', 'monto'],
    include: [{ model: Resumen, as: 'resumen', attributes: ['id', 'mes'] }],
  },
];
const ORDEN_CUOTAS = [[{ model: Cuota, as: 'detalleCuotas' }, 'nroCuota', 'ASC']];

// Forma pública del egreso: sin campos internos. `resumen` es null mientras la cuota no tiene resumen.
function vista(egreso) {
  const cuotasDetalle = egreso.detalleCuotas.map((c) => ({
    nroCuota: c.nroCuota,
    monto: c.monto,
    resumen: c.resumen ? { id: c.resumen.id, mes: c.resumen.mes } : null,
  }));
  return {
    id: egreso.id,
    medio: egreso.medio,
    tarjeta: egreso.tarjeta,
    comercio: egreso.comercio,
    etiqueta: egreso.etiqueta, // null si no tiene
    fecha: egreso.fecha,
    monto: egreso.monto,
    cuotas: egreso.cuotas,
    cuotaInicial: egreso.cuotaInicial,
    nota: egreso.nota,
    cuotasDetalle,
    sinResumen: cuotasDetalle.some((c) => c.resumen === null),
  };
}

async function cargar(id, usuarioId) {
  const egreso = await Egreso.findOne({
    where: { id, usuarioId, medio: 'CREDITO' }, include: INCLUIR_CUOTAS, order: ORDEN_CUOTAS,
  });
  if (!egreso) throw noEncontrado('Egreso no encontrado');
  return egreso;
}

// Medio de un egreso propio (404 si no existe o es ajeno): decide a qué servicio le toca
async function medioDe(id, usuarioId) {
  const egreso = await Egreso.findOne({ where: { id, usuarioId }, attributes: ['medio'] });
  if (!egreso) throw noEncontrado('Egreso no encontrado');
  return egreso.medio;
}

async function exigirTarjetaHabilitada(tarjetaId, usuarioId) {
  const tarjeta = await buscarPropia(tarjetaId, usuarioId); // 404 si no es suya
  if (!tarjeta.habilitado) {
    throw conflicto('La tarjeta está dada de baja: reactivala para cargarle compras', 'TARJETA_DE_BAJA');
  }
}

// Reglas sobre los valores FINALES del egreso (en una edición, los actuales mezclados con los cambios)
function validarCuotas({ monto, cuotas, cuotaInicial }) {
  if (cuotaInicial > cuotas) {
    throw datosInvalidos('La cuota inicial no puede ser mayor que la cantidad de cuotas',
      ['cuota inicial mayor que las cuotas']);
  }
  generarCuotas(monto, cuotas); // falla si el monto es muy chico para esa cantidad de cuotas
}

export async function crear(usuarioId, datos) {
  if (datos.medio === 'CONTADO') return contado.crear(usuarioId, datos);
  const { tarjetaId, comercioId, fecha, monto, cuotas, cuotaInicial, nota, etiquetaId } = datos;
  await exigirTarjetaHabilitada(tarjetaId, usuarioId);
  await exigirComercioHabilitado(comercioId);
  await exigirEtiquetaUsable(etiquetaId, usuarioId);
  validarCuotas({ monto, cuotas, cuotaInicial });

  const id = await sequelize.transaction(async (t) => {
    const egreso = await Egreso.create({
      usuarioId, medio: 'CREDITO', tarjetaId, comercioId, fecha, monto, cuotas, cuotaInicial,
      nota: nota || null, etiquetaId: etiquetaId ?? null,
    }, { transaction: t });
    await crearCuotasDeEgreso(egreso, { transaction: t });
    return egreso.id;
  });
  return vista(await cargar(id, usuarioId));
}

export async function obtener(id, usuarioId) {
  if (await medioDe(id, usuarioId) === 'CONTADO') return contado.obtener(id, usuarioId);
  return vista(await cargar(id, usuarioId));
}

// Editar regenera las cuotas (montos e imputación) a partir de los valores finales
export async function modificar(id, usuarioId, cambios) {
  if (await medioDe(id, usuarioId) === 'CONTADO') return contado.modificar(id, usuarioId, cambios);
  const actual = await Egreso.findOne({ where: { id, usuarioId, medio: 'CREDITO' } });
  if (!actual) throw noEncontrado('Egreso no encontrado');

  // Solo se exige tarjeta/comercio habilitados si cambian: se puede corregir una compra vieja de una tarjeta dada de baja
  if (cambios.tarjetaId !== undefined && cambios.tarjetaId !== actual.tarjetaId) {
    await exigirTarjetaHabilitada(cambios.tarjetaId, usuarioId);
  }
  if (cambios.comercioId !== undefined && cambios.comercioId !== actual.comercioId) {
    await exigirComercioHabilitado(cambios.comercioId);
  }
  // Igual con la etiqueta: solo se valida si cambia (poder quitarla con null o corregir una compra vieja)
  if (cambios.etiquetaId !== undefined && cambios.etiquetaId !== actual.etiquetaId) {
    await exigirEtiquetaUsable(cambios.etiquetaId, usuarioId);
  }
  const final = {
    monto: cambios.monto ?? actual.monto,
    cuotas: cambios.cuotas ?? actual.cuotas,
    cuotaInicial: cambios.cuotaInicial ?? actual.cuotaInicial,
  };
  validarCuotas(final);

  await sequelize.transaction(async (t) => {
    await actual.update({
      ...cambios,
      ...(cambios.nota !== undefined && { nota: cambios.nota || null }),
    }, { transaction: t });
    await Cuota.destroy({ where: { egresoId: actual.id }, transaction: t });
    await crearCuotasDeEgreso(actual, { transaction: t });
  });
  return vista(await cargar(id, usuarioId));
}

// Las cuotas se borran en cascada (lo hace la base)
export async function eliminar(id, usuarioId) {
  if (await medioDe(id, usuarioId) === 'CONTADO') return contado.eliminar(id, usuarioId);
  const egreso = await Egreso.findOne({ where: { id, usuarioId, medio: 'CREDITO' } });
  if (!egreso) throw noEncontrado('Egreso no encontrado');
  await egreso.destroy();
}

// Compras con alguna cuota sin resumen, con solo esas cuotas. Una consulta, sin N+1.
export async function sinResumen(usuarioId, { tarjetaId } = {}) {
  if (tarjetaId !== undefined) await buscarPropia(tarjetaId, usuarioId);
  const egresos = await Egreso.findAll({
    where: { usuarioId, medio: 'CREDITO', ...(tarjetaId !== undefined && { tarjetaId }) },
    include: [
      ...INCLUIR_BASE,
      {
        model: Cuota, as: 'detalleCuotas', attributes: ['nroCuota', 'monto'],
        required: true, where: { resumenId: null },
      },
    ],
    order: [['fecha', 'DESC'], ['id', 'DESC'], [{ model: Cuota, as: 'detalleCuotas' }, 'nroCuota', 'ASC']],
  });
  return egresos.map((e) => ({
    id: e.id,
    tarjeta: e.tarjeta,
    comercio: e.comercio,
    etiqueta: e.etiqueta,
    fecha: e.fecha,
    monto: e.monto,
    cuotas: e.cuotas,
    cuotasSinResumen: e.detalleCuotas.map((c) => ({ nroCuota: c.nroCuota, monto: c.monto })),
  }));
}
