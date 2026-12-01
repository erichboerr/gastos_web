// Tarea 1.3: modelos Sequelize y semilla idempotente del ADMIN.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { crearAdminInicial } from '../src/scripts/seedAdmin.js';
import { Usuario, Egreso, Comercio, Categoria, Tarjeta, Cuota } from '../src/models/index.js';

before(() => reset());
after(() => sequelize.close());

const DATOS = { username: 'erich', nombre: 'Erich', passwordTemporal: 'Temporal123' };

test('crea el ADMIN con rol ADMIN, hash bcrypt y cambio de contraseña obligatorio', async () => {
  const { creado, usuario } = await crearAdminInicial(DATOS);
  assert.equal(creado, true);
  assert.equal(usuario.rol, 'ADMIN');
  assert.equal(usuario.debeCambiarPassword, true);

  const conHash = await Usuario.scope('conPassword').findByPk(usuario.id);
  assert.notEqual(conHash.passwordHash, DATOS.passwordTemporal);
  assert.ok(await bcrypt.compare(DATOS.passwordTemporal, conHash.passwordHash));
});

test('es idempotente: correrlo de nuevo no duplica ni cambia la contraseña', async () => {
  const antes = await Usuario.scope('conPassword').findOne({ where: { username: 'erich' } });
  const { creado } = await crearAdminInicial({ ...DATOS, passwordTemporal: 'Otra456' });
  assert.equal(creado, false);
  assert.equal(await Usuario.count(), 1);
  const despues = await Usuario.scope('conPassword').findOne({ where: { username: 'erich' } });
  assert.equal(despues.passwordHash, antes.passwordHash);
});

test('sin contraseña configurada genera una aleatoria', async () => {
  const { creado, passwordGenerada } = await crearAdminInicial(
    { username: 'admin2', nombre: 'Admin 2', passwordTemporal: '' });
  assert.equal(creado, true);
  assert.match(passwordGenerada, /^[0-9a-f]{32}$/);
});

test('el username no distingue mayúsculas (CITEXT)', async () => {
  const { creado } = await crearAdminInicial({ ...DATOS, username: 'ERICH' });
  assert.equal(creado, false);
});

test('por defecto el hash de la contraseña no se devuelve', async () => {
  const u = await Usuario.findOne({ where: { username: 'erich' } });
  assert.equal(u.passwordHash, undefined);
  assert.ok(!('passwordHash' in u.toJSON()));
});

test('los modelos leen un egreso de crédito con sus relaciones y el monto como texto exacto', async () => {
  const u = await Usuario.findOne({ where: { username: 'erich' } });
  const cat = await Categoria.create({ nombre: 'SUPERMERCADO' });
  const com = await Comercio.create({ nombre: 'COTO', categoriaId: cat.id });
  const tar = await Tarjeta.create({ usuarioId: u.id, nombre: 'VISA' });
  const eg = await Egreso.create({
    usuarioId: u.id, medio: 'CREDITO', tarjetaId: tar.id, comercioId: com.id,
    fecha: '2026-11-10', monto: '100.10', cuotas: 3, nota: 'CARNICERIA',
  });
  await Cuota.create({ egresoId: eg.id, nroCuota: 1, monto: '33.40' });

  const leido = await Egreso.findByPk(eg.id, { include: ['comercio', 'tarjeta', 'detalleCuotas'] });
  assert.equal(leido.monto, '100.10'); // string: sin float, sin perder centavos
  assert.equal(leido.comercio.nombre, 'COTO');
  assert.equal(leido.tarjeta.nombre, 'VISA');
  assert.equal(leido.detalleCuotas.length, 1);
});
