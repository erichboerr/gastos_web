// Sprint 8 (8.1 y 8.2): gastos de contado — alta, edición, borrado, listado por mes y pagar/deshacer.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Egreso, Tarjeta } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenLorena;
let tokenErich;
let lorena;
let absa;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await limpiar();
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
  const cat = await Categoria.create({ nombre: 'SERVICIOS' });
  absa = await Comercio.create({ nombre: 'ABSA', categoriaId: cat.id });
});

const alta = (extra = {}, token = tokenLorena) =>
  pedir(base, 'POST', '/api/egresos', {
    token, cuerpo: { medio: 'CONTADO', comercioId: absa.id, fecha: '2026-11-10', monto: 15000, ...extra },
  });

describe('alta de contado', () => {
  test('crea un gasto pendiente, sin tarjeta ni cuotas', async () => {
    const r = await alta({ nota: 'agua' });
    assert.equal(r.estado, 201);
    const e = r.cuerpo.egreso;
    assert.equal(e.medio, 'CONTADO');
    assert.equal(e.monto, '15000.00');
    assert.equal(e.fecha, '2026-11-10');
    assert.equal(e.fechaPago, null);
    assert.equal(e.pagado, false);
    assert.equal(e.comercio.nombre, 'ABSA');
    assert.equal(e.nota, 'agua');
    assert.equal(e.cuotasDetalle, undefined);
  });

  test('no acepta tarjeta, cuotas ni cuota inicial', async () => {
    const t = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
    for (const extra of [{ tarjetaId: t.id }, { cuotas: 2 }, { cuotas: 1 }, { cuotaInicial: 1 }]) {
      const r = await alta(extra);
      assert.equal(r.estado, 400, JSON.stringify(extra));
      assert.equal(r.cuerpo.codigo, 'DATOS_INVALIDOS');
    }
    assert.equal(await Egreso.count(), 0);
  });

  test('el monto debe ser positivo (las devoluciones son solo de crédito)', async () => {
    for (const monto of [-100, 0, '10.005', 'abc']) {
      assert.equal((await alta({ monto })).estado, 400, String(monto));
    }
  });

  test('comercio inexistente: 404; de baja: 409; sin sesión: 401', async () => {
    assert.equal((await alta({ comercioId: 99999 })).estado, 404);
    await absa.update({ habilitado: false });
    const r = await alta();
    assert.equal(r.estado, 409);
    assert.equal(r.cuerpo.codigo, 'COMERCIO_DE_BAJA');
    assert.equal((await alta({}, null)).estado, 401);
  });
});

