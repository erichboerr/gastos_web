// Sprint 21 (21.1): caja de ahorro — cajas, movimientos (entradas y salidas), saldo, aislamiento por usuario
// y control de saldo no negativo (incluida la carrera entre pedidos simultáneos).
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { CajaAhorro, MovimientoCaja } from '../src/models/index.js';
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

// Atajos: crean una caja, un movimiento o piden el listado del mes
const altaCaja = (nombre = 'banco nación', token = tokenLorena) =>
  pedir(base, 'POST', '/api/cajas', { token, cuerpo: { nombre } });
const alta = (cajaId, extra = {}, token = tokenLorena) =>
  pedir(base, 'POST', `/api/cajas/${cajaId}/movimientos`, {
    token, cuerpo: { sentido: 'ENTRADA', fecha: '2026-12-05', monto: 1000, ...extra },
  });
const mes = (cajaId, m = '2026-12', token = tokenLorena) =>
  pedir(base, 'GET', `/api/cajas/${cajaId}/movimientos?mes=${m}`, { token });
const saldoDe = async (cajaId, token = tokenLorena) =>
  (await pedir(base, 'GET', `/api/cajas/${cajaId}`, { token })).cuerpo.caja.saldo;

describe('cajas: alta, edición y baja', () => {
  test('crea la caja con el nombre normalizado y saldo 0.00', async () => {
    const r = await altaCaja('  banco   nación ');
    assert.equal(r.estado, 201);
    assert.deepEqual(r.cuerpo.caja, { id: r.cuerpo.caja.id, nombre: 'BANCO NACIÓN', habilitado: true, saldo: '0.00' });
    assert.equal((await altaCaja('', tokenLorena)).estado, 400);
    assert.equal((await altaCaja('x', null)).estado, 401);
  });

  test('el nombre es único por usuario; otro usuario puede repetirlo', async () => {
    await altaCaja('Ahorro');
    const repetida = await altaCaja('ahorro');
    assert.equal(repetida.estado, 409);
    assert.equal(repetida.cuerpo.codigo, 'CAJA_EXISTENTE');
    assert.equal((await altaCaja('Ahorro', tokenErich)).estado, 201);
  });

  test('renombrar; el nombre repetido es 409', async () => {
    const id = (await altaCaja('Ahorro')).cuerpo.caja.id;
    await altaCaja('Viaje');
    const r = await pedir(base, 'PATCH', `/api/cajas/${id}`, { token: tokenLorena, cuerpo: { nombre: 'vacaciones' } });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.caja.nombre, 'VACACIONES');
    assert.equal((await pedir(base, 'PATCH', `/api/cajas/${id}`, { token: tokenLorena, cuerpo: { nombre: 'viaje' } })).estado, 409);
    assert.equal((await pedir(base, 'PATCH', `/api/cajas/${id}`, { token: tokenLorena, cuerpo: {} })).estado, 400);
  });

  test('baja con saldo cero, reactivación idempotentes; con saldo la baja es 409', async () => {
    const id = (await altaCaja()).cuerpo.caja.id;
    await alta(id, { monto: 100 });
    const conSaldo = await pedir(base, 'POST', `/api/cajas/${id}/baja`, { token: tokenLorena });
    assert.equal(conSaldo.estado, 409);
    assert.equal(conSaldo.cuerpo.codigo, 'CAJA_CON_SALDO');

    await alta(id, { sentido: 'SALIDA', monto: 100 });
    for (let i = 0; i < 2; i += 1) { // idempotente
      const baja = await pedir(base, 'POST', `/api/cajas/${id}/baja`, { token: tokenLorena });
      assert.equal(baja.estado, 200);
      assert.equal(baja.cuerpo.caja.habilitado, false);
    }
    const reactivada = await pedir(base, 'POST', `/api/cajas/${id}/reactivar`, { token: tokenLorena });
    assert.equal(reactivada.cuerpo.caja.habilitado, true);
  });

  test('una caja de baja no se lista salvo con incluirBajas, y su nombre repetido avisa que está de baja', async () => {
    const id = (await altaCaja('Vieja')).cuerpo.caja.id;
    await pedir(base, 'POST', `/api/cajas/${id}/baja`, { token: tokenLorena });
    await altaCaja('Nueva');
    const normal = await pedir(base, 'GET', '/api/cajas', { token: tokenLorena });
    assert.deepEqual(normal.cuerpo.cajas.map((c) => c.nombre), ['NUEVA']);
    const todas = await pedir(base, 'GET', '/api/cajas?incluirBajas=true', { token: tokenLorena });
    assert.deepEqual(todas.cuerpo.cajas.map((c) => c.nombre), ['NUEVA', 'VIEJA']);
    const repetida = await altaCaja('vieja');
    assert.equal(repetida.estado, 409);
    assert.equal(repetida.cuerpo.codigo, 'CAJA_DE_BAJA');
  });
});

