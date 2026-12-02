// Sprint 2: login, refresh con rotación, logout, middlewares y cambio de contraseña.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { config } from '../src/config/env.js';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { RefreshToken, Usuario } from '../src/models/index.js';
import { crearAuthRouter } from '../src/routes/auth.js';
import { autenticar, exigirPasswordVigente, exigirRol, protegido } from '../src/middlewares/autenticar.js';
import { errorHandler } from '../src/middlewares/errorHandler.js';
import { cookieDe, crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
beforeEach(limpiar);
after(async () => {
  servidor.close();
  await sequelize.close();
});

const login = (username = 'lorena', password = 'Clave1234') =>
  pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } });

// ---------------------------------------------------------------- 2.1 Login
describe('POST /api/auth/login', () => {
  test('con credenciales correctas devuelve access token, usuario y cookie httpOnly', async () => {
    await crearUsuario();
    const res = await login();
    assert.equal(res.estado, 200);
    assert.equal(res.cuerpo.usuario.username, 'lorena');
    assert.equal(res.cuerpo.usuario.rol, 'USUARIO');
    // Nunca sale el hash ni el refresh token en el cuerpo
    assert.ok(!JSON.stringify(res.cuerpo).includes('passwordHash'));
    assert.equal(res.cuerpo.refreshToken, undefined);

    const payload = jwt.verify(res.cuerpo.accessToken, config.auth.jwtSecreto);
    assert.equal(payload.sub, '1');
    assert.ok(payload.exp - payload.iat <= 15 * 60);

    const cookie = cookieDe(res);
    assert.ok(cookie.valor.length >= 40);
    const attrs = cookie.atributos.join(';').toLowerCase();
    assert.match(attrs, /httponly/);
    assert.match(attrs, /samesite=strict/);
    assert.match(attrs, /path=\/api\/auth/);
    // Cookie de sesión: sin vencimiento propio, el navegador la borra al cerrarse
    assert.doesNotMatch(attrs, /max-age|expires/);
  });

  test('en la base se guarda el hash del refresh token, no el token', async () => {
    await crearUsuario();
    const cookie = cookieDe(await login());
    const filas = await RefreshToken.findAll();
    assert.equal(filas.length, 1);
    assert.notEqual(filas[0].tokenHash, cookie.valor);
    assert.equal(filas[0].tokenHash.length, 64);
  });

  test('usuario inexistente, inactivo y contraseña mala dan el mismo error', async () => {
    await crearUsuario();
    await crearUsuario({ username: 'baja', activo: false });
    const casos = [await login('lorena', 'mala'), await login('nadie', 'Clave1234'), await login('baja', 'Clave1234')];
    for (const r of casos) {
      assert.equal(r.estado, 401);
      assert.equal(r.cuerpo.error, 'Usuario o contraseña incorrectos');
      assert.equal(r.cuerpo.codigo, 'CREDENCIALES_INVALIDAS');
    }
  });

  test('el username no distingue mayúsculas', async () => {
    await crearUsuario();
    assert.equal((await login('LORENA')).estado, 200);
  });

  test('sin campos o con tipos incorrectos responde 400 con el detalle', async () => {
    const r1 = await pedir(base, 'POST', '/api/auth/login', { cuerpo: {} });
    assert.equal(r1.estado, 400);
    assert.equal(r1.cuerpo.detalles.length, 2);
    const r2 = await pedir(base, 'POST', '/api/auth/login', { cuerpo: { username: { $ne: 1 }, password: 'x' } });
    assert.equal(r2.estado, 400);
  });

  test('tras N intentos fallidos responde 429; los exitosos no cuentan', async () => {
    await crearUsuario();
    const app = express();
    app.use(express.json());
    app.use('/api/auth', crearAuthRouter({ loginMaxFallos: 3 }));
    app.use(errorHandler);
    const aparte = levantar(app);
    try {
      // Tres logins buenos no gastan el cupo
      for (let i = 0; i < 3; i++) {
        assert.equal((await pedir(aparte.base, 'POST', '/api/auth/login',
          { cuerpo: { username: 'lorena', password: 'Clave1234' } })).estado, 200);
      }
      for (let i = 0; i < 3; i++) {
        assert.equal((await pedir(aparte.base, 'POST', '/api/auth/login',
          { cuerpo: { username: 'lorena', password: 'mala' } })).estado, 401);
      }
      const bloqueado = await pedir(aparte.base, 'POST', '/api/auth/login',
        { cuerpo: { username: 'lorena', password: 'mala' } });
      assert.equal(bloqueado.estado, 429);
      assert.equal(bloqueado.cuerpo.codigo, 'DEMASIADOS_INTENTOS');
    } finally {
      aparte.servidor.close();
    }
  });
});

