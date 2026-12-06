// Sprint 9 (9.1): ingresos — CRUD, listado por mes y aislamiento por usuario.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Ingreso } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenLorena;
let tokenErich;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await sequelize.close();
});

const entrar = async (username, password) =>
  (await pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } })).cuerpo.accessToken;

beforeEach(async () => {
  await limpiar();
  await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
  tokenErich = await entrar('erich', 'ClaveAdmin1');
  tokenLorena = await entrar('lorena', 'ClaveLorena1');
});

const alta = (extra = {}, token = tokenLorena) =>
  pedir(base, 'POST', '/api/ingresos', {
    token, cuerpo: { fecha: '2026-11-05', tipo: 'sueldo lorena', monto: 1500000, ...extra },
  });

describe('alta, edición y borrado', () => {
  test('crea el ingreso con el tipo normalizado y el monto con 2 decimales', async () => {
    const r = await alta({ tipo: '  Sueldo   Lorena ', monto: '1500000.5' });
    assert.equal(r.estado, 201);
    assert.deepEqual(r.cuerpo.ingreso,
      { id: r.cuerpo.ingreso.id, fecha: '2026-11-05', tipo: 'SUELDO LORENA', monto: '1500000.50', etiqueta: null });
  });

  test('validaciones: monto positivo, fecha real, tipo obligatorio', async () => {
    for (const extra of [{ monto: 0 }, { monto: -5 }, { monto: '1.005' }, { fecha: '2026-02-30' }, { tipo: '' }, { tipo: undefined }]) {
      assert.equal((await alta(extra)).estado, 400, JSON.stringify(extra));
    }
    assert.equal((await alta({}, null)).estado, 401);
  });

  test('editar fecha, tipo y monto', async () => {
    const id = (await alta()).cuerpo.ingreso.id;
    const r = await pedir(base, 'PATCH', `/api/ingresos/${id}`, {
      token: tokenLorena, cuerpo: { tipo: 'extra', monto: 200, fecha: '2026-11-20' },
    });
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo.ingreso, { id, fecha: '2026-11-20', tipo: 'EXTRA', monto: '200.00', etiqueta: null });
    assert.equal((await pedir(base, 'PATCH', `/api/ingresos/${id}`, { token: tokenLorena, cuerpo: {} })).estado, 400);
    assert.equal((await pedir(base, 'PATCH', `/api/ingresos/${id}`, { token: tokenLorena, cuerpo: { monto: -1 } })).estado, 400);
  });

  test('borrar elimina el ingreso', async () => {
    const id = (await alta()).cuerpo.ingreso.id;
    assert.equal((await pedir(base, 'DELETE', `/api/ingresos/${id}`, { token: tokenLorena })).estado, 204);
    assert.equal(await Ingreso.count(), 0);
    assert.equal((await pedir(base, 'DELETE', `/api/ingresos/${id}`, { token: tokenLorena })).estado, 404);
  });
});

describe('aislamiento', () => {
  test('un ingreso ajeno es 404 para leer, editar y borrar (también para el ADMIN)', async () => {
    const id = (await alta()).cuerpo.ingreso.id;
    assert.equal((await pedir(base, 'GET', `/api/ingresos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'PATCH', `/api/ingresos/${id}`, { token: tokenErich, cuerpo: { monto: 1 } })).estado, 404);
    assert.equal((await pedir(base, 'DELETE', `/api/ingresos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'GET', `/api/ingresos/${id}`, { token: tokenLorena })).estado, 200);
    assert.equal(await Ingreso.count(), 1);
  });

  test('el listado y los tipos son solo del usuario', async () => {
    await alta({ tipo: 'sueldo lorena' });
    await alta({ tipo: 'sueldo erich' }, tokenErich);
    const lore = await pedir(base, 'GET', '/api/ingresos?mes=2026-11', { token: tokenLorena });
    assert.equal(lore.cuerpo.ingresos.length, 1);
    assert.equal(lore.cuerpo.ingresos[0].tipo, 'SUELDO LORENA');
    const tipos = await pedir(base, 'GET', '/api/ingresos/tipos', { token: tokenErich });
    assert.deepEqual(tipos.cuerpo.tipos, ['SUELDO ERICH']);
  });
});

describe('listado por mes', () => {
  test('solo el mes pedido, ordenado, con total exacto', async () => {
    await alta({ fecha: '2026-10-31', monto: 1 });
    await alta({ fecha: '2026-11-30', monto: '200.20' });
    await alta({ fecha: '2026-11-01', monto: '100.10' });
    await alta({ fecha: '2026-12-01', monto: 2 });
    const r = await pedir(base, 'GET', '/api/ingresos?mes=2026-11', { token: tokenLorena });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.mes, '2026-11-01');
    assert.deepEqual(r.cuerpo.ingresos.map((i) => i.fecha), ['2026-11-01', '2026-11-30']);
    assert.equal(r.cuerpo.total, '300.30');
  });

  test('mes vacío da total 0.00; mes faltante o inválido es 400', async () => {
    const r = await pedir(base, 'GET', '/api/ingresos?mes=2026-11', { token: tokenLorena });
    assert.deepEqual(r.cuerpo.ingresos, []);
    assert.equal(r.cuerpo.total, '0.00');
    assert.equal((await pedir(base, 'GET', '/api/ingresos', { token: tokenLorena })).estado, 400);
    assert.equal((await pedir(base, 'GET', '/api/ingresos?mes=2026-13', { token: tokenLorena })).estado, 400);
  });

  test('los tipos van del más usado al menos usado', async () => {
    await alta({ tipo: 'extra' });
    await alta({ tipo: 'sueldo' });
    await alta({ tipo: 'sueldo' });
    const r = await pedir(base, 'GET', '/api/ingresos/tipos', { token: tokenLorena });
    assert.deepEqual(r.cuerpo.tipos, ['SUELDO', 'EXTRA']);
  });
});