describe('movimientos: alta, edición y borrado', () => {
  test('crea una entrada con concepto por defecto, nota nula y monto con 2 decimales', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const r = await alta(cajaId, { monto: '1500.5' });
    assert.equal(r.estado, 201);
    assert.deepEqual(r.cuerpo.movimiento, {
      id: r.cuerpo.movimiento.id, sentido: 'ENTRADA', fecha: '2026-12-05', concepto: 'DEPÓSITO', monto: '1500.50', nota: null,
    });
  });

  test('una salida lleva el concepto RETIRO por defecto y guarda en qué se usó (nota)', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { monto: 1000 });
    const r = await alta(cajaId, { sentido: 'SALIDA', monto: 250, nota: '  arreglo del auto ' });
    assert.equal(r.estado, 201);
    assert.equal(r.cuerpo.movimiento.concepto, 'RETIRO');
    assert.equal(r.cuerpo.movimiento.nota, 'arreglo del auto');
    // Concepto propio normalizado y nota vacía = sin nota
    const otra = await alta(cajaId, { sentido: 'SALIDA', monto: 10, concepto: '  pago   luz ', nota: '' });
    assert.equal(otra.cuerpo.movimiento.concepto, 'PAGO LUZ');
    assert.equal(otra.cuerpo.movimiento.nota, null);
  });

  test('validaciones: sentido, monto positivo, fecha real, nota larga, concepto vacío', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const malos = [
      { sentido: 'OTRO' }, { sentido: undefined }, { monto: 0 }, { monto: -5 }, { monto: '1.005' },
      { fecha: '2026-02-30' }, { fecha: undefined }, { nota: 'x'.repeat(256) }, { concepto: '' },
    ];
    for (const extra of malos) {
      assert.equal((await alta(cajaId, extra)).estado, 400, JSON.stringify(extra));
    }
    assert.equal((await alta(cajaId, {}, null)).estado, 401);
    assert.equal(await MovimientoCaja.count(), 0);
  });

  test('editar fecha, concepto, monto y nota; sin campos es 400', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const id = (await alta(cajaId)).cuerpo.movimiento.id;
    const r = await pedir(base, 'PATCH', `/api/cajas/${cajaId}/movimientos/${id}`, {
      token: tokenLorena, cuerpo: { concepto: 'intereses', monto: '1200', fecha: '2026-12-20', nota: 'plazo fijo' },
    });
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo.movimiento,
      { id, sentido: 'ENTRADA', fecha: '2026-12-20', concepto: 'INTERESES', monto: '1200.00', nota: 'plazo fijo' });
    // La nota se puede quitar con null
    const sinNota = await pedir(base, 'PATCH', `/api/cajas/${cajaId}/movimientos/${id}`, { token: tokenLorena, cuerpo: { nota: null } });
    assert.equal(sinNota.cuerpo.movimiento.nota, null);
    assert.equal((await pedir(base, 'PATCH', `/api/cajas/${cajaId}/movimientos/${id}`, { token: tokenLorena, cuerpo: {} })).estado, 400);
  });

  test('borrar elimina el movimiento y el saldo se recalcula', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const id = (await alta(cajaId, { monto: 300 })).cuerpo.movimiento.id;
    assert.equal(await saldoDe(cajaId), '300.00');
    assert.equal((await pedir(base, 'DELETE', `/api/cajas/${cajaId}/movimientos/${id}`, { token: tokenLorena })).estado, 204);
    assert.equal(await saldoDe(cajaId), '0.00');
    assert.equal((await pedir(base, 'DELETE', `/api/cajas/${cajaId}/movimientos/${id}`, { token: tokenLorena })).estado, 404);
  });

  test('un movimiento no se alcanza por la caja equivocada (aunque las dos sean del usuario)', async () => {
    const caja1 = (await altaCaja('Una')).cuerpo.caja.id;
    const caja2 = (await altaCaja('Dos')).cuerpo.caja.id;
    const id = (await alta(caja1)).cuerpo.movimiento.id;
    assert.equal((await pedir(base, 'GET', `/api/cajas/${caja2}/movimientos/${id}`, { token: tokenLorena })).estado, 404);
    assert.equal((await pedir(base, 'GET', `/api/cajas/${caja1}/movimientos/${id}`, { token: tokenLorena })).estado, 200);
  });
});

