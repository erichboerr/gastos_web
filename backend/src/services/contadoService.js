// Gastos de contado (Débito/Efectivo): sin tarjeta, sin cuotas, agrupados por MES CALENDARIO.
// El pago es siempre completo: "Pagar" guarda `fecha_pago`; pendiente = sin fecha de pago.
// Toda consulta se filtra por el usuario de la sesión: un gasto ajeno responde 404.
import { Op } from 'sequelize';
import { Comercio, Egreso, Etiqueta } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { datosInvalidos, noEncontrado } from '../utils/errores.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';
import { exigirComercioHabilitado } from './comerciosService.js';
import { exigirUsable as exigirEtiquetaUsable } from './etiquetasService.js';

const INCLUIR_COMERCIO = [
  { model: Comercio, as: 'comercio', attributes: ['id', 'nombre'] },
  { model: Etiqueta, as: 'etiqueta', attributes: ['id', 'nombre', 'color'] },
];

// Forma pública del gasto de contado
const vista = (e) => ({
  id: e.id,
  medio: 'CONTADO',
  comercio: e.comercio,
  etiqueta: e.etiqueta, // null si no tiene
  fecha: e.fecha,
  monto: e.monto,
  nota: e.nota,
  fechaPago: e.fechaPago,
  pagado: e.fechaPago !== null,
});

// Fecha de hoy como texto 'YYYY-MM-DD' en la hora del servidor (sin pasar por toISOString, que usa UTC
// y desde las 21 h de Argentina ya devolvería el día siguiente)
function hoy() {
  const d = new Date();
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

async function cargar(id, usuarioId) {
  const egreso = await Egreso.findOne({
    where: { id, usuarioId, medio: 'CONTADO' }, include: INCLUIR_COMERCIO,
  });
  if (!egreso) throw noEncontrado('Gasto de contado no encontrado');
  return egreso;
}

// El contado no tiene signo negativo: las devoluciones son solo de crédito
function exigirPositivo(monto) {
  if (aCentavos(monto) <= 0n) {
    throw datosInvalidos('El monto de un gasto de contado debe ser mayor que cero', ['monto inválido']);
  }
}

export async function crear(usuarioId, { comercioId, fecha, monto, nota, etiquetaId }) {
  exigirPositivo(monto);
  await exigirComercioHabilitado(comercioId);
  await exigirEtiquetaUsable(etiquetaId, usuarioId);
  const egreso = await Egreso.create({
    usuarioId, medio: 'CONTADO', tarjetaId: null, comercioId, fecha, monto, cuotas: 1, nota: nota || null,
    etiquetaId: etiquetaId ?? null,
  });
  return vista(await cargar(egreso.id, usuarioId));
}

export async function obtener(id, usuarioId) {
  return vista(await cargar(id, usuarioId));
}

export async function modificar(id, usuarioId, cambios) {
  const actual = await cargar(id, usuarioId);
  const noValidos = ['tarjetaId', 'cuotas', 'cuotaInicial'].filter((c) => cambios[c] !== undefined);
  if (noValidos.length) {
    throw datosInvalidos('Un gasto de contado no tiene tarjeta ni cuotas', noValidos.map((c) => `${c} no corresponde`));
  }
  if (cambios.monto !== undefined) exigirPositivo(cambios.monto);
  if (cambios.comercioId !== undefined && cambios.comercioId !== actual.comercioId) {
    await exigirComercioHabilitado(cambios.comercioId);
  }
  if (cambios.etiquetaId !== undefined && cambios.etiquetaId !== actual.etiquetaId) {
    await exigirEtiquetaUsable(cambios.etiquetaId, usuarioId);
  }
  // Editar no toca fecha_pago: un gasto ya pagado sigue pagado
  await actual.update({
    ...cambios,
    ...(cambios.nota !== undefined && { nota: cambios.nota || null }),
  });
  return vista(await cargar(id, usuarioId));
}

export async function eliminar(id, usuarioId) {
  const egreso = await cargar(id, usuarioId);
  await egreso.destroy();
}

// Pagar es idempotente: si ya estaba pagado no se cambia nada (se conserva la fecha de pago original)
export async function pagar(id, usuarioId, { fechaPago } = {}) {
  const egreso = await cargar(id, usuarioId);
  if (egreso.fechaPago === null) await egreso.update({ fechaPago: fechaPago ?? hoy() });
  return vista(await cargar(id, usuarioId));
}

// Deshacer el pago también es idempotente
export async function deshacerPago(id, usuarioId) {
  const egreso = await cargar(id, usuarioId);
  if (egreso.fechaPago !== null) await egreso.update({ fechaPago: null });
  return vista(await cargar(id, usuarioId));
}

// Gastos de contado de un mes calendario, con totales. `mes` llega normalizado ('2026-11-01').
export async function listarMes(usuarioId, { mes }) {
  const desde = `${mesDeFecha(mes)}-01`;
  const hasta = `${sumarMeses(mesDeFecha(mes), 1)}-01`; // exclusivo
  const egresos = await Egreso.findAll({
    where: { usuarioId, medio: 'CONTADO', fecha: { [Op.gte]: desde, [Op.lt]: hasta } },
    include: INCLUIR_COMERCIO,
    order: [['fecha', 'ASC'], ['id', 'ASC']],
  });
  // Totales exactos en centavos (nunca con float)
  let total = 0n;
  let pagado = 0n;
  for (const e of egresos) {
    const c = aCentavos(e.monto);
    total += c;
    if (e.fechaPago !== null) pagado += c;
  }
  return {
    mes: desde,
    egresos: egresos.map(vista),
    totales: { total: deCentavos(total), pagado: deCentavos(pagado), pendiente: deCentavos(total - pagado) },
  };
}
