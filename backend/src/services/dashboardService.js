// Dashboard mensual. Cantidad FIJA de consultas (6), sin importar cuántas tarjetas tenga el usuario:
// los resúmenes de todas las tarjetas salen de una sola consulta sobre las vistas v_resumen y
// v_resumen_saldo, y el resto son agregados. Nunca se consulta por tarjeta ni por movimiento.
//
// Por cada tarjeta, para el mes M:
//   · aAbonar:       el resumen cuyo VENCIMIENTO cae en M (lo que hay que pagar este mes)
//   · consumoDelMes: el resumen cuyo CIERRE cae en M (lo que se está consumiendo este mes)
// Encabezado: Ingresos del mes; Egresos = crédito que se abona en M + gastos de contado con fecha en M;
// Balance = Ingresos − Egresos.
// Caja de ahorro: saldo total de las cajas habilitadas del usuario (a hoy, no del mes). Es una sección
// aparte: NO entra en ingresos, egresos ni balance.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { Tarjeta } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';

// numeric de Postgres → texto con 2 decimales ('0' pasa a '0.00')
const dinero = (valor) => deCentavos(aCentavos(valor));

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

export async function dashboardDelMes(usuarioId, { mes }) {
  const desde = `${mesDeFecha(mes)}-01`;
  const hasta = `${sumarMeses(mesDeFecha(mes), 1)}-01`; // exclusivo
  const p = { usuarioId, desde, hasta };

  const [tarjetas, resumenes, [contado], [ingresos], [sinResumen], [ahorro]] = await Promise.all([
    Tarjeta.findAll({
      where: { usuarioId }, attributes: ['id', 'nombre', 'marca', 'habilitado'],
      order: [[sequelize.fn('lower', sequelize.col('nombre')), 'ASC']],
    }),
    // Resúmenes del usuario que vencen o cierran en M, con sus consumos y pagos
    consultar(
      `SELECT v.id, v.tarjeta_id, v.mes, v.fecha_cierre, v.fecha_vencimiento,
              s.consumos, s.pagos, s.saldo
         FROM v_resumen v
         JOIN v_resumen_saldo s ON s.resumen_id = v.id
         JOIN tarjeta t ON t.id = v.tarjeta_id
        WHERE t.usuario_id = :usuarioId
          AND ((v.fecha_vencimiento >= :desde AND v.fecha_vencimiento < :hasta)
            OR (v.fecha_cierre      >= :desde AND v.fecha_cierre      < :hasta))
        ORDER BY v.fecha_cierre`, p),
    consultar(
      `SELECT COALESCE(SUM(monto), 0) AS total,
              COALESCE(SUM(monto) FILTER (WHERE fecha_pago IS NOT NULL), 0) AS pagado,
              COUNT(*) AS cantidad,
              COUNT(*) FILTER (WHERE fecha_pago IS NULL) AS pendientes
         FROM egreso
        WHERE usuario_id = :usuarioId AND medio = 'CONTADO' AND fecha >= :desde AND fecha < :hasta`, p),
    consultar(
      `SELECT COALESCE(SUM(monto), 0) AS total FROM ingreso
        WHERE usuario_id = :usuarioId AND fecha >= :desde AND fecha < :hasta`, p),
    // Alerta: compras con alguna cuota sin resumen (de cualquier mes)
    consultar(
      `SELECT COUNT(DISTINCT e.id) AS cantidad FROM egreso e JOIN cuota c ON c.egreso_id = e.id
        WHERE e.usuario_id = :usuarioId AND c.resumen_id IS NULL`, p),
    // Caja de ahorro: una sola consulta agregada sobre la vista de saldos (no una por caja)
    consultar(
      `SELECT COALESCE(SUM(s.saldo), 0) AS total, COUNT(*) AS cantidad
         FROM v_caja_saldo s JOIN caja_ahorro c ON c.id = s.caja_id
        WHERE c.usuario_id = :usuarioId AND c.habilitado`, p),
  ]);

  const enMes = (fecha) => fecha >= desde && fecha < hasta;
  const porTarjeta = new Map(tarjetas.map((t) => [t.id, { aAbonar: null, consumoDelMes: null }]));
  // Ordenados por cierre: si hubiera dos en el mismo mes, queda el más reciente
  for (const r of resumenes) {
    const datos = {
      resumenId: r.id, mes: r.mes, fechaCierre: r.fecha_cierre, fechaVencimiento: r.fecha_vencimiento,
    };
    const t = porTarjeta.get(r.tarjeta_id);
    if (enMes(r.fecha_vencimiento)) {
      t.aAbonar = { ...datos, consumos: dinero(r.consumos), pagos: dinero(r.pagos), resta: dinero(r.saldo) };
    }
    if (enMes(r.fecha_cierre)) {
      t.consumoDelMes = { ...datos, consumos: dinero(r.consumos) };
    }
  }

  // Una tarjeta dada de baja solo aparece si todavía hay algo para pagar este mes
  const tarjetasVista = tarjetas
    .filter((t) => t.habilitado || porTarjeta.get(t.id).aAbonar)
    .map((t) => ({
      id: t.id, nombre: t.nombre, marca: t.marca, habilitada: t.habilitado, ...porTarjeta.get(t.id),
    }));

  // Totales exactos en centavos. Egresos = crédito a abonar en M + contado de M.
  const credito = tarjetasVista.reduce((acum, t) => acum + (t.aAbonar ? aCentavos(t.aAbonar.consumos) : 0n), 0n);
  const contadoTotal = aCentavos(contado.total);
  const egresos = credito + contadoTotal;
  const ingresosTotal = aCentavos(ingresos.total);

  return {
    mes: desde,
    encabezado: {
      ingresos: deCentavos(ingresosTotal),
      egresos: deCentavos(egresos),
      balance: deCentavos(ingresosTotal - egresos),
      detalleEgresos: { credito: deCentavos(credito), contado: deCentavos(contadoTotal) },
    },
    tarjetas: tarjetasVista,
    contado: {
      total: deCentavos(contadoTotal),
      pagado: deCentavos(aCentavos(contado.pagado)),
      pendiente: deCentavos(contadoTotal - aCentavos(contado.pagado)),
      cantidad: Number(contado.cantidad),
      pendientes: Number(contado.pendientes),
    },
    comprasSinResumen: Number(sinResumen.cantidad),
    cajaAhorro: { total: dinero(ahorro.total), cantidad: Number(ahorro.cantidad) },
  };
}