describe('saldo no negativo', () => {
  test('un retiro mayor al saldo es 409 SALDO_INSUFICIENTE y no guarda nada', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { monto: 100 });
    const r = await alta(cajaId, { sentido: 'SALIDA', monto: '100.01' });
    assert.equal(r.estado, 409);
    assert.equal(r.cuerpo.codigo, 'SALDO_INSUFICIENTE');
    assert.equal(await MovimientoCaja.count(), 1);
    // Retirar todo el saldo exacto sí se puede
    assert.equal((await alta(cajaId, { sentido: 'SALIDA', monto: 100 })).estado, 201);
    assert.equal(await saldoDe(cajaId), '0.00');
  });

  test('borrar una entrada o achicarla que deje el saldo negativo es 409', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const entrada = (await alta(cajaId, { monto: 500 })).cuerpo.movimiento.id;
    await alta(cajaId, { sentido: 'SALIDA', monto: 400 });
    const ruta = `/api/cajas/${cajaId}/movimientos/${entrada}`;
    assert.equal((await pedir(base, 'DELETE', ruta, { token: tokenLorena })).cuerpo.codigo, 'SALDO_INSUFICIENTE');
    assert.equal((await pedir(base, 'PATCH', ruta, { token: tokenLorena, cuerpo: { monto: 300 } })).estado, 409);
    assert.equal((await pedir(base, 'PATCH', ruta, { token: tokenLorena, cuerpo: { sentido: 'SALIDA' } })).estado, 409);
    // Achicarla hasta cubrir lo retirado sí se puede
    assert.equal((await pedir(base, 'PATCH', ruta, { token: tokenLorena, cuerpo: { monto: 400 } })).estado, 200);
    assert.equal(await saldoDe(cajaId), '0.00');
  });

  test('agrandar un retiro más allá del saldo es 409; agrandarlo dentro del saldo no', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { monto: 500 });
    const retiro = (await alta(cajaId, { sentido: 'SALIDA', monto: 100 })).cuerpo.movimiento.id;
    const ruta = `/api/cajas/${cajaId}/movimientos/${retiro}`;
    assert.equal((await pedir(base, 'PATCH', ruta, { token: tokenLorena, cuerpo: { monto: 501 } })).estado, 409);
    assert.equal((await pedir(base, 'PATCH', ruta, { token: tokenLorena, cuerpo: { monto: 500 } })).estado, 200);
    assert.equal(await saldoDe(cajaId), '0.00');
  });

  test('pedidos simultáneos: dos retiros de 60 sobre un saldo de 100, solo uno entra', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { monto: 100 });
    const resultados = await Promise.all(
      Array.from({ length: 4 }, () => alta(cajaId, { sentido: 'SALIDA', monto: 60 })));
    assert.deepEqual(resultados.map((r) => r.estado).sort(), [201, 409, 409, 409]);
    assert.equal(await saldoDe(cajaId), '40.00');
  });
});

