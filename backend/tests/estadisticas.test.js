// Sprint 10: detalle de tarjeta, resumen anual y estadística por categoría.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Cuota, Egreso, Pago, Tarjeta } from '../src/models/index.js';
import { reimputarTarjeta } from '../src/services/cuotasService.js';
import { resumenQueContiene } from '../src/services/periodosService.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenLorena;
let tokenErich;
let lorena;
let visa;
let comercio;
let categoria;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await limpiar(); // quedan cuotas negativas de los casos reales: ver nota en imputacion.test.js
  await sequelize.close();
});

const entrar = async (username, password) =>
  (await pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } })).cuerpo.accessToken;

beforeEach(async () => {
  await limpiar();
  await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  lorena = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
  tokenErich = await entrar('erich', 'ClaveAdmin1');
  tokenLorena = await entrar('lorena', 'ClaveLorena1');
  visa = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
  categoria = await Categoria.create({ nombre: 'HOGAR' });
  comercio = await Comercio.create({ nombre: 'MERCADO LIBRE', categoriaId: categoria.id });
});

const api = (metodo, ruta, cuerpo, token = tokenLorena) => pedir(base, metodo, ruta, { token, cuerpo });
const get = (ruta, token = tokenLorena) => pedir(base, 'GET', ruta, { token });
const resumen = (cierre, venc, mes, tarjetaId = visa.id) =>
  api('POST', '/api/resumenes', { tarjetaId, fechaCierre: cierre, fechaVencimiento: venc, ...(mes ? { mes } : {}) });
const credito = (extra) =>
  api('POST', '/api/egresos', { medio: 'CREDITO', tarjetaId: visa.id, comercioId: comercio.id, fecha: '2026-10-10', monto: 100, ...extra });
const contado = (extra) =>
  api('POST', '/api/egresos', { medio: 'CONTADO', comercioId: comercio.id, fecha: '2026-11-08', monto: 100, ...extra });

