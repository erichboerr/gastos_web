// Sprint 5 (5.2): resúmenes — validaciones, períodos (v_resumen) y aislamiento por usuario.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Cuota, Egreso, Pago, Resumen, Tarjeta } from '../src/models/index.js';
import { periodoDeResumen, resumenQueContiene } from '../src/services/periodosService.js';
import { esFechaISO, sumarMeses } from '../src/utils/fechas.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenErich;
let tokenLorena;
let lorena;
let visa; // tarjeta de Lorena
let visaDeErich;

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
  const erich = await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  lorena = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
  tokenErich = await entrar('erich', 'ClaveAdmin1');
  tokenLorena = await entrar('lorena', 'ClaveLorena1');
  visa = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VISA' });
  visaDeErich = await Tarjeta.create({ usuarioId: erich.id, nombre: 'VISA' });
});

const api = (metodo, ruta, cuerpo, token = tokenLorena) => pedir(base, metodo, ruta, { token, cuerpo });
const crear = (cierre, venc, tarjetaId = visa.id, token = tokenLorena) =>
  api('POST', '/api/resumenes', { tarjetaId, fechaCierre: cierre, fechaVencimiento: venc }, token);

// Tres cierres seguidos de la misma tarjeta: sept, oct y nov de 2026
async function cargarTres(tarjetaId = visa.id) {
  const s = (await crear('2026-09-27', '2026-10-06', tarjetaId)).cuerpo.resumen;
  const o = (await crear('2026-10-27', '2026-11-05', tarjetaId)).cuerpo.resumen;
  const n = (await crear('2026-11-26', '2026-12-04', tarjetaId)).cuerpo.resumen;
  return { s, o, n };
}

// ----------------------------------------------------------------- Fechas (util)
describe('utilidades de fecha', () => {
  test('esFechaISO acepta fechas reales y rechaza las imposibles o mal escritas', () => {
    for (const ok of ['2026-11-26', '2028-02-29', '2026-12-31', '2000-01-01']) assert.ok(esFechaISO(ok), ok);
    for (const mal of ['2027-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-1-5', '26-11-26',
      '1999-12-31', '2101-01-01', 'hoy', '', null, 20261126, undefined, '2026-11-26T00:00:00']) {
      assert.ok(!esFechaISO(mal), String(mal));
    }
  });

  test('sumarMeses cruza el cambio de año en ambos sentidos', () => {
    assert.equal(sumarMeses('2026-12', 1), '2027-01');
    assert.equal(sumarMeses('2026-01', -1), '2025-12');
    assert.equal(sumarMeses('2026-11', 14), '2028-01');
    assert.equal(sumarMeses('2026-05', 0), '2026-05');
  });
});