describe('caja de baja', () => {
  test('es de solo lectura: crear, editar y borrar movimientos es 409 CAJA_DE_BAJA, pero se puede consultar', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const id = (await alta(cajaId, { monto: 50 })).cuerpo.movimiento.id;
    await alta(cajaId, { sentido: 'SALIDA', monto: 50 });
    await pedir(base, 'POST', `/api/cajas/${cajaId}/baja`, { token: tokenLorena });

    const nuevo = await alta(cajaId);
    assert.equal(nuevo.estado, 409);
    assert.equal(nuevo.cuerpo.codigo, 'CAJA_DE_BAJA');
    const ruta = `/api/cajas/${cajaId}/movimientos/${id}`;
    assert.equal((await pedir(base, 'PATCH', ruta, { token: tokenLorena, cuerpo: { nota: 'x' } })).cuerpo.codigo, 'CAJA_DE_BAJA');
    assert.equal((await pedir(base, 'DELETE', ruta, { token: tokenLorena })).cuerpo.codigo, 'CAJA_DE_BAJA');
    assert.equal((await mes(cajaId)).estado, 200);
  });
});

describe('aislamiento', () => {
  test('una caja ajena es 404 en todas las rutas (también para el ADMIN)', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    const movId = (await alta(cajaId, { monto: 100 })).cuerpo.movimiento.id;
    const ajena = [
      ['GET', `/api/cajas/${cajaId}`], ['PATCH', `/api/cajas/${cajaId}`, { nombre: 'x' }],
      ['POST', `/api/cajas/${cajaId}/baja`], ['POST', `/api/cajas/${cajaId}/reactivar`],
      ['GET', `/api/cajas/${cajaId}/movimientos?mes=2026-12`],
      ['POST', `/api/cajas/${cajaId}/movimientos`, { sentido: 'ENTRADA', fecha: '2026-12-01', monto: 1 }],
      ['GET', `/api/cajas/${cajaId}/movimientos/${movId}`], ['PATCH', `/api/cajas/${cajaId}/movimientos/${movId}`, { monto: 1 }],
      ['DELETE', `/api/cajas/${cajaId}/movimientos/${movId}`],
    ];
    for (const [metodo, ruta, cuerpo] of ajena) {
      assert.equal((await pedir(base, metodo, ruta, { token: tokenErich, cuerpo })).estado, 404, `${metodo} ${ruta}`);
    }
    assert.equal(await MovimientoCaja.count(), 1);
    assert.equal(await CajaAhorro.count(), 1);
    assert.equal(await saldoDe(cajaId), '100.00');
  });

  test('el listado de cajas y los conceptos son solo del usuario', async () => {
    const lore = (await altaCaja('de lorena')).cuerpo.caja.id;
    const erich = (await altaCaja('de erich', tokenErich)).cuerpo.caja.id;
    await alta(lore, { monto: 10, concepto: 'sueldo lorena' });
    await alta(erich, { monto: 20, concepto: 'sueldo erich' }, tokenErich);
    const cajas = await pedir(base, 'GET', '/api/cajas', { token: tokenLorena });
    assert.deepEqual(cajas.cuerpo.cajas.map((c) => c.nombre), ['DE LORENA']);
    assert.equal(cajas.cuerpo.total, '10.00');
    const conceptos = await pedir(base, 'GET', '/api/cajas/conceptos', { token: tokenErich });
    assert.deepEqual(conceptos.cuerpo.conceptos, ['SUELDO ERICH']);
  });
});

