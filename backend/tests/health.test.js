// Tarea 1.1: la API arranca y /api/health responde 200 con la base conectada.
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';

let servidor;
let base;

before(async () => {
  // Puerto 0 = el sistema elige uno libre, así no choca con el servidor de desarrollo
  servidor = crearApp().listen(0);
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  servidor.close();
  await sequelize.close();
});

test('GET /api/health responde 200 y estado ok', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { estado: 'ok', db: 'ok' });
});

test('una ruta inexistente responde 404 en JSON', async () => {
  const res = await fetch(`${base}/api/no-existe`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, 'Ruta no encontrada');
});

test('un JSON mal formado responde 400, no 500', async () => {
  const res = await fetch(`${base}/api/health`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{roto',
  });
  assert.equal(res.status, 400);
});
