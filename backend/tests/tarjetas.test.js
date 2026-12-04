// Sprint 5 (5.1): tarjetas — CRUD aislado por usuario y baja soft.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Tarjeta } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenErich;
let tokenLorena;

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

// Erich es ADMIN pero, para las tarjetas, es un usuario como cualquier otro
beforeEach(async () => {
  await limpiar();
  await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
  tokenErich = await entrar('erich', 'ClaveAdmin1');
  tokenLorena = await entrar('lorena', 'ClaveLorena1');
});

const api = (metodo, ruta, cuerpo, token = tokenLorena) => pedir(base, metodo, ruta, { token, cuerpo });
const nueva = async (nombre, token = tokenLorena, marca) =>
  (await api('POST', '/api/tarjetas', { nombre, marca }, token)).cuerpo.tarjeta;

describe('alta y lectura', () => {
  test('sin sesión responde 401', async () => {
    assert.equal((await pedir(base, 'GET', '/api/tarjetas')).estado, 401);
    assert.equal((await pedir(base, 'POST', '/api/tarjetas', { cuerpo: { nombre: 'X' } })).estado, 401);
  });

  test('crea normalizando nombre y marca; solo sale lo necesario (nada de usuarioId)', async () => {
    const res = await api('POST', '/api/tarjetas', { nombre: '  visa   galicia ', marca: ' visa ' });
    assert.equal(res.estado, 201);
    assert.deepEqual(res.cuerpo.tarjeta,
      { id: res.cuerpo.tarjeta.id, nombre: 'VISA GALICIA', marca: 'VISA', habilitado: true });
  });

  test('la marca es opcional; vacía se guarda como null', async () => {
    assert.equal((await nueva('SIN MARCA')).marca, null);
    assert.equal((await nueva('MARCA VACIA', tokenLorena, '  ')).marca, null);
  });

  test('un usuario común y el ADMIN usan el mismo endpoint, cada uno con lo suyo', async () => {
    await nueva('DE LORENA');
    await nueva('DE ERICH', tokenErich);
    assert.deepEqual((await api('GET', '/api/tarjetas')).cuerpo.tarjetas.map((t) => t.nombre), ['DE LORENA']);
    assert.deepEqual((await api('GET', '/api/tarjetas', undefined, tokenErich)).cuerpo.tarjetas.map((t) => t.nombre),
      ['DE ERICH']);
  });

  test('valida: sin nombre, vacío, demasiado largo, marca larga', async () => {
    assert.equal((await api('POST', '/api/tarjetas', {})).estado, 400);
    assert.equal((await api('POST', '/api/tarjetas', { nombre: '  ' })).estado, 400);
    assert.equal((await api('POST', '/api/tarjetas', { nombre: 'a'.repeat(101) })).estado, 400);
    assert.equal((await api('POST', '/api/tarjetas', { nombre: 'X', marca: 'm'.repeat(51) })).estado, 400);
    assert.equal(await Tarjeta.count(), 0);
  });

  test('el nombre es único por usuario (sin distinguir mayúsculas), pero dos usuarios pueden repetirlo', async () => {
    await nueva('VISA');
    for (const nombre of ['visa', ' Visa ']) {
      const res = await api('POST', '/api/tarjetas', { nombre });
      assert.equal(res.estado, 409, nombre);
      assert.equal(res.cuerpo.codigo, 'TARJETA_EXISTENTE');
    }
    assert.equal((await api('POST', '/api/tarjetas', { nombre: 'VISA' }, tokenErich)).estado, 201);
  });

  test('si el nombre repetido es de una tarjeta de baja, avisa que se puede reactivar', async () => {
    const t = await nueva('VIEJA');
    await api('POST', `/api/tarjetas/${t.id}/baja`);
    const res = await api('POST', '/api/tarjetas', { nombre: 'vieja' });
    assert.equal(res.estado, 409);
    assert.equal(res.cuerpo.codigo, 'TARJETA_DE_BAJA');
  });

  test('dos altas simultáneas del mismo nombre: una gana y la otra recibe 409 (no 500)', async () => {
    const [a, b] = await Promise.all([
      api('POST', '/api/tarjetas', { nombre: 'CARRERA' }), api('POST', '/api/tarjetas', { nombre: 'CARRERA' }),
    ]);
    assert.deepEqual([a.estado, b.estado].sort(), [201, 409]);
  });

  test('el listado va ordenado sin distinguir mayúsculas y GET /:id devuelve una', async () => {
    const z = await nueva('zeta');
    await nueva('Alfa');
    await nueva('MASTER');
    const lista = (await api('GET', '/api/tarjetas')).cuerpo.tarjetas;
    assert.deepEqual(lista.map((t) => t.nombre), ['ALFA', 'MASTER', 'ZETA']);
    assert.equal((await api('GET', `/api/tarjetas/${z.id}`)).cuerpo.tarjeta.nombre, 'ZETA');
  });
});