// ------------------------------------------------------------------------- Alta
describe('alta de resúmenes', () => {
  test('crea el resumen: el mes sale de la fecha de cierre y el primero parte del día 1 de ese mes', async () => {
    const res = await crear('2026-11-26', '2026-12-04');
    assert.equal(res.estado, 201);
    assert.deepEqual(res.cuerpo.resumen, {
      id: res.cuerpo.resumen.id, tarjetaId: visa.id, mes: '2026-11-01',
      fechaDesde: '2026-11-01', fechaCierre: '2026-11-26', fechaVencimiento: '2026-12-04',
    });
  });

  test('un mes ya cargado para esa tarjeta responde 409; en otra tarjeta o de otro usuario sí se puede', async () => {
    await crear('2026-11-26', '2026-12-04');
    const repetido = await crear('2026-11-10', '2026-11-20'); // mismo mes aunque otro día
    assert.equal(repetido.estado, 409);
    assert.equal(repetido.cuerpo.codigo, 'RESUMEN_EXISTENTE');

    const master = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    assert.equal((await crear('2026-11-26', '2026-12-04', master.id)).estado, 201);
    assert.equal((await crear('2026-11-26', '2026-12-04', visaDeErich.id, tokenErich)).estado, 201);
  });

  test('el vencimiento debe ser posterior al cierre', async () => {
    for (const venc of ['2026-11-26', '2026-11-20']) {
      const res = await crear('2026-11-26', venc);
      assert.equal(res.estado, 400, venc);
      assert.match(res.cuerpo.detalles[0], /posterior al cierre/);
    }
    assert.equal(await Resumen.count(), 0);
  });

  test('el vencimiento cae en el mes del cierre o en el siguiente (cierres de principio de mes incluidos)', async () => {
    assert.equal((await crear('2026-11-26', '2026-12-31')).estado, 201); // mes siguiente
    assert.equal((await crear('2026-01-03', '2026-01-21')).estado, 201); // mismo mes
    assert.equal((await crear('2026-12-28', '2027-01-08')).estado, 201); // cruza el año
    // Dos meses después o un error de año: casi seguro un tipeo
    const lejos = await crear('2026-02-26', '2026-04-05');
    assert.equal(lejos.estado, 400);
    assert.match(lejos.cuerpo.detalles[0], /mes del cierre o en el siguiente/);
    assert.equal((await crear('2026-10-26', '2027-11-05')).estado, 400);
  });

  test('cierre a fin de mes con vencimiento a mitad del siguiente', async () => {
    assert.equal((await crear('2026-01-31', '2026-02-10')).estado, 201);
    assert.equal((await crear('2026-02-28', '2026-03-10')).estado, 201);
    assert.equal((await crear('2028-02-29', '2028-03-09')).estado, 201); // bisiesto
  });

  test('rechaza fechas imposibles, mal escritas, faltantes o con tipo erróneo', async () => {
    const casos = [
      { fechaCierre: '2026-02-30', fechaVencimiento: '2026-03-10' },
      { fechaCierre: '2027-02-29', fechaVencimiento: '2027-03-10' },
      { fechaCierre: '2026-11-26', fechaVencimiento: '04/12/2026' },
      { fechaCierre: '2026-11-26T00:00:00Z', fechaVencimiento: '2026-12-04' },
      { fechaCierre: '1999-11-26', fechaVencimiento: '1999-12-04' },
      { fechaCierre: '2026-11-26' },
      { fechaVencimiento: '2026-12-04' },
      { fechaCierre: 20261126, fechaVencimiento: 20261204 },
      { fechaCierre: '', fechaVencimiento: '' },
    ];
    for (const c of casos) {
      assert.equal((await api('POST', '/api/resumenes', { tarjetaId: visa.id, ...c })).estado, 400, JSON.stringify(c));
    }
    assert.equal((await api('POST', '/api/resumenes', { fechaCierre: '2026-11-26', fechaVencimiento: '2026-12-04' })).estado, 400);
    assert.equal(await Resumen.count(), 0);
  });

  test('no se puede cargar a una tarjeta dada de baja (409) ni a una ajena o inexistente (404)', async () => {
    const vieja = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'VIEJA', habilitado: false });
    const baja = await crear('2026-11-26', '2026-12-04', vieja.id);
    assert.equal(baja.estado, 409);
    assert.equal(baja.cuerpo.codigo, 'TARJETA_DE_BAJA');
    assert.equal((await crear('2026-11-26', '2026-12-04', visaDeErich.id, tokenLorena)).estado, 404);
    assert.equal((await crear('2026-11-26', '2026-12-04', 99999)).estado, 404);
    assert.equal(await Resumen.count(), 0);
  });

  test('el mes es opcional (por defecto, el del cierre) y acepta AAAA-MM o una fecha cualquiera del mes', async () => {
    const sinMes = await crear('2026-11-26', '2026-12-04');
    assert.equal(sinMes.cuerpo.resumen.mes, '2026-11-01');

    const master = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    const conMes = await api('POST', '/api/resumenes',
      { tarjetaId: master.id, mes: '2026-11', fechaCierre: '2026-11-26', fechaVencimiento: '2026-12-04' });
    assert.equal(conMes.cuerpo.resumen.mes, '2026-11-01');

    const otra = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'OTRA' });
    const conFecha = await api('POST', '/api/resumenes',
      { tarjetaId: otra.id, mes: '2026-11-17', fechaCierre: '2026-11-26', fechaVencimiento: '2026-12-04' });
    assert.equal(conFecha.cuerpo.resumen.mes, '2026-11-01'); // se normaliza al día 1
  });

  test('tarjeta que cierra a principio de mes: el resumen "de noviembre" cierra el 5/12 (caso real de Mercado Pago)', async () => {
    const mp = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MERCADO PAGO' });
    const alta = (mes, cierre, venc) => api('POST', '/api/resumenes',
      { tarjetaId: mp.id, mes, fechaCierre: cierre, fechaVencimiento: venc });
    const nov = await alta('2026-11', '2026-12-05', '2026-12-10');
    const oct = await alta('2026-10', '2026-11-05', '2026-11-10');
    const dic = await alta('2026-12', '2027-01-05', '2027-01-10');
    for (const r of [nov, oct, dic]) assert.equal(r.estado, 201);

    assert.equal(nov.cuerpo.resumen.mes, '2026-11-01');
    // Con los tres cargados, el período sale de las fechas de cierre y no del mes
    const lista = (await api('GET', `/api/resumenes?tarjetaId=${mp.id}`)).cuerpo.resumenes;
    const desde = Object.fromEntries(lista.map((r) => [r.mes, r.fechaDesde]));
    assert.equal(desde['2026-10-01'], '2026-10-01'); // el primero parte del día 1 de su mes
    assert.equal(desde['2026-11-01'], '2026-11-06'); // día siguiente al cierre del 5/11
    assert.equal(desde['2026-12-01'], '2026-12-06'); // día siguiente al cierre del 5/12
  });

  test('el mes debe ser el del cierre o el anterior: uno posterior, muy anterior o mal escrito es 400', async () => {
    const alta = (mes) => api('POST', '/api/resumenes',
      { tarjetaId: visa.id, mes, fechaCierre: '2026-11-26', fechaVencimiento: '2026-12-04' });
    const posterior = await alta('2026-12');
    assert.equal(posterior.estado, 400);
    assert.match(posterior.cuerpo.detalles[0], /cierre o el anterior/);
    assert.equal((await alta('2026-01')).estado, 400);
    for (const mal of ['2026-13', '2026-1', 'noviembre', '', 202611, '2026-02-30']) {
      assert.equal((await alta(mal)).estado, 400, String(mal));
    }
    assert.equal(await Resumen.count(), 0);
  });

  test('dos resúmenes de la misma tarjeta no pueden compartir el mes aunque sus cierres difieran', async () => {
    await crear('2026-12-05', '2026-12-10', visa.id); // mes 2026-12 por defecto
    const repetido = await api('POST', '/api/resumenes',
      { tarjetaId: visa.id, mes: '2026-12', fechaCierre: '2027-01-05', fechaVencimiento: '2027-01-10' });
    assert.equal(repetido.estado, 409);
  });
});

