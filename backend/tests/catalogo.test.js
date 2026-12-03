// Sprint 4: catálogo compartido — categorías y comercios.
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';
import { sequelize } from '../src/db/sequelize.js';
import { reset } from '../src/db/migrar.js';
import { Categoria, Comercio, Egreso } from '../src/models/index.js';
import { crearUsuario, levantar, limpiar, pedir } from './helpers.js';

let servidor;
let base;
let tokenAdmin;
let tokenLorena;
let lorena;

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

// Antes de cada test: base limpia, un ADMIN y una usuaria común, con sus tokens
beforeEach(async () => {
  await limpiar();
  await crearUsuario({ username: 'erich', password: 'ClaveAdmin1', rol: 'ADMIN' });
  lorena = await crearUsuario({ username: 'lorena', password: 'ClaveLorena1' });
  tokenAdmin = await entrar('erich', 'ClaveAdmin1');
  tokenLorena = await entrar('lorena', 'ClaveLorena1');
});

const api = (metodo, ruta, cuerpo, token = tokenAdmin) => pedir(base, metodo, ruta, { token, cuerpo });
const nuevaCategoria = async (nombre = 'SUPERMERCADO') => (await api('POST', '/api/categorias', { nombre })).cuerpo.categoria;

// ============================================================ 4.1 Categorías
describe('categorías', () => {
  test('sin sesión 401; un usuario común puede leer pero no modificar', async () => {
    assert.equal((await pedir(base, 'GET', '/api/categorias')).estado, 401);
    const cat = await nuevaCategoria();

    assert.equal((await api('GET', '/api/categorias', undefined, tokenLorena)).estado, 200);
    assert.equal((await api('POST', '/api/categorias', { nombre: 'X' }, tokenLorena)).estado, 403);
    assert.equal((await api('PATCH', `/api/categorias/${cat.id}`, { nombre: 'X' }, tokenLorena)).estado, 403);
    assert.equal((await api('DELETE', `/api/categorias/${cat.id}`, undefined, tokenLorena)).estado, 403);
    assert.equal(await Categoria.count(), 1);
    assert.equal((await Categoria.findByPk(cat.id)).nombre, 'SUPERMERCADO');
  });

  test('el alta normaliza: mayúsculas, sin espacios de más, conserva acentos y Ñ', async () => {
    const res = await api('POST', '/api/categorias', { nombre: '  educación   y  niños ' });
    assert.equal(res.estado, 201);
    assert.equal(res.cuerpo.categoria.nombre, 'EDUCACIÓN Y NIÑOS');
  });

  test('un nombre repetido responde 409, sin distinguir mayúsculas ni espacios', async () => {
    await nuevaCategoria('SERVICIOS');
    for (const nombre of ['servicios', ' Servicios ', 'SERVICIOS']) {
      const res = await api('POST', '/api/categorias', { nombre });
      assert.equal(res.estado, 409, nombre);
      assert.equal(res.cuerpo.codigo, 'CATEGORIA_EXISTENTE');
    }
    assert.equal(await Categoria.count(), 1);
  });

  test('valida el nombre: faltante, vacío o demasiado largo', async () => {
    assert.equal((await api('POST', '/api/categorias', {})).estado, 400);
    assert.equal((await api('POST', '/api/categorias', { nombre: '   ' })).estado, 400);
    assert.equal((await api('POST', '/api/categorias', { nombre: 'a'.repeat(101) })).estado, 400);
    assert.equal((await api('POST', '/api/categorias', { nombre: ['x'] })).estado, 400);
  });

  test('el listado va ordenado sin distinguir mayúsculas y lo ve cualquier usuario', async () => {
    for (const n of ['SUPERMERCADO', 'COMBUSTIBLE', 'FARMACIA']) await nuevaCategoria(n);
    const res = await api('GET', '/api/categorias', undefined, tokenLorena);
    assert.deepEqual(res.cuerpo.categorias.map((c) => c.nombre), ['COMBUSTIBLE', 'FARMACIA', 'SUPERMERCADO']);
    assert.deepEqual(Object.keys(res.cuerpo.categorias[0]).sort(), ['id', 'nombre']);
  });

  test('renombrar: ok, 409 si choca con otra, 404 si no existe, 400 con id inválido', async () => {
    const a = await nuevaCategoria('SERVICIOS');
    await nuevaCategoria('IMPUESTOS');

    const ok = await api('PATCH', `/api/categorias/${a.id}`, { nombre: 'servicios del hogar' });
    assert.equal(ok.estado, 200);
    assert.equal(ok.cuerpo.categoria.nombre, 'SERVICIOS DEL HOGAR');

    assert.equal((await api('PATCH', `/api/categorias/${a.id}`, { nombre: 'impuestos' })).estado, 409);
    assert.equal((await api('PATCH', '/api/categorias/99999', { nombre: 'X' })).estado, 404);
    assert.equal((await api('PATCH', '/api/categorias/abc', { nombre: 'X' })).estado, 400);
  });

  test('borrar: ok si está libre; 409 si tiene comercios asignados', async () => {
    const libre = await nuevaCategoria('LIBRE');
    const usada = await nuevaCategoria('USADA');
    await Comercio.create({ nombre: 'COTO', categoriaId: usada.id });

    assert.equal((await api('DELETE', `/api/categorias/${libre.id}`)).estado, 204);
    assert.equal(await Categoria.count({ where: { id: libre.id } }), 0);

    const res = await api('DELETE', `/api/categorias/${usada.id}`);
    assert.equal(res.estado, 409);
    assert.equal(res.cuerpo.codigo, 'CATEGORIA_EN_USO');
    assert.equal(await Categoria.count({ where: { id: usada.id } }), 1);
    assert.equal((await api('DELETE', '/api/categorias/99999')).estado, 404);
  });
});