describe('10.1 detalle de tarjeta', () => {
  test('filas con tipo (pago único, n de N, pago), ordenadas, con consumos, pagos y saldo', async () => {
    const r1 = (await resumen('2026-10-20', '2026-11-05')).cuerpo.resumen;
    await resumen('2026-11-20', '2026-12-05');
    await credito({ fecha: '2026-10-12', monto: 300, cuotas: 3, nota: 'ventilador' });  // cuota 1 de 3 acá
    await credito({ fecha: '2026-10-05', monto: '50.50' });                              // pago único
    await credito({ fecha: '2026-10-15', monto: -20 });                                  // devolución
    await api('POST', '/api/pagos', { resumenId: r1.id, fecha: '2026-10-25', monto: 100, nota: 'parcial' });

    const r = await get(`/api/tarjetas/${visa.id}/detalle?mes=2026-10`);
    assert.equal(r.estado, 200);
    const d = r.cuerpo;
    assert.equal(d.tarjeta.nombre, 'VISA');
    assert.equal(d.resumen.id, r1.id);
    assert.equal(d.resumen.fechaDesde, '2026-10-01');
    assert.deepEqual(d.filas.map((f) => [f.fecha, f.tipo, f.monto]), [
      ['2026-10-05', 'PAGO_UNICO', '50.50'],
      ['2026-10-12', 'CUOTA', '100.00'],
      ['2026-10-15', 'PAGO_UNICO', '-20.00'],
      ['2026-10-25', 'PAGO', '100.00'],
    ]);
    const cuota = d.filas[1];
    assert.equal(cuota.nroCuota, 1);
    assert.equal(cuota.totalCuotas, 3);
    assert.equal(cuota.nota, 'ventilador');
    assert.equal(cuota.comercio.nombre, 'MERCADO LIBRE');
    assert.ok(cuota.egresoId && cuota.pagoId === null);
    assert.ok(d.filas[3].pagoId && d.filas[3].egresoId === null && d.filas[3].comercio === null);
    assert.deepEqual(d.totales, { consumos: '130.50', pagos: '100.00', saldo: '30.50' });
  });

  test('la cuota 2 de 3 aparece en el resumen del mes siguiente', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await resumen('2026-11-20', '2026-12-05');
    await credito({ fecha: '2026-10-12', monto: 300, cuotas: 3 });
    const d = (await get(`/api/tarjetas/${visa.id}/detalle?mes=2026-11`)).cuerpo;
    assert.equal(d.filas.length, 1);
    assert.equal(d.filas[0].nroCuota, 2);
    assert.equal(d.filas[0].fecha, '2026-10-12'); // fecha de la compra
  });

  test('cada fila trae su categoría y porCategoria suma el consumo del resumen (devoluciones restan, pagos no cuentan)', async () => {
    const r1 = (await resumen('2026-10-20', '2026-11-05')).cuerpo.resumen;
    const super_ = await Categoria.create({ nombre: 'SUPERMERCADO' });
    const coto = await Comercio.create({ nombre: 'COTO', categoriaId: super_.id });
    const sinCat = await Comercio.create({ nombre: 'KIOSCO' }); // comercio sin categoría
    await credito({ fecha: '2026-10-05', monto: '70.50', comercioId: coto.id });   // SUPERMERCADO
    await credito({ fecha: '2026-10-06', monto: 30, comercioId: coto.id });        // SUPERMERCADO
    await credito({ fecha: '2026-10-07', monto: 200 });                            // HOGAR (MERCADO LIBRE)
    await credito({ fecha: '2026-10-08', monto: -50 });                            // devolución de HOGAR
    await credito({ fecha: '2026-10-09', monto: 25, comercioId: sinCat.id });      // sin categoría
    await api('POST', '/api/pagos', { resumenId: r1.id, fecha: '2026-10-25', monto: 100 });

    const d = (await get(`/api/tarjetas/${visa.id}/detalle?mes=2026-10`)).cuerpo;
    // Cada fila de consumo lleva su categoría; el pago no tiene
    assert.deepEqual(d.filas.map((f) => f.categoria?.nombre ?? null), [
      'SUPERMERCADO', 'SUPERMERCADO', 'HOGAR', 'HOGAR', 'Sin categoría', null,
    ]);
    assert.equal(d.filas[4].categoria.id, null);
    // De mayor a menor: SUPERMERCADO 100,50 · HOGAR 150,00 → HOGAR primero
    assert.deepEqual(d.porCategoria.map((c) => [c.nombre, c.total]), [
      ['HOGAR', '150.00'], ['SUPERMERCADO', '100.50'], ['Sin categoría', '25.00'],
    ]);
    assert.equal(d.porCategoria[2].categoriaId, null);
    // Los totales por categoría suman el consumo del resumen (sin contar el pago)
    assert.equal(d.totales.consumos, '275.50');
    assert.deepEqual(d.porCategoria.map((c) => c.porcentaje), ['54.45', '36.48', '9.07']);
  });

  test('por resumenId (el que se abona) y sin resumen en el mes', async () => {
    const r1 = (await resumen('2026-10-20', '2026-11-05')).cuerpo.resumen;
    await credito({ fecha: '2026-10-12', monto: 40 });
    const d = (await get(`/api/tarjetas/${visa.id}/detalle?resumenId=${r1.id}`)).cuerpo;
    assert.equal(d.totales.consumos, '40.00');
    const vacio = (await get(`/api/tarjetas/${visa.id}/detalle?mes=2027-05`)).cuerpo;
    assert.equal(vacio.resumen, null);
    assert.deepEqual(vacio.filas, []);
    assert.deepEqual(vacio.porCategoria, []);
    assert.deepEqual(vacio.totales, { consumos: '0.00', pagos: '0.00', saldo: '0.00' });
  });

  test('validaciones y aislamiento', async () => {
    const r1 = (await resumen('2026-10-20', '2026-11-05')).cuerpo.resumen;
    const otra = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    assert.equal((await get(`/api/tarjetas/${visa.id}/detalle`)).estado, 400);                                // falta mes/resumen
    assert.equal((await get(`/api/tarjetas/${visa.id}/detalle?mes=2026-10&resumenId=${r1.id}`)).estado, 400); // los dos
    assert.equal((await get(`/api/tarjetas/${visa.id}/detalle?mes=2026-13`)).estado, 400);
    assert.equal((await get(`/api/tarjetas/${otra.id}/detalle?resumenId=${r1.id}`)).estado, 404);            // resumen de otra tarjeta
    assert.equal((await get(`/api/tarjetas/${visa.id}/detalle?mes=2026-10`, tokenErich)).estado, 404);       // tarjeta ajena
    assert.equal((await get(`/api/tarjetas/${visa.id}/detalle?resumenId=${r1.id}`, tokenErich)).estado, 404);
    assert.equal((await get(`/api/tarjetas/99999/detalle?mes=2026-10`)).estado, 404);
  });
});

