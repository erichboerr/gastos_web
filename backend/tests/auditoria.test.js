// Auditoría — eventos reales de la API: qué queda en el log y, sobre todo, qué NO queda (contraseñas ni tokens).
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { crearApp } from '../src/app.js';
import { reset } from '../src/db/migrar.js';
import { sequelize } from '../src/db/sequelize.js';
import { destino } from '../src/utils/auditoria.js';
import { cookieDe, crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
const original = destino.escribir;
let lineas;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await sequelize.close();
});
beforeEach(async () => {
  await limpiar();
  lineas = [];
  destino.escribir = (l) => lineas.push(l);
});
afterEach(() => { destino.escribir = original; });

const login = (username, password) => pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } });
const eventos = (nombre) => lineas.filter((l) => l.startsWith(`AUDITORIA ${nombre} `) || l === `AUDITORIA ${nombre}`);

describe('inicio de sesión', () => {
  test('un login correcto registra usuario e IP, sin contraseña ni tokens', async () => {
    const u = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const res = await login('lorena', 'ClaveLorena1');
    assert.equal(res.estado, 200);
    const [linea] = eventos('LOGIN_OK');
    assert.ok(linea.includes(`usuarioId=${u.id}`) && linea.includes('username=lorena') && linea.includes('ip='));
    assert.ok(!linea.includes('ClaveLorena1') && !linea.includes(res.cuerpo.accessToken));
  });

  test('un login fallido registra el motivo (solo en el log: al cliente no se le dice)', async () => {
    await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    await crearUsuario({ username: 'inactivo', password: 'Clave1234', activo: false });

    assert.equal((await login('lorena', 'mala')).estado, 401);
    assert.equal((await login('inactivo', 'Clave1234')).estado, 401);
    assert.equal((await login('fantasma', 'x')).estado, 401);

    const fallidos = eventos('LOGIN_FALLIDO');
    assert.equal(fallidos.length, 3);
    assert.ok(fallidos[0].includes('motivo=clave_incorrecta') && fallidos[0].includes('username=lorena'));
    assert.ok(fallidos[1].includes('motivo=usuario_inactivo'));
    assert.ok(fallidos[2].includes('motivo=usuario_inexistente'));
    assert.ok(!fallidos.some((l) => l.includes('mala')));
  });

  test('si el usuario no existe NO se registra lo que se escribió (podría ser una contraseña pegada por error)', async () => {
    await login('MiClaveSecreta123', 'otra');
    const [linea] = eventos('LOGIN_FALLIDO');
    assert.ok(linea.includes('username=desconocido'));
    assert.ok(!linea.includes('MiClaveSecreta123'));
  });

  test('reutilizar un refresh token ya rotado deja el evento de cierre de todas las sesiones', async () => {
    const u = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const viejo = cookieDe(await login('lorena', 'ClaveLorena1'));
    await pedir(base, 'POST', '/api/auth/refresh', { cookie: viejo.valor });
    assert.equal(eventos('SESIONES_CERRADAS_POR_REUTILIZACION').length, 0);
    assert.equal((await pedir(base, 'POST', '/api/auth/refresh', { cookie: viejo.valor })).estado, 401);
    const [linea] = eventos('SESIONES_CERRADAS_POR_REUTILIZACION');
    assert.ok(linea.includes(`usuarioId=${u.id}`));
    assert.ok(!linea.includes(viejo.valor));
  });

  test('cambiar la contraseña queda registrado sin las contraseñas', async () => {
    await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const token = (await login('lorena', 'ClaveLorena1')).cuerpo.accessToken;
    const res = await pedir(base, 'POST', '/api/auth/cambiar-password', {
      token, cuerpo: { passwordActual: 'ClaveLorena1', passwordNueva: 'ClaveNueva99' },
    });
    assert.equal(res.estado, 200);
    const [linea] = eventos('PASSWORD_CAMBIADA');
    assert.ok(linea.includes('username=lorena'));
    assert.ok(!lineas.some((l) => l.includes('ClaveNueva99') || l.includes('ClaveLorena1')));
  });
});

describe('administración de usuarios', () => {
  test('alta, desactivación, reactivación y blanqueo registran quién y sobre quién, nunca la contraseña temporal', async () => {
    const admin = await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
    const token = (await login('erich', 'ClaveAdmin1')).cuerpo.accessToken;

    const alta = await pedir(base, 'POST', '/api/usuarios', { token, cuerpo: { username: 'lorena', nombre: 'Lorena' } });
    assert.equal(alta.estado, 201);
    const id = alta.cuerpo.usuario.id;
    await pedir(base, 'POST', `/api/usuarios/${id}/desactivar`, { token });
    await pedir(base, 'POST', `/api/usuarios/${id}/reactivar`, { token });
    const blanqueo = await pedir(base, 'POST', `/api/usuarios/${id}/blanquear-password`, { token });
    assert.equal(blanqueo.estado, 200);

    for (const evento of ['USUARIO_CREADO', 'USUARIO_DESACTIVADO', 'USUARIO_REACTIVADO', 'PASSWORD_BLANQUEADA']) {
      const [linea] = eventos(evento);
      assert.ok(linea, evento);
      assert.ok(linea.includes(`actorId=${admin.id}`) && linea.includes(`usuarioId=${id}`) && linea.includes('username=lorena'), linea);
    }
    assert.ok(!lineas.some((l) => l.includes(alta.cuerpo.passwordTemporal) || l.includes(blanqueo.cuerpo.passwordTemporal)));
  });

  test('una acción rechazada no deja evento (ej.: un usuario común no puede crear usuarios)', async () => {
    await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
    const token = (await login('lorena', 'ClaveLorena1')).cuerpo.accessToken;
    const res = await pedir(base, 'POST', '/api/usuarios', { token, cuerpo: { username: 'otro', nombre: 'Otro' } });
    assert.equal(res.estado, 403);
    assert.equal(eventos('USUARIO_CREADO').length, 0);
  });
});