describe('modificación y baja soft', () => {
  test('modifica nombre y/o marca; mandar marca null o vacía la borra', async () => {
    const t = await nueva('VISA', tokenLorena, 'visa');
    const a = await api('PATCH', `/api/tarjetas/${t.id}`, { nombre: 'visa naranja' });
    assert.equal(a.cuerpo.tarjeta.nombre, 'VISA NARANJA');
    assert.equal(a.cuerpo.tarjeta.marca, 'VISA'); // la marca no se tocó

    const b = await api('PATCH', `/api/tarjetas/${t.id}`, { marca: null });
    assert.equal(b.cuerpo.tarjeta.marca, null);
    const c = await api('PATCH', `/api/tarjetas/${t.id}`, { marca: 'mastercard' });
    assert.equal(c.cuerpo.tarjeta.marca, 'MASTERCARD');
    const d = await api('PATCH', `/api/tarjetas/${t.id}`, { marca: '' });
    assert.equal(d.cuerpo.tarjeta.marca, null);
  });

  test('rechaza: cuerpo vacío (400) y renombrar a un nombre que ya tiene otra tarjeta propia (409)', async () => {
    const a = await nueva('A');
    await nueva('B');
    assert.equal((await api('PATCH', `/api/tarjetas/${a.id}`, {})).estado, 400);
    assert.equal((await api('PATCH', `/api/tarjetas/${a.id}`, { nombre: 'b' })).estado, 409);
    assert.equal((await Tarjeta.findByPk(a.id)).nombre, 'A');
  });

  test('baja: desaparece del listado normal, se ve con incluirBajas, y la reactivación la devuelve', async () => {
    const t = await nueva('COTO CARD');
    const baja = await api('POST', `/api/tarjetas/${t.id}/baja`);
    assert.equal(baja.cuerpo.tarjeta.habilitado, false);
    assert.equal((await api('POST', `/api/tarjetas/${t.id}/baja`)).estado, 200); // idempotente

    assert.equal((await api('GET', '/api/tarjetas')).cuerpo.tarjetas.length, 0);
    const conBajas = (await api('GET', '/api/tarjetas?incluirBajas=true')).cuerpo.tarjetas;
    assert.equal(conBajas.length, 1);
    assert.equal(conBajas[0].habilitado, false);
    assert.equal(await Tarjeta.count(), 1); // no se borró nada

    assert.equal((await api('POST', `/api/tarjetas/${t.id}/reactivar`)).cuerpo.tarjeta.habilitado, true);
    assert.equal((await api('GET', '/api/tarjetas')).cuerpo.tarjetas.length, 1);
  });
});

describe('aislamiento entre usuarios', () => {
  test('la tarjeta de otro usuario responde 404 en TODAS las operaciones y no se modifica', async () => {
    const deErich = await nueva('PRIVADA', tokenErich);
    const rutas = [
      ['GET', `/api/tarjetas/${deErich.id}`],
      ['PATCH', `/api/tarjetas/${deErich.id}`, { nombre: 'HACKEADA' }],
      ['POST', `/api/tarjetas/${deErich.id}/baja`],
      ['POST', `/api/tarjetas/${deErich.id}/reactivar`],
    ];
    for (const [metodo, ruta, cuerpo] of rutas) {
      const res = await api(metodo, ruta, cuerpo, tokenLorena);
      assert.equal(res.estado, 404, `${metodo} ${ruta}`);
    }
    const intacta = await Tarjeta.findByPk(deErich.id);
    assert.equal(intacta.nombre, 'PRIVADA');
    assert.equal(intacta.habilitado, true);
  });

  test('una tarjeta inexistente y una ajena dan exactamente la misma respuesta', async () => {
    const deErich = await nueva('PRIVADA', tokenErich);
    const ajena = await api('GET', `/api/tarjetas/${deErich.id}`);
    const inexistente = await api('GET', '/api/tarjetas/99999');
    assert.equal(ajena.estado, inexistente.estado);
    assert.deepEqual(ajena.cuerpo, inexistente.cuerpo);
  });

  test('un id mal formado responde 400', async () => {
    for (const id of ['abc', '-1', '0', '1.5']) {
      assert.equal((await api('GET', `/api/tarjetas/${id}`)).estado, 400, id);
    }
  });

  test('el cliente no puede forzar el dueño: un usuarioId en el cuerpo se ignora', async () => {
    const res = await api('POST', '/api/tarjetas', { nombre: 'MIA', usuarioId: 1 });
    assert.equal(res.estado, 201);
    const fila = await Tarjeta.findByPk(res.cuerpo.tarjeta.id);
    assert.notEqual(fila.usuarioId, 1); // Erich es el usuario 1; la tarjeta quedó a nombre de Lorena
  });
});