// ============================================================= 4.2 Comercios
describe('comercios', () => {
  let cat;
  beforeEach(async () => { cat = await nuevaCategoria('SUPERMERCADO'); });

  const crear = (nombre, categoriaId = cat.id, token = tokenLorena) =>
    api('POST', '/api/comercios', { nombre, categoriaId }, token);

  test('cualquier usuario crea un comercio: 201, normalizado y con su categoría embebida', async () => {
    const res = await crear('  mercado   libre ');
    assert.equal(res.estado, 201);
    assert.equal(res.cuerpo.creado, true);
    assert.equal(res.cuerpo.comercio.nombre, 'MERCADO LIBRE');
    assert.equal(res.cuerpo.comercio.habilitado, true);
    assert.deepEqual(res.cuerpo.comercio.categoria, { id: cat.id, nombre: 'SUPERMERCADO' });
  });

  test('si el nombre ya existe devuelve el existente (200) y NO cambia su categoría', async () => {
    const otra = await nuevaCategoria('FARMACIA');
    const primero = await crear('COTO');
    const repetido = await crear('coto', otra.id, tokenAdmin); // aun siendo ADMIN y con otra categoría
    assert.equal(repetido.estado, 200);
    assert.equal(repetido.cuerpo.creado, false);
    assert.equal(repetido.cuerpo.comercio.id, primero.cuerpo.comercio.id);
    assert.equal(repetido.cuerpo.comercio.categoria.nombre, 'SUPERMERCADO');
    assert.equal(await Comercio.count(), 1);
  });

  test('dos altas simultáneas del mismo nombre: una crea (201) y la otra recibe el existente (200)', async () => {
    const [a, b] = await Promise.all([crear('CARRERA'), crear('CARRERA')]);
    assert.deepEqual([a.estado, b.estado].sort(), [200, 201]);
    assert.equal(a.cuerpo.comercio.id, b.cuerpo.comercio.id);
    assert.equal(await Comercio.count(), 1);
  });

  test('un comercio dado de baja no se reutiliza: 409 COMERCIO_DE_BAJA', async () => {
    const { comercio } = (await crear('VIEJO')).cuerpo;
    await api('POST', `/api/comercios/${comercio.id}/baja`);
    const res = await crear('viejo');
    assert.equal(res.estado, 409);
    assert.equal(res.cuerpo.codigo, 'COMERCIO_DE_BAJA');
  });

  test('la categoría es opcional: un usuario común crea el comercio «Sin categoría» y el ADMIN se la asigna después', async () => {
    for (const cuerpo of [{ nombre: 'KIOSCO NUEVO' }, { nombre: 'LIBRERÍA NUEVA', categoriaId: null }]) {
      const res = await api('POST', '/api/comercios', cuerpo, tokenLorena);
      assert.equal(res.estado, 201);
      assert.equal(res.cuerpo.creado, true);
      assert.equal(res.cuerpo.comercio.categoria, null);
    }
    const id = (await api('POST', '/api/comercios', { nombre: 'KIOSCO 2' }, tokenLorena)).cuerpo.comercio.id;
    assert.equal((await api('PATCH', `/api/comercios/${id}`, { categoriaId: cat.id }, tokenLorena)).estado, 403); // común: no edita
    const ok = await api('PATCH', `/api/comercios/${id}`, { categoriaId: cat.id }, tokenAdmin);
    assert.deepEqual(ok.cuerpo.comercio.categoria, { id: cat.id, nombre: 'SUPERMERCADO' });
  });

  test('si se elige una categoría debe existir y ser válida: inexistente o con tipo inválido → 400', async () => {
    assert.equal((await crear('X', 99999)).estado, 400);
    assert.equal((await crear('X', 'abc')).estado, 400);
    assert.equal((await crear('', cat.id)).estado, 400);
    assert.equal(await Comercio.count(), 0);
  });

  test('un usuario común NO puede modificar, dar de baja, reactivar ni borrar', async () => {
    const { comercio } = (await crear('COTO')).cuerpo;
    const rutas = [
      ['PATCH', `/api/comercios/${comercio.id}`, { nombre: 'OTRO' }],
      ['POST', `/api/comercios/${comercio.id}/baja`],
      ['POST', `/api/comercios/${comercio.id}/reactivar`],
      ['DELETE', `/api/comercios/${comercio.id}`],
    ];
    for (const [metodo, ruta, cuerpo] of rutas) {
      assert.equal((await api(metodo, ruta, cuerpo, tokenLorena)).estado, 403, `${metodo} ${ruta}`);
    }
    const intacto = await Comercio.findByPk(comercio.id);
    assert.equal(intacto.nombre, 'COTO');
    assert.equal(intacto.habilitado, true);
  });

  test('el ADMIN cambia la categoría y el nombre', async () => {
    const farmacia = await nuevaCategoria('FARMACIA');
    const { comercio } = (await crear('FARMACITY')).cuerpo;

    const res = await api('PATCH', `/api/comercios/${comercio.id}`, { categoriaId: farmacia.id });
    assert.equal(res.estado, 200);
    assert.equal(res.cuerpo.comercio.categoria.nombre, 'FARMACIA');
    assert.equal(res.cuerpo.comercio.nombre, 'FARMACITY');

    const renombrado = await api('PATCH', `/api/comercios/${comercio.id}`, { nombre: ' farmacity  sa ' });
    assert.equal(renombrado.cuerpo.comercio.nombre, 'FARMACITY SA');
  });

  test('modificar: 409 si el nombre choca, 400 sin campos o con categoría inexistente, 404 si no existe', async () => {
    const a = (await crear('A')).cuerpo.comercio;
    await crear('B');
    assert.equal((await api('PATCH', `/api/comercios/${a.id}`, { nombre: 'b' })).estado, 409);
    assert.equal((await api('PATCH', `/api/comercios/${a.id}`, {})).estado, 400);
    assert.equal((await api('PATCH', `/api/comercios/${a.id}`, { categoriaId: 99999 })).estado, 400);
    assert.equal((await api('PATCH', '/api/comercios/99999', { nombre: 'Z' })).estado, 404);
    assert.equal((await Comercio.findByPk(a.id)).nombre, 'A');
  });

  test('baja y reactivar: el usuario deja de verlo; el ADMIN lo ve con incluirBajas; ambas son idempotentes', async () => {
    const { comercio } = (await crear('COTO')).cuerpo;
    assert.equal((await api('POST', `/api/comercios/${comercio.id}/baja`)).cuerpo.comercio.habilitado, false);
    assert.equal((await api('POST', `/api/comercios/${comercio.id}/baja`)).estado, 200);

    const paraUsuaria = await api('GET', '/api/comercios?incluirBajas=true', undefined, tokenLorena);
    assert.equal(paraUsuaria.cuerpo.comercios.length, 0); // el pedido de bajas no le sirve a un usuario común
    assert.equal((await api('GET', '/api/comercios')).cuerpo.comercios.length, 0);
    assert.equal((await api('GET', '/api/comercios?incluirBajas=true')).cuerpo.comercios.length, 1);

    assert.equal((await api('POST', `/api/comercios/${comercio.id}/reactivar`)).cuerpo.comercio.habilitado, true);
    assert.equal((await api('POST', `/api/comercios/${comercio.id}/reactivar`)).estado, 200);
    assert.equal((await api('GET', '/api/comercios', undefined, tokenLorena)).cuerpo.comercios.length, 1);
  });

  test('borrar: ok si no tiene egresos; 409 y sigue existiendo si tiene', async () => {
    const libre = (await crear('LIBRE')).cuerpo.comercio;
    const usado = (await crear('USADO')).cuerpo.comercio;
    await Egreso.create({
      usuarioId: lorena.id, medio: 'CONTADO', comercioId: usado.id, fecha: '2026-11-10', monto: '1500.00',
    });

    assert.equal((await api('DELETE', `/api/comercios/${libre.id}`)).estado, 204);
    assert.equal(await Comercio.count({ where: { id: libre.id } }), 0);

    const res = await api('DELETE', `/api/comercios/${usado.id}`);
    assert.equal(res.estado, 409);
    assert.equal(res.cuerpo.codigo, 'COMERCIO_CON_EGRESOS');
    assert.equal(await Comercio.count({ where: { id: usado.id } }), 1);
    assert.equal((await api('DELETE', '/api/comercios/99999')).estado, 404);
  });

  test('el listado es compartido: Lorena y el ADMIN ven lo mismo, ordenado; sin datos de más', async () => {
    await crear('ZARA');
    await crear('abasto', cat.id, tokenAdmin);
    await crear('Coto');
    const deLorena = (await api('GET', '/api/comercios', undefined, tokenLorena)).cuerpo.comercios;
    const delAdmin = (await api('GET', '/api/comercios')).cuerpo.comercios;
    assert.deepEqual(deLorena, delAdmin);
    assert.deepEqual(deLorena.map((c) => c.nombre), ['ABASTO', 'COTO', 'ZARA']);
    assert.deepEqual(Object.keys(deLorena[0]).sort(), ['categoria', 'habilitado', 'id', 'nombre']);
  });

  test('búsqueda ?q=: por texto contenido, sin distinguir mayúsculas, y los comodines se toman literal', async () => {
    await crear('MERCADO LIBRE');
    await crear('MERCADO PAGO');
    await crear('COTO');
    await crear('100% NATURAL');

    const buscar = async (q) => (await api('GET', `/api/comercios?q=${encodeURIComponent(q)}`, undefined, tokenLorena))
      .cuerpo.comercios.map((c) => c.nombre);
    assert.deepEqual(await buscar('mercado'), ['MERCADO LIBRE', 'MERCADO PAGO']);
    assert.deepEqual(await buscar('pago'), ['MERCADO PAGO']);
    assert.deepEqual(await buscar('%'), ['100% NATURAL']); // un % suelto no trae todo
    assert.deepEqual(await buscar('_'), []);
    assert.equal((await buscar('')).length, 4);
  });

  test('un ADMIN que debe cambiar su contraseña no accede al catálogo', async () => {
    await crearUsuario({ username: 'nuevo', password: 'Temporal123', debeCambiarPassword: true });
    const token = await entrar('nuevo', 'Temporal123');
    assert.equal((await api('GET', '/api/comercios', undefined, token)).estado, 403);
    assert.equal((await api('GET', '/api/categorias', undefined, token)).estado, 403);
  });
});
