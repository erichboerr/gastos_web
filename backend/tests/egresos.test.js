// Sprint 7: egresos de crédito por la API — alta, edición, borrado, sin resumen y aislamiento.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Cuota, Egreso, Tarjeta } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenLorena;
let tokenErich;
let lorena;
let visa;
let comercio;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
// Se vacía al terminar: quedan cuotas negativas y revertir la migración 002 fallaría en el siguiente archivo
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
  const cat = await Categoria.create({ nombre: 'VARIOS' });
  comercio = await Comercio.create({ nombre: 'MERCADO LIBRE', categoriaId: cat.id });
});

const resumen = (cierre, venc, mes, tarjetaId = visa.id) =>
  pedir(base, 'POST', '/api/resumenes', {
    token: tokenLorena, cuerpo: { tarjetaId, fechaCierre: cierre, fechaVencimiento: venc, ...(mes ? { mes } : {}) },
  });

const alta = (extra = {}, token = tokenLorena) =>
  pedir(base, 'POST', '/api/egresos', {
    token,
    cuerpo: { medio: 'CREDITO', tarjetaId: visa.id, comercioId: comercio.id, fecha: '2026-05-10', monto: 100, ...extra },
  });

const meses = (egreso) => egreso.cuotasDetalle.map((c) => c.resumen?.mes.slice(0, 7) ?? null);

describe('alta (POST /api/egresos)', () => {
  test('crea el egreso con sus cuotas imputadas', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const r = await alta({ monto: '100.00', cuotas: 2, nota: 'ventilador' });
    assert.equal(r.estado, 201);
    const e = r.cuerpo.egreso;
    assert.equal(e.monto, '100.00');
    assert.equal(e.nota, 'ventilador');
    assert.deepEqual(e.cuotasDetalle.map((c) => c.monto), ['50.00', '50.00']);
    assert.deepEqual(meses(e), ['2026-05', '2026-06']);
    assert.equal(e.sinResumen, false);
    assert.equal(e.tarjeta.nombre, 'VISA');
    assert.equal(e.comercio.nombre, 'MERCADO LIBRE');
  });

  test('el residuo va a la primera cuota', async () => {
    const r = await alta({ monto: '100.00', cuotas: 3 });
    assert.deepEqual(r.cuerpo.egreso.cuotasDetalle.map((c) => c.monto), ['33.34', '33.33', '33.33']);
  });

  test('sin resumen: queda marcado y las cuotas sin imputar', async () => {
    const r = await alta({ cuotas: 2 });
    assert.equal(r.estado, 201);
    assert.equal(r.cuerpo.egreso.sinResumen, true);
    assert.deepEqual(meses(r.cuerpo.egreso), [null, null]);
  });

  test('acepta devolución (monto negativo) en cuotas', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const r = await alta({ monto: -2000, cuotas: 2 });
    assert.equal(r.estado, 201);
    assert.deepEqual(r.cuerpo.egreso.cuotasDetalle.map((c) => c.monto), ['-1000.00', '-1000.00']);
  });

  test('cuota inicial: solo se crean las cuotas restantes', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const r = await alta({ monto: 500, cuotas: 5, cuotaInicial: 4 });
    assert.deepEqual(r.cuerpo.egreso.cuotasDetalle.map((c) => c.nroCuota), [4, 5]);
    assert.deepEqual(meses(r.cuerpo.egreso), ['2026-05', '2026-06']);
  });

  test('validaciones: monto, cuotas, fecha, medio y campos faltantes', async () => {
    for (const extra of [
      { monto: 0 }, { monto: '10.005' }, { monto: 'abc' }, { monto: 1e12 }, { monto: null },
      { cuotas: 0 }, { cuotas: 61 }, { cuotas: 1.5 },
      { fecha: '2026-02-30' }, { fecha: '10/05/2026' },
      { medio: 'CONTADO' }, { cuotas: 3, cuotaInicial: 4 },
    ]) {
      const r = await alta(extra);
      assert.equal(r.estado, 400, JSON.stringify(extra));
      assert.equal(r.cuerpo.codigo, 'DATOS_INVALIDOS');
    }
    const sinTarjeta = await pedir(base, 'POST', '/api/egresos', {
      token: tokenLorena, cuerpo: { medio: 'CREDITO', comercioId: comercio.id, fecha: '2026-05-10', monto: 5 },
    });
    assert.equal(sinTarjeta.estado, 400);
  });

  test('monto demasiado chico para tantas cuotas es 400 y no deja nada guardado', async () => {
    const r = await alta({ monto: '0.01', cuotas: 3 });
    assert.equal(r.estado, 400);
    assert.equal(await Egreso.count(), 0);
  });

  test('tarjeta ajena o inexistente: 404; tarjeta de baja: 409', async () => {
    const delOtro = await Tarjeta.create({ usuarioId: (await crearUsuario({ username: 'lucia' })).id, nombre: 'X' });
    assert.equal((await alta({ tarjetaId: delOtro.id })).estado, 404);
    assert.equal((await alta({ tarjetaId: 99999 })).estado, 404);
    await visa.update({ habilitado: false });
    const r = await alta();
    assert.equal(r.estado, 409);
    assert.equal(r.cuerpo.codigo, 'TARJETA_DE_BAJA');
  });

  test('comercio inexistente: 404; de baja: 409', async () => {
    assert.equal((await alta({ comercioId: 99999 })).estado, 404);
    await comercio.update({ habilitado: false });
    const r = await alta();
    assert.equal(r.estado, 409);
    assert.equal(r.cuerpo.codigo, 'COMERCIO_DE_BAJA');
  });

  test('sin sesión: 401', async () => {
    assert.equal((await alta({}, null)).estado, 401);
  });
});