// ------------------------------------------------- 2.2 Refresh con rotación y logout
describe('POST /api/auth/refresh y /logout', () => {
  test('renueva: nuevo access token, nueva cookie, y el token usado queda revocado y enlazado', async () => {
    await crearUsuario();
    const c1 = cookieDe(await login());
    const res = await pedir(base, 'POST', '/api/auth/refresh', { cookie: c1.valor });
    assert.equal(res.estado, 200);
    assert.ok(res.cuerpo.accessToken);
    const c2 = cookieDe(res);
    assert.notEqual(c2.valor, c1.valor);
    // La cookie renovada también es de sesión (si no, la renovación volvería a hacerla persistente)
    assert.doesNotMatch(c2.atributos.join(';').toLowerCase(), /max-age|expires/);

    const filas = await RefreshToken.findAll({ order: [['expiresAt', 'ASC']] });
    assert.equal(filas.length, 2);
    const viejo = filas.find((f) => f.revokedAt);
    const nuevo = filas.find((f) => !f.revokedAt);
    assert.equal(viejo.replacedBy, nuevo.id);
  });

  test('el token nuevo también sirve para renovar (cadena de rotaciones)', async () => {
    await crearUsuario();
    let cookie = cookieDe(await login());
    for (let i = 0; i < 3; i++) {
      const res = await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookie.valor });
      assert.equal(res.estado, 200);
      cookie = cookieDe(res);
    }
  });

  test('reutilizar un token ya rotado es rechazado y cierra TODAS las sesiones del usuario', async () => {
    await crearUsuario();
    const viejo = cookieDe(await login());
    const rotado = await pedir(base, 'POST', '/api/auth/refresh', { cookie: viejo.valor });
    const vigente = cookieDe(rotado);

    // Alguien presenta de nuevo el token viejo (posible robo)
    const reuso = await pedir(base, 'POST', '/api/auth/refresh', { cookie: viejo.valor });
    assert.equal(reuso.estado, 401);
    assert.equal(reuso.cuerpo.codigo, 'REFRESH_INVALIDO');

    // El token que estaba vigente también quedó revocado
    const trasReuso = await pedir(base, 'POST', '/api/auth/refresh', { cookie: vigente.valor });
    assert.equal(trasReuso.estado, 401);
    assert.equal(await RefreshToken.count({ where: { revokedAt: null } }), 0);
  });

  test('sin cookie, con cookie inventada o vencida responde 401', async () => {
    const usuario = await crearUsuario();
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh')).estado, 401);
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: 'inventada' })).estado, 401);

    const cookie = cookieDe(await login());
    await RefreshToken.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { usuarioId: usuario.id } });
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookie.valor })).estado, 401);
  });

  test('un usuario desactivado no puede renovar', async () => {
    const usuario = await crearUsuario();
    const cookie = cookieDe(await login());
    await usuario.update({ activo: false });
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookie.valor })).estado, 401);
  });

  test('dos sesiones del mismo usuario (celular y PC) son independientes', async () => {
    await crearUsuario();
    const celular = cookieDe(await login());
    const pc = cookieDe(await login());
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: celular.valor })).estado, 200);
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: pc.valor })).estado, 200);
  });

  test('logout revoca el token, borra la cookie y después no se puede renovar', async () => {
    await crearUsuario();
    const cookie = cookieDe(await login());
    const res = await pedir(base, 'POST', '/api/auth/logout', { cookie: cookie.valor });
    assert.equal(res.estado, 204);
    assert.equal(cookieDe(res).valor, ''); // cookie vaciada
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookie.valor })).estado, 401);
  });

  test('logout sin sesión responde 204 igual', async () => {
    assert.equal((await pedir(base, 'POST', '/api/auth/logout')).estado, 204);
  });
});

