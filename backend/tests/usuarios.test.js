// Sprint 3: gestión de usuarios, exclusiva del ADMIN.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { RefreshToken, Usuario } from '../src/models/index.js';
import { generarPasswordTemporal } from '../src/utils/passwords.js';
import { cookieDe, crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let admin; // registro del ADMIN
let tokenAdmin;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await sequelize.close();
});

const login = (username, password) =>
  pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } });

// Antes de cada test: base limpia, un ADMIN (Erich) y su token
beforeEach(async () => {
  await limpiar();
  admin = await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  tokenAdmin = (await login('erich', 'ClaveAdmin1')).cuerpo.accessToken;
});

const crear = (cuerpo, token = tokenAdmin) => pedir(base, 'POST', '/api/usuarios', { token, cuerpo });
const accion = (id, nombre, token = tokenAdmin) =>
  pedir(base, 'POST', `/api/usuarios/${id}/${nombre}`, { token });

// ------------------------------------------------------------- Permisos
describe('acceso a /api/usuarios', () => {
  test('sin sesión responde 401', async () => {
    assert.equal((await pedir(base, 'GET', '/api/usuarios')).estado, 401);
  });

  test('un usuario común recibe 403 en TODAS las rutas', async () => {
    const lorena = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const token = (await login('lorena', 'ClaveLorena1')).cuerpo.accessToken;

    assert.equal((await pedir(base, 'GET', '/api/usuarios', { token })).estado, 403);
    assert.equal((await crear({ username: 'nuevo', nombre: 'Nuevo' }, token)).estado, 403);
    for (const a of ['desactivar', 'reactivar', 'blanquear-password']) {
      assert.equal((await accion(lorena.id, a, token)).estado, 403, a);
    }
    // Y nada se creó ni se modificó
    assert.equal(await Usuario.count(), 2);
    assert.equal((await Usuario.findByPk(lorena.id)).activo, true);
  });

  test('un ADMIN que todavía debe cambiar su contraseña tampoco entra', async () => {
    await admin.update({ debeCambiarPassword: true });
    assert.equal((await pedir(base, 'GET', '/api/usuarios', { token: tokenAdmin })).estado, 403);
  });
});