describe('lectura, edición y borrado', () => {
  test('GET /:id devuelve el egreso; uno ajeno es 404 (también para el ADMIN)', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    assert.equal((await pedir(base, 'GET', `/api/egresos/${id}`, { token: tokenLorena })).estado, 200);
    assert.equal((await pedir(base, 'GET', `/api/egresos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'GET', '/api/egresos/99999', { token: tokenLorena })).estado, 404);
  });

  test('editar monto y cuotas regenera las cuotas bien imputadas', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    await resumen('2026-07-20', '2026-08-05');
    const id = (await alta({ monto: 100, cuotas: 2 })).cuerpo.egreso.id;
    const r = await pedir(base, 'PATCH', `/api/egresos/${id}`, {
      token: tokenLorena, cuerpo: { monto: '300.00', cuotas: 3 },
    });
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo.egreso.cuotasDetalle.map((c) => c.monto), ['100.00', '100.00', '100.00']);
    assert.deepEqual(meses(r.cuerpo.egreso), ['2026-05', '2026-06', '2026-07']);
    assert.equal(await Cuota.count({ where: { egresoId: id } }), 3); // no quedan cuotas viejas
  });

  test('editar la fecha cambia el resumen de la primera cuota', async () => {
    await resumen('2026-05-20', '2026-06-05');
    await resumen('2026-06-20', '2026-07-05');
    const id = (await alta({ fecha: '2026-05-10' })).cuerpo.egreso.id;
    const r = await pedir(base, 'PATCH', `/api/egresos/${id}`, { token: tokenLorena, cuerpo: { fecha: '2026-06-02' } });
    assert.deepEqual(meses(r.cuerpo.egreso), ['2026-06']);
  });

  test('editar con valores inválidos es 400 y no modifica nada', async () => {
    const e = (await alta({ monto: 100, cuotas: 3 })).cuerpo.egreso;
    const r1 = await pedir(base, 'PATCH', `/api/egresos/${e.id}`, { token: tokenLorena, cuerpo: { cuotaInicial: 5 } });
    assert.equal(r1.estado, 400);
    const r2 = await pedir(base, 'PATCH', `/api/egresos/${e.id}`, { token: tokenLorena, cuerpo: {} });
    assert.equal(r2.estado, 400);
    const r3 = await pedir(base, 'PATCH', `/api/egresos/${e.id}`, { token: tokenLorena, cuerpo: { medio: 'CONTADO' } });
    assert.equal(r3.estado, 400); // el cuerpo quedó vacío: `medio` no se puede cambiar
    const despues = (await pedir(base, 'GET', `/api/egresos/${e.id}`, { token: tokenLorena })).cuerpo.egreso;
    assert.deepEqual(despues.cuotasDetalle, e.cuotasDetalle);
  });

  test('se puede editar una compra de una tarjeta dada de baja si no se cambia la tarjeta', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    await visa.update({ habilitado: false });
    const r = await pedir(base, 'PATCH', `/api/egresos/${id}`, { token: tokenLorena, cuerpo: { nota: 'corregida' } });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.egreso.nota, 'corregida');
  });

  test('editar un egreso ajeno es 404', async () => {
    const id = (await alta()).cuerpo.egreso.id;
    const r = await pedir(base, 'PATCH', `/api/egresos/${id}`, { token: tokenErich, cuerpo: { nota: 'x' } });
    assert.equal(r.estado, 404);
  });

  test('borrar elimina el egreso y sus cuotas; uno ajeno es 404', async () => {
    const id = (await alta({ cuotas: 2 })).cuerpo.egreso.id;
    assert.equal((await pedir(base, 'DELETE', `/api/egresos/${id}`, { token: tokenErich })).estado, 404);
    assert.equal((await pedir(base, 'DELETE', `/api/egresos/${id}`, { token: tokenLorena })).estado, 204);
    assert.equal(await Egreso.count(), 0);
    assert.equal(await Cuota.count(), 0);
    assert.equal((await pedir(base, 'DELETE', `/api/egresos/${id}`, { token: tokenLorena })).estado, 404);
  });

  test('un resumen que ya no tiene cuotas se puede borrar tras borrar la compra', async () => {
    const idResumen = (await resumen('2026-05-20', '2026-06-05')).cuerpo.resumen.id;
    const id = (await alta()).cuerpo.egreso.id;
    assert.equal((await pedir(base, 'DELETE', `/api/resumenes/${idResumen}`, { token: tokenLorena })).estado, 409);
    await pedir(base, 'DELETE', `/api/egresos/${id}`, { token: tokenLorena });
    assert.equal((await pedir(base, 'DELETE', `/api/resumenes/${idResumen}`, { token: tokenLorena })).estado, 204);
  });
});

describe('compras sin resumen (GET /api/egresos/sin-resumen)', () => {
  test('lista solo las compras con cuotas pendientes y solo esas cuotas', async () => {
    await resumen('2026-05-20', '2026-06-05'); // falta junio en adelante
    await alta({ monto: 100, cuotas: 1 });                       // completa: no aparece
    const parcial = (await alta({ monto: 300, cuotas: 3 })).cuerpo.egreso; // cuotas 2 y 3 pendientes
    const r = await pedir(base, 'GET', '/api/egresos/sin-resumen', { token: tokenLorena });
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.egresos.length, 1);
    assert.equal(r.cuerpo.egresos[0].id, parcial.id);
    assert.deepEqual(r.cuerpo.egresos[0].cuotasSinResumen.map((c) => c.nroCuota), [2, 3]);
  });

  test('una compra anterior al primer resumen aparece y se va sola al cargar el resumen', async () => {
    await alta({ fecha: '2026-05-10', monto: 50 });
    let r = await pedir(base, 'GET', '/api/egresos/sin-resumen', { token: tokenLorena });
    assert.equal(r.cuerpo.egresos.length, 1);
    await resumen('2026-05-20', '2026-06-05');
    r = await pedir(base, 'GET', '/api/egresos/sin-resumen', { token: tokenLorena });
    assert.equal(r.cuerpo.egresos.length, 0);
  });

  test('filtra por tarjeta, valida que sea propia y no muestra datos de otros usuarios', async () => {
    const mc = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    await alta();
    await alta({ tarjetaId: mc.id });
    const todas = await pedir(base, 'GET', '/api/egresos/sin-resumen', { token: tokenLorena });
    assert.equal(todas.cuerpo.egresos.length, 2);
    const soloMc = await pedir(base, 'GET', `/api/egresos/sin-resumen?tarjetaId=${mc.id}`, { token: tokenLorena });
    assert.equal(soloMc.cuerpo.egresos.length, 1);
    assert.equal(soloMc.cuerpo.egresos[0].tarjeta.nombre, 'MASTER');
    // Erich no ve lo de Lorena, ni puede filtrar por su tarjeta
    const deErich = await pedir(base, 'GET', '/api/egresos/sin-resumen', { token: tokenErich });
    assert.deepEqual(deErich.cuerpo.egresos, []);
    assert.equal((await pedir(base, 'GET', `/api/egresos/sin-resumen?tarjetaId=${mc.id}`, { token: tokenErich })).estado, 404);
  });
});
