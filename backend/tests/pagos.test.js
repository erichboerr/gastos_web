// Sprint 8 (8.3): pagos de resumen — CRUD, aislamiento y regla "resumen de la misma tarjeta".
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Pago, Tarjeta } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenLorena;
let tokenErich;
let lorena;
let visa;
let master;
let resumenVisa;
let resumenMaster;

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
  visa = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
  master = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
  const mk = async (tarjetaId) => (await pedir(base, 'POST', '/api/resumenes', {
    token: tokenLorena,
    cuerpo: { tarjetaId, fechaCierre: '2026-11-20', fechaVencimiento: '2026-12-05' },
  })).cuerpo.resumen;
  resumenVisa = await mk(visa.id);
  resumenMaster = await mk(master.id);
});

const alta = (extra = {}, token = tokenLorena) =>
  pedir(base, 'POST', '/api/pagos', {
    token, cuerpo: { resumenId: resumenVisa.id, fecha: '2026-12-04', monto: 5000, ...extra },
  });

describe('alta', () => {
  test('crea el pago con la tarjeta de su resumen', async () => {
    const r = await alta({ nota: 'transferencia' });
    assert.equal(r.estado, 201);
    assert.deepEqual(r.cuerpo.pago,
      { id: r.cuerpo.pago.id, resumenId: resumenVisa.id, tarjetaId: visa.id, fecha: '2026-12-04', monto: '5000.00', nota: 'transferencia' });
  });

  test('un pago no puede apuntar a un resumen de otra tarjeta', async () => {
    const r = await alta({ tarjetaId: master.id }); // resumenVisa no es de MASTER
    assert.equal(r.estado, 400);
    assert.equal(await Pago.count(), 0);
    assert.equal((await alta({ tarjetaId: visa.id })).estado, 201); // la correcta sí
  });

  test('la base rechaza un pago con tarjeta distinta a la de su resumen', async () => {
    await assert.rejects(
      Pago.create({ tarjetaId: master.id, resumenId: resumenVisa.id, fecha: '2026-12-04', monto: 1 }),
      (err) => err.parent?.code === '23503'); // clave foránea compuesta (resumen_id, tarjeta_id)
  });

  test('monto positivo, fecha válida y resumen obligatorio', async () => {
    for (const extra of [{ monto: 0 }, { monto: -10 }, { monto: '1.234' }, { fecha: '2026-02-30' }, { resumenId: undefined }]) {
      assert.equal((await alta(extra)).estado, 400, JSON.stringify(extra));
    }
  });

  test('resumen ajeno o inexistente: 404; sin sesión: 401', async () => {
    assert.equal((await alta({}, tokenErich)).estado, 404);
    assert.equal((await alta({ resumenId: 99999 })).estado, 404);
    assert.equal((await alta({}, null)).estado, 401);
  });

  test('se puede pagar una tarjeta dada de baja (la deuda existe igual)', async () => {
    await visa.update({ habilitado: false });
    assert.equal((await alta()).estado, 201);
  });
});

describe('lectura, edición y borrado', () => {
  test('listar los pagos de un resumen, ordenados por fecha', async () => {
    await alta({ fecha: '2026-12-04', monto: 100 });
    await alta({ fecha: '2026-12-01', monto: 200 });
    await alta({ resumenId: resumenMaster.id, monto: 300 });
    const r = await pedir(base, 'GET', `/api/pagos?resumenId=${resumenVisa.id}`, { token: tokenLorena });
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo.pagos.map((p) => p.fecha), ['2026-12-01', '2026-12-04']);
    assert.equal((await pedir(base, 'GET', '/api/pagos', { token: tokenLorena })).estado, 400);
    assert.equal((await pedir(base, 'GET', `/api/pagos?resumenId=${resumenVisa.id}`, { token: tokenErich })).estado, 404);
  });

  test('editar fecha, monto y nota; el resumen no se cambia', async () => {
    const id = (await alta()).cuerpo.pago.id;
    const r = await pedir(base, 'PATCH', `/api/pagos/${id}`, {
      token: tokenLorena, cuerpo: { monto: '123.45', fecha: '2026-12-03', nota: '', resumenId: resumenMaster.id },
    });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.pago.monto, '123.45');
    assert.equal(r.cuerpo.pago.fecha, '2026-12-03');
    assert.equal(r.cuerpo.pago.nota, null);
    assert.equal(r.cuerpo.pago.resumenId, resumenVisa.id); // el resumenId enviado se ignora
    assert.equal((await pedir(base, 'PATCH', `/api/pagos/${id}`, { token: tokenLorena, cuerpo: {} })).estado, 400);
    assert.equal((await pedir(base, 'PATCH', `/api/pagos/${id}`, { token: tokenLorena, cuerpo: { monto: -1 } })).estado, 400);
  });

  test('uno ajeno es 404 para leer, editar y borrar (también para el ADMIN)', async () => {
    const id = (await alta()).cuerpo.pago.id;
    assert.equal((await pedir(base, 'GET', `/api/pagos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'PATCH', `/api/pagos/${id}`, { token: tokenErich, cuerpo: { nota: 'x' } })).estado, 404);
    assert.equal((await pedir(base, 'DELETE', `/api/pagos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'GET', `/api/pagos/${id}`, { token: tokenLorena })).estado, 200);
  });

  test('borrar elimina el pago', async () => {
    const id = (await alta()).cuerpo.pago.id;
    assert.equal((await pedir(base, 'DELETE', `/api/pagos/${id}`, { token: tokenLorena })).estado, 204);
    assert.equal(await Pago.count(), 0);
    assert.equal((await pedir(base, 'DELETE', `/api/pagos/${id}`, { token: tokenLorena })).estado, 404);
  });

  test('un resumen con pagos no se puede borrar hasta borrar los pagos', async () => {
    const id = (await alta()).cuerpo.pago.id;
    assert.equal((await pedir(base, 'DELETE', `/api/resumenes/${resumenVisa.id}`, { token: tokenLorena })).estado, 409);
    await pedir(base, 'DELETE', `/api/pagos/${id}`, { token: tokenLorena });
    assert.equal((await pedir(base, 'DELETE', `/api/resumenes/${resumenVisa.id}`, { token: tokenLorena })).estado, 204);
  });
});
