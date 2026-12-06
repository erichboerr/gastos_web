// Sprint 19: etiquetas — alta, edición y baja, asignación a egresos e ingresos, aislamiento por usuario
// y la cuenta corriente por etiqueta (saldos).
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Etiqueta, Tarjeta } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenLorena;
let tokenErich;
let lorena;
let erich;
let visa;
let comercio;

before(async () => {
  await reset();
  ({ servidor, base } = levantar(crearApp()));
});
after(async () => {
  servidor.close();
  await limpiar();
  await sequelize.close();
});

const entrar = async (username, password) =>
  (await pedir(base, 'POST', '/api/auth/login', { cuerpo: { username, password } })).cuerpo.accessToken;

beforeEach(async () => {
  await limpiar();
  erich = await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  lorena = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
  tokenErich = await entrar('erich', 'ClaveAdmin1');
  tokenLorena = await entrar('lorena', 'ClaveLorena1');
  visa = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
  const cat = await Categoria.create({ nombre: 'VARIOS' });
  comercio = await Comercio.create({ nombre: 'MERCADO LIBRE', categoriaId: cat.id });
});

const api = (metodo, ruta, cuerpo, token = tokenLorena) => pedir(base, metodo, ruta, { token, cuerpo });
const nueva = (nombre = 'lucía', extra = {}, token = tokenLorena) =>
  api('POST', '/api/etiquetas', { nombre, ...extra }, token);
const resumen = (cierre, venc) =>
  api('POST', '/api/resumenes', { tarjetaId: visa.id, fechaCierre: cierre, fechaVencimiento: venc });
const credito = (extra) =>
  api('POST', '/api/egresos', {
    medio: 'CREDITO', tarjetaId: visa.id, comercioId: comercio.id, fecha: '2026-10-10', monto: 100, ...extra,
  });
const contado = (extra) =>
  api('POST', '/api/egresos', { medio: 'CONTADO', comercioId: comercio.id, fecha: '2026-11-10', monto: 100, ...extra });
const ingreso = (extra) =>
  api('POST', '/api/ingresos', { fecha: '2026-11-05', tipo: 'transferencia', monto: 100, ...extra });