// ------------------------------------------------------------ 3.1 Alta y listado
describe('POST y GET /api/usuarios', () => {
  test('crea el usuario con contraseña temporal, rol USUARIO y cambio obligatorio', async () => {
    const res = await crear({ username: 'lorena', nombre: 'Lorena' });
    assert.equal(res.estado, 201);
    assert.equal(res.cabeceras.get('cache-control'), 'no-store');
    assert.equal(res.cuerpo.usuario.username, 'lorena');
    assert.equal(res.cuerpo.usuario.rol, 'USUARIO');
    assert.equal(res.cuerpo.usuario.debeCambiarPassword, true);
    assert.equal(res.cuerpo.usuario.activo, true);
    assert.match(res.cuerpo.passwordTemporal, /^[A-Za-z0-9]{12}$/);
    assert.ok(!JSON.stringify(res.cuerpo).includes('passwordHash'));
  });

  test('la contraseña temporal sirve para entrar y la base guarda solo su hash', async () => {
    const { cuerpo } = await crear({ username: 'lorena', nombre: 'Lorena' });
    const entrada = await login('lorena', cuerpo.passwordTemporal);
    assert.equal(entrada.estado, 200);
    assert.equal(entrada.cuerpo.usuario.debeCambiarPassword, true);

    const u = await Usuario.scope('conPassword').findOne({ where: { username: 'lorena' } });
    assert.notEqual(u.passwordHash, cuerpo.passwordTemporal);
    assert.ok(await bcrypt.compare(cuerpo.passwordTemporal, u.passwordHash));
  });

  test('el rol no se puede elegir: un "rol: ADMIN" en el cuerpo se ignora', async () => {
    const res = await crear({ username: 'lucia', nombre: 'Lucía', rol: 'ADMIN' });
    assert.equal(res.estado, 201);
    assert.equal(res.cuerpo.usuario.rol, 'USUARIO');
    assert.equal((await Usuario.findOne({ where: { username: 'lucia' } })).rol, 'USUARIO');
  });

  test('un username repetido responde 409, sin distinguir mayúsculas', async () => {
    await crear({ username: 'lorena', nombre: 'Lorena' });
    const igual = await crear({ username: 'LORENA', nombre: 'Otra' });
    assert.equal(igual.estado, 409);
    assert.equal(igual.cuerpo.codigo, 'USERNAME_EXISTENTE');
    assert.equal(await Usuario.count({ where: { nombre: 'Otra' } }), 0);
  });

  test('dos altas simultáneas del mismo username: una gana y la otra recibe 409 (no 500)', async () => {
    const [a, b] = await Promise.all([
      crear({ username: 'carrera', nombre: 'A' }),
      crear({ username: 'carrera', nombre: 'B' }),
    ]);
    assert.deepEqual([a.estado, b.estado].sort(), [201, 409]);
  });

  test('valida datos: faltantes, username con caracteres raros o muy corto, nombre vacío', async () => {
    assert.equal((await crear({})).estado, 400);
    assert.equal((await crear({ username: 'ab', nombre: 'X' })).estado, 400);
    assert.equal((await crear({ username: 'con espacio', nombre: 'X' })).estado, 400);
    assert.equal((await crear({ username: "x'; DROP TABLE usuario;--", nombre: 'X' })).estado, 400);
    assert.equal((await crear({ username: 'valido', nombre: '   ' })).estado, 400);
    assert.equal(await Usuario.count(), 1); // solo el ADMIN
  });

  test('el listado trae todos los usuarios sin hash ni tokens, ordenados por nombre', async () => {
    await crear({ username: 'lucia', nombre: 'Lucía' });
    await crear({ username: 'lorena', nombre: 'Lorena' });
    const res = await pedir(base, 'GET', '/api/usuarios', { token: tokenAdmin });
    assert.equal(res.estado, 200);
    assert.deepEqual(res.cuerpo.usuarios.map((u) => u.username), ['erich', 'lorena', 'lucia']);
    for (const u of res.cuerpo.usuarios) {
      assert.deepEqual(Object.keys(u).sort(),
        ['activo', 'createdAt', 'debeCambiarPassword', 'id', 'nombre', 'rol', 'username']);
    }
  });

  test('la contraseña temporal NO aparece en el listado', async () => {
    const { cuerpo } = await crear({ username: 'lorena', nombre: 'Lorena' });
    const lista = await pedir(base, 'GET', '/api/usuarios', { token: tokenAdmin });
    assert.ok(!JSON.stringify(lista.cuerpo).includes(cuerpo.passwordTemporal));
  });
});