describe('10.2 resumen anual', () => {
  test('crédito por mes de cierre (consumo, pago, deuda) y contado por mes calendario', async () => {
    const r1 = (await resumen('2026-10-20', '2026-11-05')).cuerpo.resumen;
    await resumen('2026-11-20', '2026-12-05');
    await credito({ fecha: '2026-10-12', monto: 1000 });
    await credito({ fecha: '2026-11-12', monto: 400 });
    await api('POST', '/api/pagos', { resumenId: r1.id, fecha: '2026-11-01', monto: '250.50' });
    const pagado = (await contado({ fecha: '2026-03-10', monto: 70 })).cuerpo.egreso;
    await api('POST', `/api/egresos/${pagado.id}/pagar`, { fechaPago: '2026-04-02' }); // pagado después: igual cuenta en marzo
    await contado({ fecha: '2026-03-20', monto: '30.25' });
    await contado({ fecha: '2025-12-31', monto: 999 }); // otro año

    const d = (await get('/api/estadisticas/resumen-anual?anio=2026')).cuerpo;
    assert.equal(d.meses.length, 12);
    assert.deepEqual(d.meses[9].credito, { consumo: '1000.00', pago: '250.50', deuda: '749.50' }); // octubre
    assert.deepEqual(d.meses[10].credito, { consumo: '400.00', pago: '0.00', deuda: '400.00' });   // noviembre
    assert.deepEqual(d.meses[0].credito, { consumo: '0.00', pago: '0.00', deuda: '0.00' });
    assert.deepEqual(d.meses[2].contado, { consumo: '100.25', pago: '70.00', deuda: '30.25' }); // marzo
    assert.deepEqual(d.meses[3].contado, { consumo: '0.00', pago: '0.00', deuda: '0.00' });
    assert.deepEqual(d.totales.contado, { consumo: '100.25', pago: '70.00', deuda: '30.25' });
    assert.deepEqual(d.totales.credito, { consumo: '1400.00', pago: '250.50', deuda: '1149.50' });
    assert.equal(d.tarjetas.length, 1);
    assert.equal(d.tarjetas[0].meses[9].consumo, '1000.00');
    assert.deepEqual(d.tarjetas[0].total, { consumo: '1400.00', pago: '250.50', deuda: '1149.50' });
  });

  test('con tarjetaId solo esa tarjeta y sin contado; ajena es 404', async () => {
    const otra = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    await resumen('2026-10-20', '2026-11-05');
    await resumen('2026-10-20', '2026-11-05', undefined, otra.id);
    await credito({ monto: 100 });
    await credito({ tarjetaId: otra.id, monto: 7 });
    await contado({ monto: 50 });
    const d = (await get(`/api/estadisticas/resumen-anual?anio=2026&tarjetaId=${visa.id}`)).cuerpo;
    assert.deepEqual(d.tarjetas.map((t) => t.nombre), ['VISA']);
    assert.equal(d.totales.credito.consumo, '100.00');
    assert.equal(d.totales.contado, null);
    assert.equal(d.meses[0].contado, null);
    assert.equal((await get(`/api/estadisticas/resumen-anual?anio=2026&tarjetaId=${visa.id}`, tokenErich)).estado, 404);
    const todas = (await get('/api/estadisticas/resumen-anual?anio=2026')).cuerpo;
    assert.equal(todas.totales.credito.consumo, '107.00');
    assert.deepEqual(todas.totales.contado, { consumo: '50.00', pago: '0.00', deuda: '50.00' });
  });

  test('con medio=CONTADO solo Débito/Efectivo: sin crédito ni tarjetas, y no se combina con tarjetaId', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ monto: 100 });
    const g = (await contado({ monto: 80 })).cuerpo.egreso;
    await api('POST', `/api/egresos/${g.id}/pagar`, {});
    const d = (await get('/api/estadisticas/resumen-anual?anio=2026&medio=CONTADO')).cuerpo;
    assert.equal(d.medio, 'CONTADO');
    assert.equal(d.totales.credito, null);
    assert.equal(d.meses[9].credito, null);
    assert.deepEqual(d.tarjetas, []);
    assert.deepEqual(d.totales.contado, { consumo: '80.00', pago: '80.00', deuda: '0.00' });
    assert.equal((await get(`/api/estadisticas/resumen-anual?anio=2026&medio=CONTADO&tarjetaId=${visa.id}`)).estado, 400);
    assert.equal((await get('/api/estadisticas/resumen-anual?anio=2026&medio=OTRO')).estado, 400);
    assert.equal((await get('/api/estadisticas/resumen-anual?anio=2026')).cuerpo.medio, null);
  });

  test('año inválido o faltante es 400; sin sesión 401; otro usuario ve todo en cero', async () => {
    assert.equal((await get('/api/estadisticas/resumen-anual')).estado, 400);
    assert.equal((await get('/api/estadisticas/resumen-anual?anio=1800')).estado, 400);
    assert.equal((await pedir(base, 'GET', '/api/estadisticas/resumen-anual?anio=2026')).estado, 401);
    await resumen('2026-10-20', '2026-11-05');
    await credito({ monto: 100 });
    const d = (await get('/api/estadisticas/resumen-anual?anio=2026', tokenErich)).cuerpo;
    assert.deepEqual(d.tarjetas, []);
    assert.equal(d.totales.credito.consumo, '0.00');
  });
});