describe('alta, edición y baja', () => {
  test('crea con el nombre normalizado y el color azul por defecto', async () => {
    const r = await nueva('  lucía ');
    assert.equal(r.estado, 201);
    assert.deepEqual(r.cuerpo.etiqueta, { id: r.cuerpo.etiqueta.id, nombre: 'LUCÍA', color: 'azul', habilitado: true });
    const verde = await nueva('lorena', { color: 'verde' });
    assert.equal(verde.cuerpo.etiqueta.color, 'verde');
  });

  test('validaciones: nombre obligatorio, color de la lista y sesión', async () => {
    assert.equal((await nueva('')).estado, 400);
    assert.equal((await api('POST', '/api/etiquetas', {})).estado, 400);
    assert.equal((await nueva('x', { color: 'fucsia' })).estado, 400);
    assert.equal((await nueva('x', {}, null)).estado, 401);
  });

  test('el nombre es único por usuario, pero otro usuario puede usar el mismo', async () => {
    await nueva('lucía');
    const repetida = await nueva(' LUCÍA');
    assert.equal(repetida.estado, 409);
    assert.equal(repetida.cuerpo.codigo, 'ETIQUETA_EXISTENTE');
    assert.equal((await nueva('lucía', {}, tokenErich)).estado, 201);
  });

  test('editar nombre y color', async () => {
    const id = (await nueva()).cuerpo.etiqueta.id;
    const r = await api('PATCH', `/api/etiquetas/${id}`, { nombre: 'lu', color: 'violeta' });
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo.etiqueta, { id, nombre: 'LU', color: 'violeta', habilitado: true });
    assert.equal((await api('PATCH', `/api/etiquetas/${id}`, {})).estado, 400);
  });

  test('baja y reactivación son idempotentes y el listado las oculta salvo ?incluirBajas', async () => {
    const id = (await nueva()).cuerpo.etiqueta.id;
    await nueva('lorena');
    assert.equal((await api('POST', `/api/etiquetas/${id}/baja`)).cuerpo.etiqueta.habilitado, false);
    assert.equal((await api('POST', `/api/etiquetas/${id}/baja`)).estado, 200);
    const sin = await api('GET', '/api/etiquetas');
    assert.deepEqual(sin.cuerpo.etiquetas.map((e) => e.nombre), ['LORENA']);
    const con = await api('GET', '/api/etiquetas?incluirBajas=true');
    assert.deepEqual(con.cuerpo.etiquetas.map((e) => e.nombre), ['LORENA', 'LUCÍA']);
    assert.equal((await api('POST', `/api/etiquetas/${id}/reactivar`)).cuerpo.etiqueta.habilitado, true);
  });

  test('crear una con el nombre de una dada de baja avisa que se puede reactivar', async () => {
    const id = (await nueva()).cuerpo.etiqueta.id;
    await api('POST', `/api/etiquetas/${id}/baja`);
    const r = await nueva();
    assert.equal(r.estado, 409);
    assert.equal(r.cuerpo.codigo, 'ETIQUETA_DE_BAJA');
  });

  test('una etiqueta ajena responde 404 (también para el ADMIN)', async () => {
    const id = (await nueva()).cuerpo.etiqueta.id;
    assert.equal((await api('GET', `/api/etiquetas/${id}`, undefined, tokenErich)).estado, 404);
    assert.equal((await api('PATCH', `/api/etiquetas/${id}`, { nombre: 'x' }, tokenErich)).estado, 404);
    assert.equal((await api('POST', `/api/etiquetas/${id}/baja`, undefined, tokenErich)).estado, 404);
    assert.deepEqual((await api('GET', '/api/etiquetas', undefined, tokenErich)).cuerpo.etiquetas, []);
  });
});