// ------------------------------------- 3.2 Desactivar, reactivar y blanquear
describe('desactivar, reactivar y blanquear contraseña', () => {
  async function usuarioConSesion() {
    const { cuerpo } = await crear({ username: 'lorena', nombre: 'Lorena' });
    const u = await Usuario.findOne({ where: { username: 'lorena' } });
    const sesion = await login('lorena', cuerpo.passwordTemporal);
    return { u, sesion, cookie: cookieDe(sesion), password: cuerpo.passwordTemporal };
  }

  test('desactivar: no puede entrar, su token y su refresh dejan de servir', async () => {
    const { u, sesion, cookie, password } = await usuarioConSesion();
    const res = await accion(u.id, 'desactivar');
    assert.equal(res.estado, 200);
    assert.equal(res.cuerpo.usuario.activo, false);

    assert.equal((await login('lorena', password)).estado, 401);
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookie.valor })).estado, 401);
    assert.equal((await pedir(base, 'GET', '/api/auth/me', { token: sesion.cuerpo.accessToken })).estado, 401);
    assert.equal(await RefreshToken.count({ where: { usuarioId: u.id, revokedAt: null } }), 0);
  });

  test('el ADMIN no puede desactivarse a sí mismo (409) y sigue activo', async () => {
    const res = await accion(admin.id, 'desactivar');
    assert.equal(res.estado, 409);
    assert.equal(res.cuerpo.codigo, 'NO_PUEDE_DESACTIVARSE');
    assert.equal((await Usuario.findByPk(admin.id)).activo, true);
    assert.equal((await pedir(base, 'GET', '/api/usuarios', { token: tokenAdmin })).estado, 200);
  });

  test('desactivar es idempotente', async () => {
    const { u } = await usuarioConSesion();
    assert.equal((await accion(u.id, 'desactivar')).estado, 200);
    assert.equal((await accion(u.id, 'desactivar')).estado, 200);
  });

  test('reactivar: vuelve a poder entrar con su misma contraseña', async () => {
    const { u, password } = await usuarioConSesion();
    await accion(u.id, 'desactivar');
    const res = await accion(u.id, 'reactivar');
    assert.equal(res.estado, 200);
    assert.equal(res.cuerpo.usuario.activo, true);
    assert.equal((await login('lorena', password)).estado, 200);
  });

  test('blanquear: contraseña temporal nueva, la vieja no sirve, cambio obligatorio y sesiones cerradas', async () => {
    const { u, sesion, cookie, password } = await usuarioConSesion();
    // Antes de blanquear, la usuaria cambia su contraseña por una propia
    const propia = await pedir(base, 'POST', '/api/auth/cambiar-password', {
      token: sesion.cuerpo.accessToken,
      cuerpo: { passwordActual: password, passwordNueva: 'PropiaClave789' },
    });
    assert.equal(propia.estado, 200);
    const cookiePropia = cookieDe(propia);
    const tokenPropio = propia.cuerpo.accessToken;
    assert.equal(
      (await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookie.valor })).estado, 401); // ya cerrada

    const res = await accion(u.id, 'blanquear-password');
    assert.equal(res.estado, 200);
    assert.equal(res.cabeceras.get('cache-control'), 'no-store');
    assert.match(res.cuerpo.passwordTemporal, /^[A-Za-z0-9]{12}$/);
    assert.equal(res.cuerpo.usuario.debeCambiarPassword, true);

    // La contraseña propia ya no sirve, la temporal sí
    assert.equal((await login('lorena', 'PropiaClave789')).estado, 401);
    const entrada = await login('lorena', res.cuerpo.passwordTemporal);
    assert.equal(entrada.estado, 200);
    assert.equal(entrada.cuerpo.usuario.debeCambiarPassword, true);

    // Sus sesiones anteriores quedaron cerradas
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookiePropia.valor })).estado, 401);
    // Y el access token anterior, aunque no venció, ya ve el cambio obligatorio
    const me = await pedir(base, 'GET', '/api/auth/me', { token: tokenPropio });
    assert.equal(me.cuerpo.usuario.debeCambiarPassword, true);
  });

  test('blanquear devuelve contraseñas distintas cada vez', async () => {
    const { u } = await usuarioConSesion();
    const a = await accion(u.id, 'blanquear-password');
    const b = await accion(u.id, 'blanquear-password');
    assert.notEqual(a.cuerpo.passwordTemporal, b.cuerpo.passwordTemporal);
  });

  test('un id inexistente responde 404 y uno mal formado 400', async () => {
    for (const a of ['desactivar', 'reactivar', 'blanquear-password']) {
      assert.equal((await accion(99999, a)).estado, 404, a);
      assert.equal((await accion('abc', a)).estado, 400, a);
      assert.equal((await accion(-3, a)).estado, 400, a);
      assert.equal((await accion('1;DROP', a)).estado, 400, a);
    }
  });
});

describe('generarPasswordTemporal', () => {
  test('genera 12 caracteres sin los ambiguos (0, O, 1, l, I) y no se repite', () => {
    const vistas = new Set();
    for (let i = 0; i < 200; i++) {
      const p = generarPasswordTemporal();
      assert.match(p, /^[abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/);
      vistas.add(p);
    }
    assert.equal(vistas.size, 200);
  });
});