// --------------------------------------- 2.3 Middlewares y cambio de contraseña
describe('middlewares de acceso', () => {
  let aparte;

  before(() => {
    // App mínima con rutas de prueba que usan los middlewares reales
    const app = express();
    app.get('/solo-sesion', autenticar, (req, res) => res.json({ ok: true }));
    app.get('/datos', protegido, (req, res) => res.json({ usuario: req.usuario.username }));
    app.get('/admin', autenticar, exigirPasswordVigente, exigirRol('ADMIN'), (req, res) => res.json({ ok: true }));
    app.use(errorHandler);
    aparte = levantar(app);
  });
  after(() => aparte.servidor.close());

  const tokenDe = async (datos) => {
    await crearUsuario(datos);
    const r = await login(datos?.username ?? 'lorena', datos?.password ?? 'Clave1234');
    return r.cuerpo.accessToken;
  };

  test('sin token o con token roto responde 401 TOKEN_INVALIDO', async () => {
    const sin = await pedir(aparte.base, 'GET', '/datos');
    assert.equal(sin.estado, 401);
    assert.equal(sin.cuerpo.codigo, 'TOKEN_INVALIDO');
    const roto = await pedir(aparte.base, 'GET', '/datos', { token: 'abc.def.ghi' });
    assert.equal(roto.cuerpo.codigo, 'TOKEN_INVALIDO');
  });

  test('un token vencido responde 401 TOKEN_EXPIRADO (el frontend renueva con eso)', async () => {
    const usuario = await crearUsuario();
    const vencido = jwt.sign({}, config.auth.jwtSecreto,
      { subject: String(usuario.id), expiresIn: -10, algorithm: 'HS256' });
    const res = await pedir(aparte.base, 'GET', '/datos', { token: vencido });
    assert.equal(res.estado, 401);
    assert.equal(res.cuerpo.codigo, 'TOKEN_EXPIRADO');
  });

  test('un token firmado con otro secreto o sin firma es rechazado', async () => {
    const usuario = await crearUsuario();
    const ajeno = jwt.sign({}, 'otro-secreto-distinto-de-32-caracteres!!', { subject: String(usuario.id) });
    assert.equal((await pedir(aparte.base, 'GET', '/datos', { token: ajeno })).estado, 401);
    const sinFirma = jwt.sign({}, '', { subject: String(usuario.id), algorithm: 'none' });
    assert.equal((await pedir(aparte.base, 'GET', '/datos', { token: sinFirma })).estado, 401);
  });

  test('un usuario desactivado pierde el acceso aunque su token no haya vencido', async () => {
    const token = await tokenDe();
    assert.equal((await pedir(aparte.base, 'GET', '/datos', { token })).estado, 200);
    await Usuario.update({ activo: false }, { where: { username: 'lorena' } });
    assert.equal((await pedir(aparte.base, 'GET', '/datos', { token })).estado, 401);
  });

  test('mientras deba cambiar la contraseña, las rutas de datos responden 403', async () => {
    const token = await tokenDe({ debeCambiarPassword: true });
    const datos = await pedir(aparte.base, 'GET', '/datos', { token });
    assert.equal(datos.estado, 403);
    assert.equal(datos.cuerpo.codigo, 'PASSWORD_CAMBIO_REQUERIDO');
    // Pero con solo `autenticar` (como /me y cambiar-password) sí pasa
    assert.equal((await pedir(aparte.base, 'GET', '/solo-sesion', { token })).estado, 200);
  });

  test('exigirRol: el ADMIN pasa y el USUARIO común recibe 403', async () => {
    const tokenAdmin = await tokenDe({ username: 'erich', rol: 'ADMIN' });
    const tokenComun = await tokenDe({ username: 'lucia' });
    assert.equal((await pedir(aparte.base, 'GET', '/admin', { token: tokenAdmin })).estado, 200);
    const res = await pedir(aparte.base, 'GET', '/admin', { token: tokenComun });
    assert.equal(res.estado, 403);
    assert.equal(res.cuerpo.codigo, 'PROHIBIDO');
  });

  test('un ADMIN que debe cambiar la contraseña tampoco entra a rutas de admin', async () => {
    const token = await tokenDe({ username: 'erich', rol: 'ADMIN', debeCambiarPassword: true });
    assert.equal((await pedir(aparte.base, 'GET', '/admin', { token })).estado, 403);
  });
});