describe('listado del mes y saldos', () => {
  test('saldo anterior, entradas, salidas y saldo final se arrastran mes a mes', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { fecha: '2026-11-10', monto: '1000.10', concepto: 'saldo inicial' });
    await alta(cajaId, { fecha: '2026-11-20', sentido: 'SALIDA', monto: '200.05' });
    await alta(cajaId, { fecha: '2026-12-01', monto: '500.20' });
    await alta(cajaId, { fecha: '2026-12-31', sentido: 'SALIDA', monto: '100.10', nota: 'luz' });
    await alta(cajaId, { fecha: '2027-01-02', monto: 50 });

    const dic = (await mes(cajaId, '2026-12')).cuerpo;
    assert.equal(dic.mes, '2026-12-01');
    assert.deepEqual(dic.caja, { id: cajaId, nombre: 'BANCO NACIÓN', habilitado: true });
    assert.equal(dic.saldoAnterior, '800.05');
    assert.equal(dic.entradas, '500.20');
    assert.equal(dic.salidas, '100.10');
    assert.equal(dic.saldoFinal, '1200.15');
    assert.equal(dic.saldoActual, '1250.15'); // incluye el movimiento de enero
    assert.deepEqual(dic.movimientos.map((m) => m.fecha), ['2026-12-01', '2026-12-31']);
    assert.equal(dic.movimientos[1].nota, 'luz');

    const nov = (await mes(cajaId, '2026-11')).cuerpo;
    assert.deepEqual([nov.saldoAnterior, nov.entradas, nov.salidas, nov.saldoFinal], ['0.00', '1000.10', '200.05', '800.05']);
  });

  test('mes vacío: todo en cero salvo el saldo anterior; mes faltante o inválido es 400', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { fecha: '2026-11-10', monto: 70 });
    const r = (await mes(cajaId, '2027-03')).cuerpo;
    assert.deepEqual(r.movimientos, []);
    assert.deepEqual([r.saldoAnterior, r.entradas, r.salidas, r.saldoFinal], ['70.00', '0.00', '0.00', '70.00']);
    assert.equal((await pedir(base, 'GET', `/api/cajas/${cajaId}/movimientos`, { token: tokenLorena })).estado, 400);
    assert.equal((await mes(cajaId, '2026-13')).estado, 400);
  });

  test('los movimientos del mismo día salen en orden de carga', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { monto: 100, concepto: 'uno' });
    await alta(cajaId, { sentido: 'SALIDA', monto: 10, concepto: 'dos' });
    await alta(cajaId, { monto: 5, concepto: 'tres' });
    assert.deepEqual((await mes(cajaId)).cuerpo.movimientos.map((m) => m.concepto), ['UNO', 'DOS', 'TRES']);
  });

  test('el total del listado de cajas suma los saldos en centavos', async () => {
    const a = (await altaCaja('A')).cuerpo.caja.id;
    const b = (await altaCaja('B')).cuerpo.caja.id;
    await alta(a, { monto: '0.10' });
    await alta(b, { monto: '0.20' });
    await alta(b, { sentido: 'SALIDA', monto: '0.05' });
    const r = await pedir(base, 'GET', '/api/cajas', { token: tokenLorena });
    assert.deepEqual(r.cuerpo.cajas.map((c) => [c.nombre, c.saldo]), [['A', '0.10'], ['B', '0.15']]);
    assert.equal(r.cuerpo.total, '0.25'); // 0.10 + 0.15 sin errores de punto flotante
  });
});

describe('conceptos sugeridos', () => {
  test('van del más usado al menos usado y se pueden filtrar por sentido', async () => {
    const cajaId = (await altaCaja()).cuerpo.caja.id;
    await alta(cajaId, { monto: 1000, concepto: 'depósito' });
    await alta(cajaId, { monto: 10, concepto: 'intereses' });
    await alta(cajaId, { monto: 10, concepto: 'intereses' });
    await alta(cajaId, { sentido: 'SALIDA', monto: 5, concepto: 'compra' });
    const todos = await pedir(base, 'GET', '/api/cajas/conceptos', { token: tokenLorena });
    assert.deepEqual(todos.cuerpo.conceptos, ['INTERESES', 'COMPRA', 'DEPÓSITO']);
    const salidas = await pedir(base, 'GET', '/api/cajas/conceptos?sentido=SALIDA', { token: tokenLorena });
    assert.deepEqual(salidas.cuerpo.conceptos, ['COMPRA']);
    assert.equal((await pedir(base, 'GET', '/api/cajas/conceptos?sentido=X', { token: tokenLorena })).estado, 400);
  });
});
