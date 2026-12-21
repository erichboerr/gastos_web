// Sprint 9 (9.2): dashboard mensual — casos sintéticos, datos reales de Java y cantidad fija de consultas.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { CajaAhorro, Categoria, Comercio, Cuota, Egreso, MovimientoCaja, Pago, Tarjeta, Usuario } from '../src/models/index.js';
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
  const cat = await Categoria.create({ nombre: 'VARIOS' });
  comercio = await Comercio.create({ nombre: 'MERCADO LIBRE', categoriaId: cat.id });
});

const api = (metodo, ruta, cuerpo, token = tokenLorena) => pedir(base, metodo, ruta, { token, cuerpo });
const dashboard = async (mes, token = tokenLorena) => (await pedir(base, 'GET', `/api/dashboard?mes=${mes}`, { token })).cuerpo;
const resumen = (cierre, venc, mes, tarjetaId = visa.id) =>
  api('POST', '/api/resumenes', { tarjetaId, fechaCierre: cierre, fechaVencimiento: venc, ...(mes ? { mes } : {}) });
const credito = (extra) =>
  api('POST', '/api/egresos', { medio: 'CREDITO', tarjetaId: visa.id, comercioId: comercio.id, fecha: '2026-10-10', monto: 100, ...extra });

describe('dashboard sintético', () => {
  test('usuario sin datos: todo en cero y sin tarjetas', async () => {
    const d = await dashboard('2026-11');
    assert.equal(d.mes, '2026-11-01');
    assert.deepEqual(d.encabezado, {
      ingresos: '0.00', egresos: '0.00', balance: '0.00', detalleEgresos: { credito: '0.00', contado: '0.00' },
    });
    assert.deepEqual(d.contado, { total: '0.00', pagado: '0.00', pendiente: '0.00', cantidad: 0, pendientes: 0 });
    assert.equal(d.comprasSinResumen, 0);
    assert.deepEqual(d.cajaAhorro, { total: '0.00', cantidad: 0 });
    assert.deepEqual(d.tarjetas.map((t) => t.nombre), ['VISA']); // la tarjeta aparece, sin resúmenes
    assert.equal(d.tarjetas[0].aAbonar, null);
    assert.equal(d.tarjetas[0].consumoDelMes, null);
  });

  test('a abonar (vence en M) y consumo del mes (cierra en M) por tarjeta', async () => {
    // Resumen de octubre: cierra 20/10, vence 5/11. Resumen de noviembre: cierra 20/11, vence 5/12.
    await resumen('2026-10-20', '2026-11-05');
    await resumen('2026-11-20', '2026-12-05');
    await credito({ fecha: '2026-10-10', monto: 1000 });  // cae en el de octubre
    await credito({ fecha: '2026-11-10', monto: 400 });   // cae en el de noviembre
    const r1 = (await api('GET', '/api/resumenes?tarjetaId=' + visa.id)).cuerpo.resumenes
      .find((r) => r.fechaCierre === '2026-10-20');
    await api('POST', '/api/pagos', { resumenId: r1.id, fecha: '2026-11-04', monto: 250.5 });

    const d = await dashboard('2026-11');
    const t = d.tarjetas[0];
    assert.equal(t.aAbonar.consumos, '1000.00');
    assert.equal(t.aAbonar.pagos, '250.50');
    assert.equal(t.aAbonar.resta, '749.50');
    assert.equal(t.aAbonar.fechaCierre, '2026-10-20');
    assert.equal(t.aAbonar.fechaVencimiento, '2026-11-05');
    assert.equal(t.consumoDelMes.consumos, '400.00');
    assert.equal(t.consumoDelMes.fechaCierre, '2026-11-20');
    assert.equal(d.encabezado.detalleEgresos.credito, '1000.00');
  });

  test('sin resumen que venza en M: aAbonar es null aunque exista el que cierra en M', async () => {
    await resumen('2026-11-20', '2026-12-05');
    const t = (await dashboard('2026-11')).tarjetas[0];
    assert.equal(t.aAbonar, null);
    assert.equal(t.consumoDelMes.fechaCierre, '2026-11-20');
  });

  test('encabezado: ingresos, egresos (crédito a abonar + contado del mes) y balance', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ fecha: '2026-10-10', monto: '1000.10' });
    await api('POST', '/api/ingresos', { fecha: '2026-11-01', tipo: 'sueldo', monto: 5000 });
    await api('POST', '/api/ingresos', { fecha: '2026-11-15', tipo: 'extra', monto: '100.05' });
    await api('POST', '/api/ingresos', { fecha: '2026-12-01', tipo: 'sueldo', monto: 9999 }); // otro mes
    const a = (await api('POST', '/api/egresos', { medio: 'CONTADO', comercioId: comercio.id, fecha: '2026-11-08', monto: '200.20' })).cuerpo.egreso;
    await api('POST', '/api/egresos', { medio: 'CONTADO', comercioId: comercio.id, fecha: '2026-11-09', monto: 50 });
    await api('POST', '/api/egresos', { medio: 'CONTADO', comercioId: comercio.id, fecha: '2026-12-09', monto: 77 }); // otro mes
    await api('POST', `/api/egresos/${a.id}/pagar`, {});

    const d = await dashboard('2026-11');
    assert.deepEqual(d.encabezado, {
      ingresos: '5100.05', egresos: '1250.30', balance: '3849.75',
      detalleEgresos: { credito: '1000.10', contado: '250.20' },
    });
    assert.deepEqual(d.contado, { total: '250.20', pagado: '200.20', pendiente: '50.00', cantidad: 2, pendientes: 1 });
  });

  test('una devolución (cuotas negativas) resta del resumen', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ fecha: '2026-10-10', monto: 1000 });
    await credito({ fecha: '2026-10-12', monto: -200 });
    assert.equal((await dashboard('2026-11')).tarjetas[0].aAbonar.consumos, '800.00');
  });

  test('alerta de compras sin resumen', async () => {
    await credito({ fecha: '2026-10-10', monto: 100, cuotas: 2 });
    assert.equal((await dashboard('2026-11')).comprasSinResumen, 1);
    await resumen('2026-10-20', '2026-11-05');
    assert.equal((await dashboard('2026-11')).comprasSinResumen, 1); // falta el resumen de la cuota 2
    await resumen('2026-11-20', '2026-12-05');
    assert.equal((await dashboard('2026-11')).comprasSinResumen, 0);
  });

  test('tarjeta de baja: aparece solo si todavía tiene algo para abonar en M', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ fecha: '2026-10-10', monto: 100 });
    await visa.update({ habilitado: false });
    assert.equal((await dashboard('2026-11')).tarjetas.length, 1);
    assert.equal((await dashboard('2027-03')).tarjetas.length, 0);
  });

  test('resumen estilo Mercado Pago (cierra el 5 y vence el 10 del mismo mes)', async () => {
    await resumen('2026-12-05', '2026-12-10', '2026-11');
    await credito({ fecha: '2026-11-20', monto: 300 });
    const t = (await dashboard('2026-12')).tarjetas[0];
    // El mismo resumen es lo que se abona y lo que se cierra en diciembre
    assert.equal(t.aAbonar.consumos, '300.00');
    assert.equal(t.consumoDelMes.consumos, '300.00');
    assert.equal(t.aAbonar.resumenId, t.consumoDelMes.resumenId);
  });

  test('aislamiento: cada usuario ve solo lo suyo, el ADMIN incluido', async () => {
    await resumen('2026-10-20', '2026-11-05');
    await credito({ fecha: '2026-10-10', monto: 100 });
    await api('POST', '/api/ingresos', { fecha: '2026-11-01', tipo: 'sueldo', monto: 5000 });
    const d = await dashboard('2026-11', tokenErich);
    assert.deepEqual(d.tarjetas, []);
    assert.equal(d.encabezado.ingresos, '0.00');
    assert.equal(d.encabezado.egresos, '0.00');
    assert.equal(d.comprasSinResumen, 0);
  });

  test('mes faltante o inválido es 400; sin sesión es 401', async () => {
    assert.equal((await pedir(base, 'GET', '/api/dashboard', { token: tokenLorena })).estado, 400);
    assert.equal((await pedir(base, 'GET', '/api/dashboard?mes=2026-13', { token: tokenLorena })).estado, 400);
    assert.equal((await pedir(base, 'GET', '/api/dashboard?mes=2026-11')).estado, 401);
  });

  test('caja de ahorro: suma el saldo de las cajas habilitadas, sin tocar el balance ni ver las ajenas', async () => {
    const erich = await Usuario.findOne({ where: { username: 'erich' } });
    const mov = (caja, sentido, monto, usuarioId = lorena.id) =>
      MovimientoCaja.create({ usuarioId, cajaId: caja.id, sentido, fecha: '2026-10-01', concepto: 'X', monto });
    const a = await CajaAhorro.create({ usuarioId: lorena.id, nombre: 'BANCO' });
    const b = await CajaAhorro.create({ usuarioId: lorena.id, nombre: 'VIAJE' });
    const baja = await CajaAhorro.create({ usuarioId: lorena.id, nombre: 'VIEJA', habilitado: false });
    const ajena = await CajaAhorro.create({ usuarioId: erich.id, nombre: 'DE ERICH' });
    await mov(a, 'ENTRADA', '1000.50');
    await mov(a, 'SALIDA', '200.25');
    await mov(b, 'ENTRADA', '50');
    await mov(baja, 'ENTRADA', '999'); // una caja de baja no suma
    await mov(ajena, 'ENTRADA', '777', erich.id);
    await api('POST', '/api/ingresos', { fecha: '2026-11-01', tipo: 'sueldo', monto: 100 });

    // El saldo es el de hoy: no cambia con el mes que se mira
    for (const mes of ['2026-11', '2027-03']) {
      const d = await dashboard(mes);
      assert.deepEqual(d.cajaAhorro, { total: '850.25', cantidad: 2 });
    }
    const d = await dashboard('2026-11');
    assert.equal(d.encabezado.ingresos, '100.00'); // los movimientos de la caja no son ingresos ni egresos
    assert.equal(d.encabezado.egresos, '0.00');
  });

  test('cantidad fija de consultas: no crece con la cantidad de tarjetas', async () => {
    const contar = async () => {
      let n = 0;
      const anterior = sequelize.options.logging;
      sequelize.options.logging = (sql) => { if (/SELECT/i.test(sql)) n += 1; };
      try { await dashboard('2026-11'); } finally { sequelize.options.logging = anterior; }
      return n;
    };
    const con1 = await contar();
    for (let i = 0; i < 5; i += 1) {
      const t = await Tarjeta.create({ usuarioId: lorena.id, nombre: `TARJETA ${i}` });
      await resumen('2026-10-20', '2026-11-05', undefined, t.id);
      await resumen('2026-11-20', '2026-12-05', undefined, t.id);
    }
    const con6 = await contar();
    assert.ok(con1 >= 6, `se esperaban las consultas del dashboard (${con1})`);
    assert.equal(con6, con1);
  });
});

