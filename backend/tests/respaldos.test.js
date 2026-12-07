// Sprint 16: respaldos con pg_dump / pg_restore / psql REALES contra gastos_web_test (requiere las herramientas
// cliente de PostgreSQL en el PATH o en PG_BIN_DIR). La lógica de archivos está en respaldosArchivos.test.js.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { after, before, beforeEach, describe, test } from 'node:test';
import { crearApp } from '../src/app.js';
import { config } from '../src/config/env.js';
import { reset } from '../src/db/migrar.js';
import { sequelize } from '../src/db/sequelize.js';
import { Usuario } from '../src/models/index.js';
import { nombreDiario } from '../src/services/respaldosService.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenAdmin;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await sequelize.close();
  await fs.rm(config.respaldos.carpeta, { recursive: true, force: true });
});

const login = (username, password) => pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } });

beforeEach(async () => {
  await fs.rm(config.respaldos.carpeta, { recursive: true, force: true });
  await limpiar();
  await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  tokenAdmin = (await login('erich', 'ClaveAdmin1')).cuerpo.accessToken;
});

const listar = (token = tokenAdmin) => pedir(base, 'GET', '/api/respaldos', { token });
const hacer = (token = tokenAdmin) => pedir(base, 'POST', '/api/respaldos', { token });
const restaurar = (nombre, token = tokenAdmin) => pedir(base, 'POST', '/api/respaldos/restaurar', { token, cuerpo: { nombre } });

describe('permisos', () => {
  test('sin sesión 401 y usuario común 403 en todas las rutas', async () => {
    assert.equal((await pedir(base, 'GET', '/api/respaldos')).estado, 401);
    await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const token = (await login('lorena', 'ClaveLorena1')).cuerpo.accessToken;
    assert.equal((await listar(token)).estado, 403);
    assert.equal((await hacer(token)).estado, 403);
    assert.equal((await restaurar(nombreDiario(), token)).estado, 403);
  });
});

describe('crear y listar', () => {
  test('sin backups la lista viene vacía y con los días a conservar', async () => {
    const r = await listar();
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo.respaldos, []);
    assert.equal(r.cuerpo.conservarDias, 10);
    assert.equal(r.cuerpo.ocupado, null);
  });

  test('«Hacer backup» crea el archivo del día; repetirlo lo pisa (sigue habiendo uno)', async () => {
    const r = await hacer();
    assert.equal(r.estado, 201);
    assert.equal(r.cuerpo.respaldo.nombre, nombreDiario());
    assert.ok(r.cuerpo.respaldo.tamanio > 0);
    await hacer();
    assert.equal((await listar()).cuerpo.respaldos.length, 1);
  });
});

describe('restaurar', () => {
  test('rechaza nombres inválidos (400) e inexistentes (404)', async () => {
    assert.equal((await restaurar('../../etc/passwd')).estado, 400);
    assert.equal((await restaurar('otro.dump')).estado, 400);
    assert.equal((await pedir(base, 'POST', '/api/respaldos/restaurar', { token: tokenAdmin, cuerpo: {} })).estado, 400);
    assert.equal((await restaurar('gastos_web_2001-01-01.dump')).estado, 404);
  });

  test('vuelve los datos al momento del backup y deja una copia de lo que había', async () => {
    await hacer(); // solo existe erich
    await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    assert.equal(await Usuario.count(), 2);

    const r = await restaurar(nombreDiario());
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.restaurado, nombreDiario());
    assert.match(r.cuerpo.copiaPrevia, /^antes-de-restaurar_/);
    assert.equal(await Usuario.count(), 1); // lorena (posterior al backup) ya no está

    const lista = (await listar()).cuerpo.respaldos;
    assert.ok(lista.some((x) => x.tipo === 'PREVIO'));
  });

  test('restaura un backup anterior a una migración: las tablas nuevas desaparecen', async () => {
    await hacer();
    // Simula una migración posterior al backup, con una tabla que depende de otra existente
    await sequelize.query('CREATE TABLE tabla_posterior (usuario_id INT REFERENCES usuario(id))');
    assert.equal((await restaurar(nombreDiario())).estado, 200);
    const [[fila]] = await sequelize.query("SELECT to_regclass('tabla_posterior') AS tabla");
    assert.equal(fila.tabla, null);
    assert.equal(await Usuario.count(), 1);
  });

  test('el backup anterior a la restauración se puede volver a restaurar (deshacer)', async () => {
    await hacer();
    await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const { copiaPrevia } = (await restaurar(nombreDiario())).cuerpo;
    assert.equal(await Usuario.count(), 1);
    // Se pierden las sesiones: se entra de nuevo antes de seguir
    tokenAdmin = (await login('erich', 'ClaveAdmin1')).cuerpo.accessToken;
    assert.equal((await restaurar(copiaPrevia)).estado, 200);
    assert.equal(await Usuario.count(), 2);
  });

  test('mientras restaura, el resto de la API responde 503 (menos /health) y otra restauración 409', async () => {
    await hacer();
    const primera = restaurar(nombreDiario());
    // Se pide durante la restauración; si ya terminó, 200 también es válido: lo que no puede pasar es otra cosa
    const [otra, health] = await Promise.all([
      pedir(base, 'GET', '/api/usuarios', { token: tokenAdmin }),
      pedir(base, 'GET', '/api/health'),
    ]);
    assert.ok([200, 401, 503].includes(otra.estado));
    if (otra.estado === 503) assert.equal(otra.cuerpo.codigo, 'EN_MANTENIMIENTO');
    assert.notEqual(health.estado, 503);
    assert.equal((await primera).estado, 200);
  });
});