describe('10.3 estadística por categoría', () => {
  test('una compra de $120.000 en 12 cuotas aporta $10.000 por mes', async () => {
    // 12 resúmenes de 2026 (cierre el 20, vencimiento el 5 del mes siguiente)
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      const venc = m === 12 ? '2027-01-05' : `2026-${String(m + 1).padStart(2, '0')}-05`;
      await resumen(`2026-${mm}-20`, venc);
    }
    await credito({ fecha: '2026-01-10', monto: 120000, cuotas: 12 });
    const d = (await get('/api/estadisticas/por-categoria?anio=2026')).cuerpo;
    assert.equal(d.total, '120000.00');
    assert.equal(d.categorias.length, 1);
    const hogar = d.categorias[0];
    assert.equal(hogar.nombre, 'HOGAR');
    assert.equal(hogar.porcentaje, '100.00');
    assert.deepEqual(hogar.meses.map((m) => m.total), Array(12).fill('10000.00'));
    assert.equal(d.cuotasSinResumen.cantidad, 0);
  });

  test('agrupa contado y crédito por categoría, con porcentaje y "Sin categoría"', async () => {
    const sinCat = await Comercio.create({ nombre: 'KIOSCO', categoriaId: null });
    const comida = await Categoria.create({ nombre: 'COMIDA' });
    const coto = await Comercio.create({ nombre: 'COTO', categoriaId: comida.id });
    await resumen('2026-10-20', '2026-11-05');
    await credito({ monto: 600 });                                  // HOGAR, crédito
    await credito({ comercioId: coto.id, monto: 200 });             // COMIDA, crédito
    await contado({ comercioId: coto.id, monto: 100 });             // COMIDA, contado (noviembre)
    await contado({ comercioId: sinCat.id, monto: 100, fecha: '2026-12-02' });

    const d = (await get('/api/estadisticas/por-categoria?anio=2026')).cuerpo;
    assert.equal(d.total, '1000.00');
    assert.deepEqual(d.categorias.map((c) => [c.nombre, c.total, c.porcentaje]), [
      ['HOGAR', '600.00', '60.00'],
      ['COMIDA', '300.00', '30.00'],
      ['Sin categoría', '100.00', '10.00'],
    ]);
    const comidaFila = d.categorias[1];
    assert.equal(comidaFila.credito, '200.00');
    assert.equal(comidaFila.contado, '100.00');
    assert.equal(comidaFila.meses[9].total, '200.00');   // octubre (resumen)
    assert.equal(comidaFila.meses[10].total, '100.00');  // noviembre (contado)
    assert.equal(d.categorias[2].categoriaId, null);
  });

  test('con tarjetaId solo cuenta el crédito de esa tarjeta (sin contado)', async () => {
    const otra = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    await resumen('2026-10-20', '2026-11-05');
    await resumen('2026-10-20', '2026-11-05', undefined, otra.id);
    await credito({ monto: 100 });
    await credito({ tarjetaId: otra.id, monto: 40 });
    await contado({ monto: 500 });
    const d = (await get(`/api/estadisticas/por-categoria?anio=2026&tarjetaId=${otra.id}`)).cuerpo;
    assert.equal(d.total, '40.00');
    assert.equal((await get(`/api/estadisticas/por-categoria?anio=2026&tarjetaId=${otra.id}`, tokenErich)).estado, 404);
  });

  test('con medio=CONTADO solo cuenta el Débito/Efectivo, sin cuotas sin resumen', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ monto: 100 });
    await contado({ monto: 500 });
    const d = (await get('/api/estadisticas/por-categoria?anio=2026&medio=CONTADO')).cuerpo;
    assert.equal(d.medio, 'CONTADO');
    assert.equal(d.total, '500.00');
    assert.equal(d.categorias[0].credito, '0.00');
    assert.deepEqual(d.cuotasSinResumen, { cantidad: 0, monto: '0.00' });
  });

  test('las devoluciones restan; el año se toma del mes del resumen; las cuotas sin resumen se informan', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ monto: 1000 });
    await credito({ monto: -200 });
    await credito({ fecha: '2026-10-11', monto: 90, cuotas: 3 }); // cuota 1 en 2026-10; 2 y 3 sin resumen
    const d = (await get('/api/estadisticas/por-categoria?anio=2026')).cuerpo;
    assert.equal(d.total, '830.00'); // 1000 − 200 + 30
    assert.deepEqual(d.cuotasSinResumen, { cantidad: 2, monto: '60.00' });
    const otroAnio = (await get('/api/estadisticas/por-categoria?anio=2027')).cuerpo;
    assert.equal(otroAnio.total, '0.00');
    assert.deepEqual(otroAnio.categorias, []);
  });

  test('aislamiento y validación', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ monto: 100 });
    await contado({ monto: 50 });
    const d = (await get('/api/estadisticas/por-categoria?anio=2026', tokenErich)).cuerpo;
    assert.equal(d.total, '0.00');
    assert.deepEqual(d.cuotasSinResumen, { cantidad: 0, monto: '0.00' });
    assert.equal((await get('/api/estadisticas/por-categoria')).estado, 400);
  });
});