describe('asignación a egresos e ingresos', () => {
  let lucia;
  beforeEach(async () => { lucia = (await nueva()).cuerpo.etiqueta; });

  test('un crédito, un contado y un ingreso devuelven su etiqueta (o null)', async () => {
    await resumen('2026-10-20', '2026-11-05');
    const cr = await credito({ etiquetaId: lucia.id });
    assert.equal(cr.estado, 201);
    assert.deepEqual(cr.cuerpo.egreso.etiqueta, { id: lucia.id, nombre: 'LUCÍA', color: 'azul' });
    assert.equal((await credito()).cuerpo.egreso.etiqueta, null);

    const co = await contado({ etiquetaId: lucia.id });
    assert.deepEqual(co.cuerpo.egreso.etiqueta, { id: lucia.id, nombre: 'LUCÍA', color: 'azul' });
    const lista = await api('GET', '/api/egresos?mes=2026-11');
    assert.equal(lista.cuerpo.egresos[0].etiqueta.nombre, 'LUCÍA');

    const ing = await ingreso({ etiquetaId: lucia.id });
    assert.equal(ing.estado, 201);
    assert.deepEqual(ing.cuerpo.ingreso.etiqueta, { id: lucia.id, nombre: 'LUCÍA', color: 'azul' });
    const mes = await api('GET', '/api/ingresos?mes=2026-11');
    assert.equal(mes.cuerpo.ingresos[0].etiqueta.nombre, 'LUCÍA');
  });

  test('se puede cambiar y quitar con null al editar', async () => {
    const id = (await contado({ etiquetaId: lucia.id })).cuerpo.egreso.id;
    const otra = (await nueva('lorena', { color: 'verde' })).cuerpo.etiqueta;
    assert.equal((await api('PATCH', `/api/egresos/${id}`, { etiquetaId: otra.id })).cuerpo.egreso.etiqueta.nombre, 'LORENA');
    assert.equal((await api('PATCH', `/api/egresos/${id}`, { etiquetaId: null })).cuerpo.egreso.etiqueta, null);

    const idIng = (await ingreso({ etiquetaId: lucia.id })).cuerpo.ingreso.id;
    assert.equal((await api('PATCH', `/api/ingresos/${idIng}`, { etiquetaId: null })).cuerpo.ingreso.etiqueta, null);
  });

  test('una etiqueta ajena responde 404 y una inválida 400', async () => {
    const deErich = (await nueva('lucía', {}, tokenErich)).cuerpo.etiqueta;
    assert.equal((await contado({ etiquetaId: deErich.id })).estado, 404);
    assert.equal((await ingreso({ etiquetaId: deErich.id })).estado, 404);
    assert.equal((await contado({ etiquetaId: 0 })).estado, 400);
    assert.equal((await ingreso({ etiquetaId: 'x' })).estado, 400);
  });

  test('una etiqueta dada de baja no se puede asignar, pero los movimientos viejos se pueden seguir editando', async () => {
    const id = (await contado({ etiquetaId: lucia.id })).cuerpo.egreso.id;
    await api('POST', `/api/etiquetas/${lucia.id}/baja`);

    const nuevoGasto = await contado({ etiquetaId: lucia.id });
    assert.equal(nuevoGasto.estado, 409);
    assert.equal(nuevoGasto.cuerpo.codigo, 'ETIQUETA_DE_BAJA');

    const edicion = await api('PATCH', `/api/egresos/${id}`, { monto: 250 });
    assert.equal(edicion.estado, 200);
    assert.equal(edicion.cuerpo.egreso.etiqueta.nombre, 'LUCÍA'); // la conserva
  });

  test('el detalle de tarjeta trae la etiqueta de cada compra', async () => {
    const r1 = (await resumen('2026-10-20', '2026-11-05')).cuerpo.resumen;
    await credito({ etiquetaId: lucia.id, monto: 300, cuotas: 3 });
    await credito({ monto: 50 });
    await api('POST', '/api/pagos', { resumenId: r1.id, fecha: '2026-10-25', monto: 10 });
    const d = (await api('GET', `/api/tarjetas/${visa.id}/detalle?resumenId=${r1.id}`)).cuerpo;
    const etiquetas = d.filas.map((f) => [f.tipo, f.etiqueta?.nombre ?? null]);
    assert.deepEqual(etiquetas.sort(), [['CUOTA', 'LUCÍA'], ['PAGO', null], ['PAGO_UNICO', null]]);
  });

  test('la base impide etiquetar con la etiqueta de otro usuario', async () => {
    const deErich = await Etiqueta.create({ usuarioId: erich.id, nombre: 'LUCÍA' });
    let codigo;
    try {
      await sequelize.query(
        `INSERT INTO ingreso (usuario_id, fecha, tipo, monto, etiqueta_id)
         VALUES (:usuario, '2026-11-01', 'X', 10, :etiqueta)`,
        { replacements: { usuario: lorena.id, etiqueta: deErich.id } });
    } catch (err) {
      codigo = err.parent?.code;
    }
    assert.equal(codigo, '23503'); // violación de clave foránea
  });
});