// ------------------------------------------------------------------ Períodos
describe('períodos de los resúmenes (v_resumen)', () => {
  test('cada resumen empieza el día siguiente al cierre del anterior; el primero, el día 1 de su mes', async () => {
    const { s, o, n } = await cargarTres();
    assert.equal(s.fechaDesde, '2026-09-01');
    assert.equal(o.fechaDesde, '2026-09-28');
    assert.equal(n.fechaDesde, '2026-10-28');
  });

  test('el período no depende del orden en que se cargaron los resúmenes', async () => {
    const n = (await crear('2026-11-26', '2026-12-04')).cuerpo.resumen; // primero el último
    assert.equal(n.fechaDesde, '2026-11-01');
    const o = (await crear('2026-10-27', '2026-11-05')).cuerpo.resumen;
    assert.equal(o.fechaDesde, '2026-10-01');
    // Al cargar octubre, el período de noviembre se recalcula solo (la vista no guarda nada)
    const lista = (await api('GET', `/api/resumenes?tarjetaId=${visa.id}`)).cuerpo.resumenes;
    assert.equal(lista.find((r) => r.id === n.id).fechaDesde, '2026-10-28');
  });

  test('si falta un mes, el período del siguiente resumen lo abarca', async () => {
    await crear('2026-09-27', '2026-10-06');
    const n = (await crear('2026-11-26', '2026-12-04')).cuerpo.resumen; // sin octubre
    assert.equal(n.fechaDesde, '2026-09-28');
    assert.equal((await resumenQueContiene(visa.id, '2026-10-15')).id, n.id);
  });

  test('periodoDeResumen devuelve desde/hasta inclusivos, o null si no existe', async () => {
    const { o } = await cargarTres();
    assert.deepEqual(await periodoDeResumen(o.id), { fechaDesde: '2026-09-28', fechaHasta: '2026-10-27' });
    assert.equal(await periodoDeResumen(99999), null);
  });

  test('resumenQueContiene: los límites son inclusivos y fuera de todo período da null', async () => {
    const { s, o, n } = await cargarTres();
    const id = async (fecha) => (await resumenQueContiene(visa.id, fecha))?.id ?? null;
    assert.equal(await id('2026-09-01'), s.id); // primer día del primer período
    assert.equal(await id('2026-09-27'), s.id); // día de cierre: sigue en el resumen que cierra
    assert.equal(await id('2026-09-28'), o.id); // día siguiente: ya es del próximo
    assert.equal(await id('2026-10-27'), o.id);
    assert.equal(await id('2026-10-28'), n.id);
    assert.equal(await id('2026-11-26'), n.id);
    assert.equal(await id('2026-08-31'), null); // antes del primer resumen
    assert.equal(await id('2026-11-27'), null); // después del último
  });

  test('los períodos de dos tarjetas (aunque sean del mismo usuario) son independientes', async () => {
    const master = await Tarjeta.create({ usuarioId: lorena.id, nombre: 'MASTER' });
    await crear('2026-10-10', '2026-10-25', master.id);
    const { n } = await cargarTres();
    assert.equal(n.fechaDesde, '2026-10-28'); // no se ve afectado por el cierre de MASTER
    assert.equal(await resumenQueContiene(master.id, '2026-10-05').then((r) => r?.fechaCierre), '2026-10-10');
  });

  test('modificar el cierre de un resumen corre el período del siguiente', async () => {
    const { o, n } = await cargarTres();
    await api('PATCH', `/api/resumenes/${o.id}`, { fechaCierre: '2026-10-20', fechaVencimiento: '2026-11-05' });
    const nuevo = (await api('GET', `/api/resumenes/${n.id}`)).cuerpo.resumen;
    assert.equal(nuevo.fechaDesde, '2026-10-21');
  });
});