// ---- Datos reales (backup de Java): "a abonar" de cada mes == gastos de Java del cierre que vence en ese mes ----
const fixture = JSON.parse(readFileSync(new URL('./fixtures/casosJava.json', import.meta.url), 'utf8'));

describe('casos reales de Java', () => {
  async function cargarTarjeta(nombre, caso) {
    const t = await Tarjeta.create({ usuarioId: lorena.id, nombre });
    for (const c of caso.cierres) {
      await resumen(c.fechaCierre, c.fechaVencimiento, c.mes.slice(0, 7), t.id);
    }
    // Cuotas con los montos de Java (el residuo va en la última) para aislar el cálculo del dashboard
    for (const e of caso.egresos) {
      const eg = await Egreso.create({
        usuarioId: lorena.id, medio: 'CREDITO', tarjetaId: t.id, comercioId: comercio.id,
        fecha: e.fecha, monto: e.monto, cuotas: e.cuotas ?? 1,
      });
      const montos = e.cuotasJava ?? [e.monto];
      await Cuota.bulkCreate(montos.map((m, i) => ({ egresoId: eg.id, nroCuota: i + 1, monto: m })));
    }
    await reimputarTarjeta(t.id);
    // Los pagos de Java llevan la fecha del cierre del período: se imputan al resumen que la contiene
    for (const p of caso.pagos) {
      const r = await resumenQueContiene(t.id, p.fecha);
      await Pago.create({ tarjetaId: t.id, resumenId: r.id, fecha: p.fecha, monto: p.monto });
    }
    return t;
  }

  test('caso 5 (MC Erich): vence 04/11 y 03/12/2026', async () => {
    await cargarTarjeta('MC_ERICH', fixture.tarjetas.MC_ERICH);
    const nov = (await dashboard('2026-11')).tarjetas[0].aAbonar;
    assert.equal(nov.fechaVencimiento, '2026-11-04');
    assert.equal(nov.consumos, '1489289.71');
    assert.equal(nov.pagos, '1489289.71');
    assert.equal(nov.resta, '0.00');
    const dic = (await dashboard('2026-12')).tarjetas[0].aAbonar;
    assert.equal(dic.fechaVencimiento, '2026-12-03');
    assert.equal(dic.consumos, '1379649.22');
    assert.equal(dic.pagos, '0.00');
    assert.equal(dic.resta, '1379649.22');
  });

  test('todos los meses de las 3 tarjetas coinciden con Java (gastos y pagos)', async () => {
    const ids = {};
    for (const [nombre, caso] of Object.entries(fixture.tarjetas)) ids[nombre] = (await cargarTarjeta(nombre, caso)).id;
    for (let m = 1; m <= 12; m += 1) {
      const mes = `2026-${String(m).padStart(2, '0')}`;
      const d = await dashboard(mes);
      for (const [nombre, caso] of Object.entries(fixture.tarjetas)) {
        const t = d.tarjetas.find((x) => x.id === ids[nombre]);
        const esperado = caso.cierres.filter((c) => c.fechaVencimiento.startsWith(mes)).at(-1);
        if (!esperado) {
          assert.equal(t.aAbonar, null, `${nombre} ${mes}`);
        } else {
          assert.equal(t.aAbonar.consumos, Number(esperado.gastosJava).toFixed(2), `${nombre} ${mes} gastos`);
          assert.equal(t.aAbonar.pagos, Number(esperado.pagosJava).toFixed(2), `${nombre} ${mes} pagos`);
        }
      }
    }
  });
});