describe('cuenta corriente (saldos)', () => {
  let lucia;
  const saldos = async (mes, token = tokenLorena) => (await api('GET', `/api/etiquetas/saldos?mes=${mes}`, undefined, token));
  const deLucia = async (mes) => (await saldos(mes)).cuerpo.etiquetas.find((e) => e.nombre === 'LUCÍA');

  beforeEach(async () => {
    lucia = (await nueva()).cuerpo.etiqueta;
    // Resumen de octubre (mes 10, vence 5/11) y de noviembre (mes 11, vence 5/12). No hay resumen de diciembre.
    // El crédito cuenta en el mes del resumen (consumo), NO en el del vencimiento: el de noviembre pesa en noviembre.
    await resumen('2026-10-20', '2026-11-05');
    await resumen('2026-11-20', '2026-12-05');
    await credito({ fecha: '2026-10-10', monto: 1000, etiquetaId: lucia.id });            // resumen de octubre
    await credito({ fecha: '2026-11-10', monto: 600, cuotas: 2, etiquetaId: lucia.id }); // 300 en el resumen de noviembre; 300 sin resumen
    await credito({ fecha: '2026-10-11', monto: 999 });                                   // sin etiqueta: no cuenta
    await contado({ fecha: '2026-11-15', monto: 250, etiquetaId: lucia.id });
    await contado({ fecha: '2026-12-02', monto: 100, etiquetaId: lucia.id });
    await ingreso({ fecha: '2026-11-20', monto: 700, etiquetaId: lucia.id });
    await ingreso({ fecha: '2026-12-03', monto: 50, etiquetaId: lucia.id });
    await ingreso({ fecha: '2026-11-21', monto: 5000 });                                   // sin etiqueta: no cuenta
  });

  test('noviembre: el crédito cuenta en el mes de su resumen (no al vencer), el contado y los ingresos por su fecha', async () => {
    const r = await saldos('2026-11');
    assert.equal(r.estado, 200);
    assert.equal(r.cuerpo.mes, '2026-11-01');
    const l = await deLucia('2026-11');
    // El resumen de noviembre vence en diciembre, pero su consumo es de noviembre
    assert.deepEqual(l.mes, { credito: '300.00', contado: '250.00', gastos: '550.00', ingresos: '700.00', saldo: '-150.00' });
    // El acumulado arrastra octubre
    assert.deepEqual(l.acumulado, {
      credito: '1300.00', contado: '250.00', gastos: '1550.00', ingresos: '700.00', saldo: '850.00',
    });
    assert.equal(l.cuotasSinResumen, 1);
  });

  test('diciembre: sin resumen de diciembre no hay crédito del mes, y el acumulado arrastra lo anterior', async () => {
    const l = await deLucia('2026-12');
    assert.deepEqual(l.mes, { credito: '0.00', contado: '100.00', gastos: '100.00', ingresos: '50.00', saldo: '50.00' });
    assert.deepEqual(l.acumulado, {
      credito: '1300.00', contado: '350.00', gastos: '1650.00', ingresos: '750.00', saldo: '900.00',
    });
  });

  test('octubre: cuenta el resumen de octubre y no lo posterior', async () => {
    const l = await deLucia('2026-10');
    assert.deepEqual(l.mes, { credito: '1000.00', contado: '0.00', gastos: '1000.00', ingresos: '0.00', saldo: '1000.00' });
    assert.deepEqual(l.acumulado, l.mes);
  });

  test('si la persona dio de más, el saldo es negativo (a favor de ella)', async () => {
    await ingreso({ fecha: '2026-11-25', monto: 1000, etiquetaId: lucia.id });
    const l = await deLucia('2026-11');
    assert.equal(l.mes.saldo, '-1150.00'); // 550 − 1700
  });

  test('una etiqueta dada de baja desaparece si no tiene movimientos y se queda si los tiene', async () => {
    const sinUso = (await nueva('vieja')).cuerpo.etiqueta;
    await api('POST', `/api/etiquetas/${sinUso.id}/baja`);
    await api('POST', `/api/etiquetas/${lucia.id}/baja`);
    const nombres = (await saldos('2026-11')).cuerpo.etiquetas.map((e) => e.nombre);
    assert.deepEqual(nombres, ['LUCÍA']);
  });

  test('cada usuario ve solo sus etiquetas y el mes es obligatorio y válido', async () => {
    assert.deepEqual((await saldos('2026-11', tokenErich)).cuerpo.etiquetas, []);
    assert.equal((await api('GET', '/api/etiquetas/saldos')).estado, 400);
    assert.equal((await api('GET', '/api/etiquetas/saldos?mes=2026-13')).estado, 400);
    assert.equal((await saldos('2026-11', null)).estado, 401);
  });
});
