// Cuotas de los egresos de crédito: creación e imputación a resúmenes.
//
// Reglas de imputación (SCHEMA.md, sección 4):
//   · La PRIMERA cuota cargada (la 1, o la `cuotaInicial` en compras ya en curso) va al resumen cuyo
//     período contiene la fecha del egreso.
//   · La cuota n va al resumen cuyo `mes` es el de esa primera cuota + (n − cuotaInicial) meses.
//     Se cuenta por MES, no por cantidad de cierres cargados: un resumen faltante no corre las demás
//     cuotas (en la app Java sí las corría).
//   · Si el resumen que corresponde no existe, la cuota queda sin imputar (resumen_id NULL) y se informa
//     como "compra sin resumen". Se imputa sola cuando el resumen se carga.
import { Cuota, Egreso } from '../models/index.js';
import { generarCuotas } from '../utils/cuotas.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';
import { resumenQueContieneEn, resumenesDeTarjeta } from './periodosService.js';

// Calcula a qué resumen va cada cuota. FUNCIÓN PURA (no toca la base): recibe los resúmenes ya cargados.
// Devuelve un Map nroCuota → resumenId (o null).
export function planificarImputacion({ fecha, cuotaInicial, nrosCuota }, resumenes) {
  const base = resumenQueContieneEn(resumenes, fecha);
  const idPorMes = new Map(resumenes.map((r) => [mesDeFecha(r.mes), r.id]));
  const plan = new Map();
  for (const nro of nrosCuota) {
    if (!base) {
      plan.set(nro, null); // sin resumen para la primera cuota no se puede ubicar ninguna
    } else {
      const mes = sumarMeses(mesDeFecha(base.mes), nro - cuotaInicial);
      plan.set(nro, idPorMes.get(mes) ?? null);
    }
  }
  return plan;
}

// Escribe en la base solo lo que cambió, agrupando por resumen de destino (pocas consultas)
async function aplicarPlan(planes, transaction) {
  const porDestino = new Map(); // resumenId|null → [cuotaId]
  for (const { cuota, resumenId } of planes) {
    if (cuota.resumenId === resumenId) continue;
    if (!porDestino.has(resumenId)) porDestino.set(resumenId, []);
    porDestino.get(resumenId).push(cuota.id);
  }
  for (const [resumenId, ids] of porDestino) {
    await Cuota.update({ resumenId }, { where: { id: ids }, transaction });
  }
}

// Genera las cuotas de un egreso de crédito recién creado (de la `cuotaInicial` a la última) y las imputa.
// El egreso se guarda ANTES, en la misma transacción. Devuelve las cuotas creadas.
export async function crearCuotasDeEgreso(egreso, { transaction } = {}) {
  const montos = generarCuotas(egreso.monto, egreso.cuotas);
  const filas = [];
  for (let nro = egreso.cuotaInicial; nro <= egreso.cuotas; nro += 1) {
    filas.push({ egresoId: egreso.id, nroCuota: nro, monto: montos[nro - 1], resumenId: null });
  }
  const cuotas = await Cuota.bulkCreate(filas, { transaction });
  await reimputarEgresos([egreso], { transaction });
  return cuotas;
}

// Recalcula la imputación de los egresos dados (sin tocar los montos). Un egreso por vez contra los
// resúmenes de SU tarjeta, que se leen una sola vez por tarjeta.
export async function reimputarEgresos(egresos, { transaction } = {}) {
  const resumenesPorTarjeta = new Map();
  const planes = [];
  for (const egreso of egresos) {
    if (!resumenesPorTarjeta.has(egreso.tarjetaId)) {
      resumenesPorTarjeta.set(egreso.tarjetaId,
        await resumenesDeTarjeta(egreso.tarjetaId, {}, { transaction }));
    }
    const cuotas = await Cuota.findAll({ where: { egresoId: egreso.id }, transaction });
    const plan = planificarImputacion(
      { fecha: egreso.fecha, cuotaInicial: egreso.cuotaInicial, nrosCuota: cuotas.map((c) => c.nroCuota) },
      resumenesPorTarjeta.get(egreso.tarjetaId));
    cuotas.forEach((cuota) => planes.push({ cuota, resumenId: plan.get(cuota.nroCuota) }));
  }
  await aplicarPlan(planes, transaction);
}

// Recalcula TODAS las cuotas de una tarjeta. Hay que llamarla cada vez que cambian sus resúmenes
// (alta, edición o baja): un resumen nuevo no solo completa cuotas pendientes, también puede partir un
// período y mover la primera cuota de compras ya imputadas.
export async function reimputarTarjeta(tarjetaId, { transaction } = {}) {
  const egresos = await Egreso.findAll({ where: { tarjetaId, medio: 'CREDITO' }, transaction });
  await reimputarEgresos(egresos, { transaction });
}