// ---- Datos reales (backup de Java): el resumen anual de crédito coincide con Java mes a mes ----
const fixture = JSON.parse(readFileSync(new URL('./fixtures/casosJava.json', import.meta.url), 'utf8'));

describe('casos reales de Java (resumen anual)', () => {
  test('consumo y pago por mes de cierre == gastosJava y pagosJava en las 3 tarjetas', async () => {
    const ids = {};
    for (const [nombre, caso] of Object.entries(fixture.tarjetas)) {
      const t = await Tarjeta.create({ usuarioId: lorena.id, nombre });
      ids[nombre] = t.id;
      for (const c of caso.cierres) await resumen(c.fechaCierre, c.fechaVencimiento, c.mes.slice(0, 7), t.id);
      for (const e of caso.egresos) {
        const eg = await Egreso.create({
          usuarioId: lorena.id, medio: 'CREDITO', tarjetaId: t.id, comercioId: comercio.id,
          fecha: e.fecha, monto: e.monto, cuotas: e.cuotas ?? 1,
        });
        const montos = e.cuotasJava ?? [e.monto];
        await Cuota.bulkCreate(montos.map((m, i) => ({ egresoId: eg.id, nroCuota: i + 1, monto: m })));
      }
      await reimputarTarjeta(t.id);
      for (const p of caso.pagos) {
        const r = await resumenQueContiene(t.id, p.fecha);
        await Pago.create({ tarjetaId: t.id, resumenId: r.id, fecha: p.fecha, monto: p.monto });
      }
    }
    const anual = (await get('/api/estadisticas/resumen-anual?anio=2026')).cuerpo;
    let comparados = 0;
    for (const [nombre, caso] of Object.entries(fixture.tarjetas)) {
      const t = anual.tarjetas.find((x) => x.id === ids[nombre]);
      for (let m = 1; m <= 12; m += 1) {
        const mm = String(m).padStart(2, '0');
        const delMes = caso.cierres.filter((c) => c.fechaCierre.startsWith(`2026-${mm}`));
        const consumo = delMes.reduce((a, c) => a + Math.round(c.gastosJava * 100), 0);
        const pago = delMes.reduce((a, c) => a + Math.round(c.pagosJava * 100), 0);
        assert.equal(t.meses[m - 1].consumo, (consumo / 100).toFixed(2), `${nombre} ${mm} consumo`);
        assert.equal(t.meses[m - 1].pago, (pago / 100).toFixed(2), `${nombre} ${mm} pago`);
        comparados += delMes.length;
      }
    }
    assert.ok(comparados > 10);

    // Detalle del caso 4 (MC Erich): la compra del día del cierre entra en ese período
    const erich = fixture.tarjetas.MC_ERICH;
    const cierre = erich.cierres.find((c) => c.fechaCierre.startsWith('2026-06'));
    const det = (await get(`/api/tarjetas/${ids.MC_ERICH}/detalle?mes=2026-06`)).cuerpo;
    assert.equal(det.resumen.fechaCierre, cierre.fechaCierre);
    assert.equal(det.totales.consumos, Number(cierre.gastosJava).toFixed(2));
    assert.equal(det.totales.pagos, Number(cierre.pagosJava).toFixed(2));
  });
});
