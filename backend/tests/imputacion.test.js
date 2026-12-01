// Sprint 6 (6.2): imputación de cuotas a resúmenes — casos sintéticos y datos reales de Java.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Cuota, Egreso, Tarjeta } from '../src/models/index.js';
import * as resumenes from '../src/services/resumenesService.js';
import { crearCuotasDeEgreso, planificarImputacion, reimputarTarjeta } from '../src/services/cuotasService.js';
import { resumenQueContiene, resumenesDeTarjeta, resumenQueContieneEn } from '../src/services/periodosService.js';
import { crearUsuario, limpiar } from './helpers.js';

let lorena;
let tarjeta;
let comercio;

before(async () => { await reset(); });
// Se vacía al terminar: quedan cuotas negativas y revertir la migración 002 (que vuelve a exigir
// monto > 0) fallaría para el siguiente archivo de tests si hubiera datos.
after(async () => { await limpiar(); await sequelize.close(); });

beforeEach(async () => {
  await limpiar();
  lorena = await crearUsuario({ username: 'lorena' });
  tarjeta = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
  const cat = await Categoria.create({ nombre: 'VARIOS' });
  comercio = await Comercio.create({ nombre: 'MERCADO LIBRE', categoriaId: cat.id });
});

// Atajos
const resumen = (cierre, venc, mes, t = tarjeta) =>
  resumenes.crear(lorena.id, { tarjetaId: t.id, fechaCierre: cierre, fechaVencimiento: venc, ...(mes ? { mes } : {}) });

async function comprar({ fecha, monto, cuotas = 1, cuotaInicial = 1, t = tarjeta }) {
  const egreso = await Egreso.create({
    usuarioId: lorena.id, medio: 'CREDITO', tarjetaId: t.id, comercioId: comercio.id,
    fecha, monto, cuotas, cuotaInicial,
  });
  await crearCuotasDeEgreso(egreso);
  return egreso;
}

// Devuelve [{ nro, monto, mes }] (mes del resumen o null), ordenado por número de cuota
async function cuotasDe(egreso) {
  const filas = await sequelize.query(
    `SELECT c.nro_cuota AS nro, c.monto, to_char(r.mes, 'YYYY-MM') AS mes
       FROM cuota c LEFT JOIN resumen r ON r.id = c.resumen_id
      WHERE c.egreso_id = :id ORDER BY c.nro_cuota`,
    { replacements: { id: egreso.id }, type: QueryTypes.SELECT });
  return filas.map((f) => ({ nro: f.nro, monto: f.monto, mes: f.mes }));
}