// ---------------------------------------------------------- Lectura, edición y baja
describe('listado, lectura, edición y borrado', () => {
  test('el listado va del más nuevo al más viejo y filtra por año', async () => {
    await cargarTres();
    await crear('2027-01-26', '2027-02-04');
    const todos = (await api('GET', `/api/resumenes?tarjetaId=${visa.id}`)).cuerpo.resumenes;
    assert.deepEqual(todos.map((r) => r.fechaCierre), ['2027-01-26', '2026-11-26', '2026-10-27', '2026-09-27']);
    const de2026 = (await api('GET', `/api/resumenes?tarjetaId=${visa.id}&anio=2026`)).cuerpo.resumenes;
    assert.equal(de2026.length, 3);
    assert.equal((await api('GET', `/api/resumenes?tarjetaId=${visa.id}&anio=2030`)).cuerpo.resumenes.length, 0);
  });

  test('el listado exige tarjetaId válido', async () => {
    assert.equal((await api('GET', '/api/resumenes')).estado, 400);
    assert.equal((await api('GET', '/api/resumenes?tarjetaId=abc')).estado, 400);
    assert.equal((await api('GET', `/api/resumenes?tarjetaId=${visa.id}&anio=1800`)).estado, 400);
  });

  test('modificar: cambia una sola fecha validando contra la otra; mover de mes recalcula el mes', async () => {
    const r = (await crear('2026-11-26', '2026-12-04')).cuerpo.resumen;

    const venc = await api('PATCH', `/api/resumenes/${r.id}`, { fechaVencimiento: '2026-12-10' });
    assert.equal(venc.estado, 200);
    assert.equal(venc.cuerpo.resumen.fechaVencimiento, '2026-12-10');
    assert.equal(venc.cuerpo.resumen.fechaCierre, '2026-11-26');

    // Solo el cierre, dejando el vencimiento viejo: ahora el vencimiento queda antes del cierre
    assert.equal((await api('PATCH', `/api/resumenes/${r.id}`, { fechaCierre: '2026-12-15' })).estado, 400);
    // Cierre y vencimiento a otro mes sin enviar el mes: se conserva el mes anterior si sigue siendo válido
    const movido = await api('PATCH', `/api/resumenes/${r.id}`,
      { fechaCierre: '2026-12-15', fechaVencimiento: '2026-12-28' });
    assert.equal(movido.cuerpo.resumen.mes, '2026-11-01');
    // Y se puede cambiar el mes explícitamente
    const conMes = await api('PATCH', `/api/resumenes/${r.id}`, { mes: '2026-12' });
    assert.equal(conMes.cuerpo.resumen.mes, '2026-12-01');
    // Si el cierre se aleja y el mes viejo deja de ser válido, hay que enviar el mes
    const lejos = await api('PATCH', `/api/resumenes/${r.id}`,
      { fechaCierre: '2027-02-10', fechaVencimiento: '2027-02-25' });
    assert.equal(lejos.estado, 400);
    assert.match(lejos.cuerpo.detalles[0], /cierre o el anterior/);
  });

  test('modificar hacia un mes que ya tiene resumen responde 409 y no cambia nada', async () => {
    const { o, n } = await cargarTres();
    const res = await api('PATCH', `/api/resumenes/${n.id}`,
      { mes: '2026-10', fechaCierre: '2026-10-30', fechaVencimiento: '2026-11-08' });
    assert.equal(res.estado, 409);
    assert.equal((await api('GET', `/api/resumenes/${n.id}`)).cuerpo.resumen.fechaCierre, '2026-11-26');
    assert.equal((await api('GET', `/api/resumenes/${o.id}`)).cuerpo.resumen.fechaCierre, '2026-10-27');
  });

  test('modificar sin campos o con datos inválidos responde 400', async () => {
    const r = (await crear('2026-11-26', '2026-12-04')).cuerpo.resumen;
    assert.equal((await api('PATCH', `/api/resumenes/${r.id}`, {})).estado, 400);
    assert.equal((await api('PATCH', `/api/resumenes/${r.id}`, { fechaCierre: '2026-02-30' })).estado, 400);
    assert.equal((await api('PATCH', `/api/resumenes/${r.id}`, { fechaVencimiento: '2026-11-20' })).estado, 400);
  });

  test('borrar: ok si está libre; 409 si tiene una cuota imputada o un pago', async () => {
    const libre = (await crear('2026-09-27', '2026-10-06')).cuerpo.resumen;
    const conPago = (await crear('2026-10-27', '2026-11-05')).cuerpo.resumen;
    const conCuota = (await crear('2026-11-26', '2026-12-04')).cuerpo.resumen;

    await Pago.create({ tarjetaId: visa.id, resumenId: conPago.id, fecha: '2026-11-05', monto: '1000.00' });
    const categoria = await Categoria.create({ nombre: 'SUPERMERCADO' });
    const comercio = await Comercio.create({ nombre: 'COTO', categoriaId: categoria.id });
    const egreso = await Egreso.create({
      usuarioId: lorena.id, medio: 'CREDITO', tarjetaId: visa.id, comercioId: comercio.id,
      fecha: '2026-11-10', monto: '3000.00', cuotas: 3,
    });
    await Cuota.create({ egresoId: egreso.id, nroCuota: 1, monto: '1000.00', resumenId: conCuota.id });

    assert.equal((await api('DELETE', `/api/resumenes/${libre.id}`)).estado, 204);
    for (const r of [conPago, conCuota]) {
      const res = await api('DELETE', `/api/resumenes/${r.id}`);
      assert.equal(res.estado, 409);
      assert.equal(res.cuerpo.codigo, 'RESUMEN_CON_MOVIMIENTOS');
      assert.equal(await Resumen.count({ where: { id: r.id } }), 1);
    }
  });
});

