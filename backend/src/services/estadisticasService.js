// Estadísticas del año: resumen anual y reparto por categoría. Cantidad fija de consultas (no hay N+1).
// Todo se filtra por el usuario de la sesión. Los importes se suman en centavos y salen con 2 decimales.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { Tarjeta } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { buscarPropia } from './tarjetasService.js';

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
const rango = (anio) => ({ desde: `${anio}-01-01`, hasta: `${anio + 1}-01-01` }); // hasta exclusivo
const doce = (valor) => Array.from({ length: 12 }, () => valor);
const mesDe = (anio, i) => `${anio}-${String(i + 1).padStart(2, '0')}-01`;

// ---------------------------------------------------------------------------------------------
// Resumen anual. Para cada mes se toma el resumen cuyo CIERRE cae en ese mes (igual que Java).
// Crédito: consumo, pago y deuda (= consumo − pago) por tarjeta y mes. Contado: gasto por mes calendario.
// Con `tarjetaId` solo se muestra esa tarjeta y el contado no se incluye (no pertenece a ninguna tarjeta).
// ---------------------------------------------------------------------------------------------
export async function resumenAnual(usuarioId, { anio, tarjetaId }) {
  if (tarjetaId !== undefined) await buscarPropia(tarjetaId, usuarioId); // 404 si no es suya
  const p = { usuarioId, tarjetaId: tarjetaId ?? null, ...rango(anio) };

  const [tarjetas, filas, contadoFilas] = await Promise.all([
    Tarjeta.findAll({
      where: { usuarioId, ...(tarjetaId !== undefined && { id: tarjetaId }) },
      attributes: ['id', 'nombre', 'habilitado'],
      order: [[sequelize.fn('lower', sequelize.col('nombre')), 'ASC']],
    }),
    consultar(
      `SELECT v.tarjeta_id, EXTRACT(MONTH FROM v.fecha_cierre)::int AS mes, s.consumos, s.pagos
         FROM v_resumen v
         JOIN v_resumen_saldo s ON s.resumen_id = v.id
         JOIN tarjeta t ON t.id = v.tarjeta_id
        WHERE t.usuario_id = :usuarioId AND (:tarjetaId::int IS NULL OR v.tarjeta_id = :tarjetaId)
          AND v.fecha_cierre >= :desde AND v.fecha_cierre < :hasta`, p),
    tarjetaId !== undefined ? [] : consultar(
      `SELECT EXTRACT(MONTH FROM fecha)::int AS mes, SUM(monto) AS total FROM egreso
        WHERE usuario_id = :usuarioId AND medio = 'CONTADO' AND fecha >= :desde AND fecha < :hasta
        GROUP BY 1`, p),
  ]);

  // Acumuladores en centavos: porTarjeta[id][mes] = { consumo, pago }
  const acum = new Map(tarjetas.map((t) => [t.id, doce(null).map(() => ({ consumo: 0n, pago: 0n }))]));
  for (const f of filas) {
    const celda = acum.get(f.tarjeta_id)[f.mes - 1];
    celda.consumo += aCentavos(f.consumos);
    celda.pago += aCentavos(f.pagos);
  }
  const contado = doce(0n);
  for (const f of contadoFilas) contado[f.mes - 1] += aCentavos(f.total);

  const fmt = ({ consumo, pago }) => ({
    consumo: deCentavos(consumo), pago: deCentavos(pago), deuda: deCentavos(consumo - pago),
  });
  const total = (celdas) => celdas.reduce(
    (a, c) => ({ consumo: a.consumo + c.consumo, pago: a.pago + c.pago }), { consumo: 0n, pago: 0n });

  // Una tarjeta de baja solo aparece si tuvo movimiento en el año (o si se la pidió expresamente)
  const visibles = tarjetas.filter((t) => tarjetaId !== undefined
    || t.habilitado || acum.get(t.id).some((c) => c.consumo !== 0n || c.pago !== 0n));

  const meses = doce(null).map((_, i) => {
    const credito = { consumo: 0n, pago: 0n };
    for (const t of visibles) {
      credito.consumo += acum.get(t.id)[i].consumo;
      credito.pago += acum.get(t.id)[i].pago;
    }
    return { mes: mesDe(anio, i), credito: fmt(credito), contado: tarjetaId !== undefined ? null : deCentavos(contado[i]) };
  });
  const totalCredito = visibles.reduce((a, t) => {
    const x = total(acum.get(t.id));
    return { consumo: a.consumo + x.consumo, pago: a.pago + x.pago };
  }, { consumo: 0n, pago: 0n });

  return {
    anio,
    tarjetaId: tarjetaId ?? null,
    meses,
    totales: {
      credito: fmt(totalCredito),
      contado: tarjetaId !== undefined ? null : deCentavos(contado.reduce((a, c) => a + c, 0n)),
    },
    tarjetas: visibles.map((t) => ({
      id: t.id,
      nombre: t.nombre,
      habilitada: t.habilitado,
      meses: acum.get(t.id).map((c, i) => ({ mes: mesDe(anio, i), ...fmt(c) })),
      total: fmt(total(acum.get(t.id))),
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Por categoría. Estadística COMPLETA (contado + crédito):
//   · contado: en el mes calendario de su fecha
//   · crédito: por CUOTA, en el mes del resumen al que está imputada (120.000 en 12 cuotas = 10.000 por mes)
// Se agrupa por la categoría del comercio ("Sin categoría" si no tiene). Con `tarjetaId` solo cuenta el
// crédito de esa tarjeta. Las cuotas sin resumen no suman a ningún mes: se informan aparte.
// ---------------------------------------------------------------------------------------------
export async function porCategoria(usuarioId, { anio, tarjetaId }) {
  if (tarjetaId !== undefined) await buscarPropia(tarjetaId, usuarioId);
  const p = { usuarioId, tarjetaId: tarjetaId ?? null, ...rango(anio) };

  const [credito, contado, [pendientes]] = await Promise.all([
    consultar(
      `SELECT cat.id AS categoria_id, cat.nombre AS categoria, EXTRACT(MONTH FROM r.mes)::int AS mes,
              SUM(c.monto) AS total
         FROM cuota c
         JOIN resumen r ON r.id = c.resumen_id
         JOIN tarjeta t ON t.id = r.tarjeta_id
         JOIN egreso e ON e.id = c.egreso_id
         JOIN comercio co ON co.id = e.comercio_id
         LEFT JOIN categoria cat ON cat.id = co.categoria_id
        WHERE t.usuario_id = :usuarioId AND (:tarjetaId::int IS NULL OR r.tarjeta_id = :tarjetaId)
          AND r.mes >= :desde AND r.mes < :hasta
        GROUP BY 1, 2, 3`, p),
    tarjetaId !== undefined ? [] : consultar(
      `SELECT cat.id AS categoria_id, cat.nombre AS categoria, EXTRACT(MONTH FROM e.fecha)::int AS mes,
              SUM(e.monto) AS total
         FROM egreso e
         JOIN comercio co ON co.id = e.comercio_id
         LEFT JOIN categoria cat ON cat.id = co.categoria_id
        WHERE e.usuario_id = :usuarioId AND e.medio = 'CONTADO' AND e.fecha >= :desde AND e.fecha < :hasta
        GROUP BY 1, 2, 3`, p),
    consultar(
      `SELECT COUNT(*) AS cantidad, COALESCE(SUM(c.monto), 0) AS monto
         FROM cuota c JOIN egreso e ON e.id = c.egreso_id
        WHERE e.usuario_id = :usuarioId AND c.resumen_id IS NULL
          AND (:tarjetaId::int IS NULL OR e.tarjeta_id = :tarjetaId)`, p),
  ]);

  // categorias: clave = id (o 'sin') → { nombre, meses[12] de {credito, contado} en centavos }
  const categorias = new Map();
  const celda = (f) => {
    const clave = f.categoria_id ?? 'sin';
    if (!categorias.has(clave)) {
      categorias.set(clave, {
        categoriaId: f.categoria_id, nombre: f.categoria ?? 'Sin categoría',
        meses: doce(null).map(() => ({ credito: 0n, contado: 0n })),
      });
    }
    return categorias.get(clave).meses[f.mes - 1];
  };
  for (const f of credito) celda(f).credito += aCentavos(f.total);
  for (const f of contado) celda(f).contado += aCentavos(f.total);

  const lista = [...categorias.values()].map((c) => {
    const cred = c.meses.reduce((a, m) => a + m.credito, 0n);
    const cont = c.meses.reduce((a, m) => a + m.contado, 0n);
    return { ...c, cred, cont, total: cred + cont };
  }).sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : a.nombre.localeCompare(b.nombre, 'es')));
  const granTotal = lista.reduce((a, c) => a + c.total, 0n);

  return {
    anio,
    tarjetaId: tarjetaId ?? null,
    total: deCentavos(granTotal),
    categorias: lista.map((c) => ({
      categoriaId: c.categoriaId,
      nombre: c.nombre,
      total: deCentavos(c.total),
      credito: deCentavos(c.cred),
      contado: deCentavos(c.cont),
      // Porcentaje sobre el total del año (no es dinero, alcanza con un decimal de punto flotante)
      porcentaje: granTotal === 0n ? '0.00' : ((Number(c.total) * 100) / Number(granTotal)).toFixed(2),
      meses: c.meses.map((m, i) => ({ mes: mesDe(anio, i), total: deCentavos(m.credito + m.contado) })),
    })),
    cuotasSinResumen: { cantidad: Number(pendientes.cantidad), monto: deCentavos(aCentavos(pendientes.monto)) },
  };
}