describe('imputación de cuotas', () => {
  test('pago único va al resumen cuyo período contiene la fecha', async () => {
    await resumen('2026-05-20', '2026-06-05');
    const e = await comprar({ fecha: '2026-05-10', monto: '500.00' });
    assert.deepEqual(await cuotasDe(e), [{ nro: 1, monto: '500.00', mes: '2026-05' }]);
  });

  test('en cuotas: cada una va al resumen del mes que le toca', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    await resumen('2026-07-20', '2026-08-05');
    const e = await comprar({ fecha: '2026-05-10', monto: '100.00', cuotas: 3 });
    assert.deepEqual(await cuotasDe(e), [
      { nro: 1, monto: '33.34', mes: '2026-05' },
      { nro: 2, monto: '33.33', mes: '2026-06' },
      { nro: 3, monto: '33.33', mes: '2026-07' },
    ]);
  });

  test('compra sin resumen: queda sin imputar y se imputa sola al cargar el resumen', async () => {
    const e = await comprar({ fecha: '2026-05-10', monto: '100.00', cuotas: 2 });
    assert.deepEqual((await cuotasDe(e)).map((c) => c.mes), [null, null]);

    await resumen('2026-05-20', '2026-06-05');
    assert.deepEqual((await cuotasDe(e)).map((c) => c.mes), ['2026-05', null]);

    await resumen('2026-06-20', '2026-07-05');
    assert.deepEqual((await cuotasDe(e)).map((c) => c.mes), ['2026-05', '2026-06']);
  });

  test('resumen faltante en el medio: no corre las demás cuotas (se cuenta por mes)', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-07-20', '2026-08-05'); // falta junio
    const e = await comprar({ fecha: '2026-05-10', monto: '300.00', cuotas: 3 });
    assert.deepEqual((await cuotasDe(e)).map((c) => c.mes), ['2026-05', null, '2026-07']);
  });

  test('devolución negativa en 2 cuotas se imputa y resta', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const e = await comprar({ fecha: '2026-05-12', monto: '-2000.00', cuotas: 2 });
    assert.deepEqual(await cuotasDe(e), [
      { nro: 1, monto: '-1000.00', mes: '2026-05' },
      { nro: 2, monto: '-1000.00', mes: '2026-06' },
    ]);
  });

  test('cuota inicial: solo se crean las restantes y la primera va al período de la fecha', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    await resumen('2026-07-20', '2026-08-05');
    // Va por la cuota 3 de 5: se cargan la 3, 4 y 5
    const e = await comprar({ fecha: '2026-05-10', monto: '500.00', cuotas: 5, cuotaInicial: 3 });
    const c = await cuotasDe(e);
    assert.deepEqual(c.map((x) => x.nro), [3, 4, 5]);
    assert.deepEqual(c.map((x) => x.mes), ['2026-05', '2026-06', '2026-07']);
  });

  test('resumen estilo Mercado Pago (cierra el 5 y el mes es el anterior)', async () => {
    await resumen('2026-11-05', '2026-11-12', '2026-10');
    await resumen('2026-12-05', '2026-12-12', '2026-11');
    const e = await comprar({ fecha: '2026-10-20', monto: '200.00', cuotas: 2 });
    assert.deepEqual((await cuotasDe(e)).map((x) => x.mes), ['2026-10', '2026-11']);
  });

  test('un resumen nuevo que parte un período reubica la primera cuota de compras ya imputadas', async () => {
    // Único resumen (cierra el 20/6, "de mayo"): su período es todo mayo y hasta el 20/6
    await resumen('2026-06-20', '2026-07-05', '2026-05');
    const e = await comprar({ fecha: '2026-05-25', monto: '100.00' });
    assert.equal((await cuotasDe(e))[0].mes, '2026-05');
    // Aparece un resumen anterior que cierra el 31/5: la compra del 25/5 le pertenece a él
    await resumen('2026-05-31', '2026-06-10', '2026-04');
    assert.equal((await cuotasDe(e))[0].mes, '2026-04');
  });

  test('editar y borrar resúmenes reimputa', async () => {
    const r1 = await resumen('2026-05-20', '2026-06-05');
    const e = await comprar({ fecha: '2026-05-10', monto: '100.00' });
    assert.equal((await cuotasDe(e))[0].mes, '2026-05');
    await resumenes.modificar(r1.id, lorena.id, { fechaCierre: '2026-05-05', fechaVencimiento: '2026-05-15' });
    assert.equal((await cuotasDe(e))[0].mes, null); // la compra quedó fuera de todo período
    await resumenes.modificar(r1.id, lorena.id, { fechaCierre: '2026-05-20', fechaVencimiento: '2026-06-05' });
    assert.equal((await cuotasDe(e))[0].mes, '2026-05');
  });

  test('es idempotente', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const e = await comprar({ fecha: '2026-05-10', monto: '100.00', cuotas: 2 });
    const antes = await cuotasDe(e);
    await reimputarTarjeta(tarjeta.id);
    await reimputarTarjeta(tarjeta.id);
    assert.deepEqual(await cuotasDe(e), antes);
  });

  test('no mezcla tarjetas ni usuarios', async () => {
    const erich = await crearUsuario({ username: 'erich' });
    const otra = await Tarjeta.create({ usuarioId: erich.id, nombre: 'VISA' });
    await resumenes.crear(erich.id, { tarjetaId: otra.id, fechaCierre: '2026-05-20', fechaVencimiento: '2026-06-05' });
    const e = await comprar({ fecha: '2026-05-10', monto: '100.00' }); // tarjeta de Lorena, sin resumen
    assert.equal((await cuotasDe(e))[0].mes, null);
  });

  test('planificarImputacion en memoria coincide con resumenQueContiene de la base', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const lista = await resumenesDeTarjeta(tarjeta.id);
    for (const fecha of ['2026-05-01', '2026-05-20', '2026-05-21', '2026-06-20', '2026-06-21', '2026-04-30']) {
      const db = await resumenQueContiene(tarjeta.id, fecha);
      assert.equal(resumenQueContieneEn(lista, fecha)?.id ?? null, db?.id ?? null, fecha);
    }
    assert.ok(planificarImputacion({ fecha: '2026-05-10', cuotaInicial: 1, nrosCuota: [1] }, lista));
  });
});

// ---- Datos reales (backup de Java): los consumos por resumen deben coincidir al centavo ----
const fixture = JSON.parse(readFileSync(new URL('./fixtures/casosJava.json', import.meta.url), 'utf8'));

describe('casos reales de Java', () => {
  for (const [nombre, caso] of Object.entries(fixture.tarjetas)) {
    test(`${nombre}: consumos por resumen == gastosJava`, async () => {
      const t = await Tarjeta.create({ usuarioId: lorena.id, nombre });
      for (const c of caso.cierres) {
        await resumenes.crear(lorena.id,
          { tarjetaId: t.id, mes: c.mes.slice(0, 7), fechaCierre: c.fechaCierre, fechaVencimiento: c.fechaVencimiento });
      }
      // Se cargan las cuotas con los montos de Java (su residuo va en la última) para aislar la imputación
      for (const e of caso.egresos) {
        const eg = await Egreso.create({
          usuarioId: lorena.id, medio: 'CREDITO', tarjetaId: t.id, comercioId: comercio.id,
          fecha: e.fecha, monto: e.monto, cuotas: e.cuotas ?? 1,
        });
        const montos = e.cuotasJava ?? [e.monto];
        await Cuota.bulkCreate(montos.map((m, i) => ({ egresoId: eg.id, nroCuota: i + 1, monto: m })));
      }
      await reimputarTarjeta(t.id);

      const filas = await sequelize.query(
        `SELECT to_char(r.mes, 'YYYY-MM-DD') AS mes, COALESCE(SUM(c.monto), 0) AS total
           FROM resumen r LEFT JOIN cuota c ON c.resumen_id = r.id
          WHERE r.tarjeta_id = :t GROUP BY r.mes`,
        { replacements: { t: t.id }, type: QueryTypes.SELECT });
      const obtenido = Object.fromEntries(filas.map((f) => [f.mes, Number(f.total).toFixed(2)]));
      for (const c of caso.cierres) {
        assert.equal(obtenido[c.mes], Number(c.gastosJava).toFixed(2), `${nombre} ${c.mes}`);
      }
    });
  }
});