describe('POST /api/auth/cambiar-password y GET /api/auth/me', () => {
  const cambiar = (token, cuerpo) => pedir(base, 'POST', '/api/auth/cambiar-password', { token, cuerpo });

  test('GET /me devuelve el usuario de la sesión, incluso si debe cambiar la contraseña', async () => {
    await crearUsuario({ debeCambiarPassword: true });
    const { cuerpo } = await login();
    const me = await pedir(base, 'GET', '/api/auth/me', { token: cuerpo.accessToken });
    assert.equal(me.estado, 200);
    assert.equal(me.cuerpo.usuario.debeCambiarPassword, true);
    assert.equal((await pedir(base, 'GET', '/api/auth/me')).estado, 401);
  });

  test('con la contraseña temporal permite cambiarla; el flag se apaga y la sesión sigue activa', async () => {
    await crearUsuario({ debeCambiarPassword: true, password: 'Temporal123' });
    const sesion = await login('lorena', 'Temporal123');
    const res = await cambiar(sesion.cuerpo.accessToken,
      { passwordActual: 'Temporal123', passwordNueva: 'NuevaClave456' });
    assert.equal(res.estado, 200);
    assert.equal(res.cuerpo.usuario.debeCambiarPassword, false);

    // La respuesta trae una sesión nueva, que ya pasa por rutas de datos y por /me
    const me = await pedir(base, 'GET', '/api/auth/me', { token: res.cuerpo.accessToken });
    assert.equal(me.cuerpo.usuario.debeCambiarPassword, false);
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: cookieDe(res).valor })).estado, 200);

    // Contraseña vieja ya no sirve; la nueva sí; en la base está hasheada
    assert.equal((await login('lorena', 'Temporal123')).estado, 401);
    assert.equal((await login('lorena', 'NuevaClave456')).estado, 200);
    const u = await Usuario.scope('conPassword').findOne({ where: { username: 'lorena' } });
    assert.ok(await bcrypt.compare('NuevaClave456', u.passwordHash));
  });

  test('cambiar la contraseña cierra las otras sesiones del usuario', async () => {
    await crearUsuario();
    const otraSesion = cookieDe(await login());
    const actual = await login();
    await cambiar(actual.cuerpo.accessToken, { passwordActual: 'Clave1234', passwordNueva: 'NuevaClave456' });
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: otraSesion.valor })).estado, 401);
  });

  test('rechaza: contraseña actual incorrecta, nueva corta, nueva larga (>72), nueva igual a la actual', async () => {
    await crearUsuario();
    const { accessToken } = (await login()).cuerpo;

    const mala = await cambiar(accessToken, { passwordActual: 'equivocada', passwordNueva: 'NuevaClave456' });
    assert.equal(mala.estado, 400); // 400 y no 401: el frontend no debe intentar renovar la sesión

    const corta = await cambiar(accessToken, { passwordActual: 'Clave1234', passwordNueva: 'corta' });
    assert.equal(corta.estado, 400);

    const larga = await cambiar(accessToken, { passwordActual: 'Clave1234', passwordNueva: 'a'.repeat(73) });
    assert.equal(larga.estado, 400);

    const igual = await cambiar(accessToken, { passwordActual: 'Clave1234', passwordNueva: 'Clave1234' });
    assert.equal(igual.estado, 400);

    // Ninguna modificó la contraseña
    assert.equal((await login('lorena', 'Clave1234')).estado, 200);
  });

  test('sin sesión responde 401', async () => {
    const res = await cambiar(undefined, { passwordActual: 'x', passwordNueva: 'NuevaClave456' });
    assert.equal(res.estado, 401);
  });
});