describe('edición y borrado', () => {
  test('editar monto, fecha, comercio y nota; no toca el pago', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenLorena, cuerpo: { fechaPago: '2026-11-12' } });
    const r = await pedir(base, 'PATCH', `/api/egresos/${id}`, {
      token: tokenLorena, cuerpo: { monto: '16000.50', fecha: '2026-11-11', nota: '' },
    });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.egreso.monto, '16000.50');
    assert.equal(r.cuerpo.egreso.fecha, '2026-11-11');
    assert.equal(r.cuerpo.egreso.nota, null);
    assert.equal(r.cuerpo.egreso.fechaPago, '2026-11-12');
  });

  test('editar con tarjeta, cuotas o monto negativo es 400', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    for (const cuerpo of [{ tarjetaId: 1 }, { cuotas: 2 }, { cuotaInicial: 1 }, { monto: -5 }]) {
      const r = await pedir(base, 'PATCH', `/api/egresos/${id}`, { token: tokenLorena, cuerpo });
      assert.equal(r.estado, 400, JSON.stringify(cuerpo));
    }
  });

  test('uno ajeno es 404 para editar, borrar y pagar (también para el ADMIN)', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    assert.equal((await pedir(base, 'GET', `/api/egresos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'PATCH', `/api/egresos/${id}`, { token: tokenErich, cuerpo: { nota: 'x' } })).estado, 404);
    assert.equal((await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenErich, cuerpo: {} })).estado, 404);
    assert.equal((await pedir(base, 'DELETE', `/api/egresos/${id}/pago`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'DELETE', `/api/egresos/${id}`, { token: tokenErich })).estado, 404);
  });

  test('borrar elimina el gasto', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    assert.equal((await pedir(base, 'DELETE', `/api/egresos/${id}`, { token: tokenLorena })).estado, 204);
    assert.equal(await Egreso.count(), 0);
    assert.equal((await pedir(base, 'GET', `/api/egresos/${id}`, { token: tokenLorena })).estado, 404);
  });
});

describe('pagar y deshacer', () => {
  test('pagar guarda la fecha enviada; pagar dos veces no cambia nada', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    const r1 = await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenLorena, cuerpo: { fechaPago: '2026-11-15' } });
    assert.equal(r1.estado, 200);
    assert.equal(r1.cuerpo.egreso.fechaPago, '2026-11-15');
    assert.equal(r1.cuerpo.egreso.pagado, true);
    const r2 = await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenLorena, cuerpo: { fechaPago: '2026-11-20' } });
    assert.equal(r2.estado, 200);
    assert.equal(r2.cuerpo.egreso.fechaPago, '2026-11-15'); // se conserva la original
    assert.equal(await Egreso.count(), 1);
  });

  test('sin fecha de pago usa hoy (formato AAAA-MM-DD)', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    const r = await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenLorena });
    assert.equal(r.estado, 200);
    assert.match(r.cuerpo.egreso.fechaPago, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('fecha de pago inválida es 400', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    const r = await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenLorena, cuerpo: { fechaPago: '2026-02-30' } });
    assert.equal(r.estado, 400);
  });

  test('deshacer el pago lo deja pendiente; hacerlo dos veces es inofensivo', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    await pedir(base, 'POST', `/api/egresos/${id}/pagar`, { token: tokenLorena, cuerpo: {} });
    for (let i = 0; i < 2; i += 1) {
      const r = await pedir(base, 'DELETE', `/api/egresos/${id}/pago`, { token: tokenLorena });
      assert.equal(r.estado, 200);
      assert.equal(r.cuerpo.egreso.fechaPago, null);
      assert.equal(r.cuerpo.egreso.pagado, false);
    }
  });

  test('un egreso de crédito no se puede pagar así (404)', async () => {
    const t = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
    const credito = await pedir(base, 'POST', '/api/egresos', {
      token: tokenLorena,
      cuerpo: { medio: 'CREDITO', tarjetaId: t.id, comercioId: absa.id, fecha: '2026-11-10', monto: 100 },
    });
    const r = await pedir(base, 'POST', `/api/egresos/${credito.cuerpo.egreso.id}/pagar`, { token: tokenLorena, cuerpo: {} });
    assert.equal(r.estado, 404);
  });
});

describe('listado por mes calendario (GET /api/egresos?mes=)', () => {
  test('trae solo el mes pedido, ordenado, con totales exactos', async () => {
    await alta({ fecha: '2026-10-31', monto: 1 });                 // octubre: fuera
    const a = (await alta({ fecha: '2026-11-01', monto: '100.10' })).cuerpo.egreso;
    await alta({ fecha: '2026-11-30', monto: '200.20' });          // último día: dentro
    await alta({ fecha: '2026-12-01', monto: 2 });                 // diciembre: fuera
    await pedir(base, 'POST', `/api/egresos/${a.id}/pagar`, { token: tokenLorena, cuerpo: {} });

    const r = await pedir(base, 'GET', '/api/egresos?mes=2026-11', { token: tokenLorena });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.mes, '2026-11-01');
    assert.deepEqual(r.cuerpo.egresos.map((e) => e.fecha), ['2026-11-01', '2026-11-30']);
    assert.deepEqual(r.cuerpo.totales, { total: '300.30', pagado: '100.10', pendiente: '200.20' });
  });

  test('no incluye crédito ni gastos de otros usuarios', async () => {
    const t = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
    await pedir(base, 'POST', '/api/egresos', {
      token: tokenLorena,
      cuerpo: { medio: 'CREDITO', tarjetaId: t.id, comercioId: absa.id, fecha: '2026-11-10', monto: 999 },
    });
    await alta({ monto: 50 });
    const lore = await pedir(base, 'GET', '/api/egresos?mes=2026-11', { token: tokenLorena });
    assert.equal(lore.cuerpo.egresos.length, 1);
    const erich = await pedir(base, 'GET', '/api/egresos?mes=2026-11', { token: tokenErich });
    assert.deepEqual(erich.cuerpo.egresos, []);
    assert.deepEqual(erich.cuerpo.totales, { total: '0.00', pagado: '0.00', pendiente: '0.00' });
  });

  test('mes faltante o inválido es 400; diciembre no desborda al año siguiente', async () => {
    assert.equal((await pedir(base, 'GET', '/api/egresos', { token: tokenLorena })).estado, 400);
    assert.equal((await pedir(base, 'GET', '/api/egresos?mes=2026-13', { token: tokenLorena })).estado, 400);
    await alta({ fecha: '2026-12-31', monto: 7 });
    await alta({ fecha: '2027-01-01', monto: 9 });
    const r = await pedir(base, 'GET', '/api/egresos?mes=2026-12', { token: tokenLorena });
    assert.deepEqual(r.cuerpo.egresos.map((e) => e.fecha), ['2026-12-31']);
  });
});