// ------------------------------------------------------------------ Aislamiento
describe('aislamiento entre usuarios', () => {
  test('los resúmenes de otro usuario dan 404 en lectura, listado, edición y borrado, sin modificarse', async () => {
    const ajeno = (await crear('2026-11-26', '2026-12-04', visaDeErich.id, tokenErich)).cuerpo.resumen;

    assert.equal((await api('GET', `/api/resumenes/${ajeno.id}`)).estado, 404);
    assert.equal((await api('GET', `/api/resumenes?tarjetaId=${visaDeErich.id}`)).estado, 404);
    assert.equal((await api('PATCH', `/api/resumenes/${ajeno.id}`,
      { fechaCierre: '2026-11-20', fechaVencimiento: '2026-12-01' })).estado, 404);
    assert.equal((await api('DELETE', `/api/resumenes/${ajeno.id}`)).estado, 404);

    const intacto = await Resumen.findByPk(ajeno.id);
    assert.equal(intacto.fechaCierre, '2026-11-26');
  });

  test('uno ajeno e uno inexistente dan la misma respuesta', async () => {
    const ajeno = (await crear('2026-11-26', '2026-12-04', visaDeErich.id, tokenErich)).cuerpo.resumen;
    const a = await api('GET', `/api/resumenes/${ajeno.id}`);
    const b = await api('GET', '/api/resumenes/99999');
    assert.equal(a.estado, b.estado);
    assert.deepEqual(a.cuerpo, b.cuerpo);
  });

  test('cada usuario lista solo los de su tarjeta, aunque se llamen igual', async () => {
    await crear('2026-11-26', '2026-12-04');
    await crear('2026-10-27', '2026-11-05', visaDeErich.id, tokenErich);
    const deLorena = (await api('GET', `/api/resumenes?tarjetaId=${visa.id}`)).cuerpo.resumenes;
    const deErich = (await api('GET', `/api/resumenes?tarjetaId=${visaDeErich.id}`, undefined, tokenErich)).cuerpo.resumenes;
    assert.deepEqual(deLorena.map((r) => r.fechaCierre), ['2026-11-26']);
    assert.deepEqual(deErich.map((r) => r.fechaCierre), ['2026-10-27']);
  });

  test('sin sesión responde 401', async () => {
    assert.equal((await pedir(base, 'GET', `/api/resumenes?tarjetaId=${visa.id}`)).estado, 401);
  });
});
