// Tarea 1.2: las migraciones corren de cero, se revierten y el esquema impone las reglas clave.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../src/db/sequelize.js';
import { migrarArriba, revertirUltima, reset } from '../src/db/migrar.js';

after(() => sequelize.close());

const TABLAS = ['usuario', 'refresh_token', 'categoria', 'comercio', 'tarjeta', 'resumen',
  'egreso', 'cuota', 'pago', 'ingreso', 'etiqueta', 'caja_ahorro', 'movimiento_caja'];

async function tablasExistentes() {
  // Se consulta pg_tables/pg_views: Sequelize trata cualquier "SELECT table_name FROM
  // information_schema.tables" como un SHOW TABLES y cambia el formato del resultado.
  const [filas] = await sequelize.query(`
    SELECT tablename AS nombre FROM pg_tables WHERE schemaname = 'public'
    UNION ALL
    SELECT viewname  AS nombre FROM pg_views  WHERE schemaname = 'public'`);
  return filas.map((f) => f.nombre);
}

// Códigos SQLSTATE de PostgreSQL. Se comparan estos códigos y no el texto del error,
// porque el mensaje sale en el idioma configurado en el servidor (ej.: español).
const CHECK = '23514';
const FK = '23503';
const UNICO = '23505';

// Ejecuta una sentencia que DEBE fallar y devuelve el código SQLSTATE del error
async function debeFallar(sql, replacements = {}) {
  try {
    await sequelize.query(sql, { replacements });
  } catch (err) {
    return err.parent?.code;
  }
  assert.fail('La sentencia debería haber fallado');
}

test('reset deja todas las tablas y vistas creadas', async () => {
  await reset();
  const existentes = await tablasExistentes();
  for (const t of [...TABLAS, 'v_resumen', 'v_resumen_saldo', 'v_caja_saldo']) {
    assert.ok(existentes.includes(t), `falta ${t}`);
  }
});

test('revertir deshace las migraciones de a una, en orden inverso, y volver a aplicar las recrea', async () => {
  // Orden inverso: la última aplicada es la primera en revertirse
  assert.equal(await revertirUltima(), '006_caja_ahorro');
  const sinCaja = await tablasExistentes();
  assert.ok(!sinCaja.includes('caja_ahorro') && !sinCaja.includes('movimiento_caja') && !sinCaja.includes('v_caja_saldo'));
  assert.equal(await revertirUltima(), '005_etiquetas');
  assert.equal(await revertirUltima(), '004_pago_misma_tarjeta');
  assert.equal(await revertirUltima(), '003_cuota_inicial');
  assert.equal(await revertirUltima(), '002_montos_negativos_en_credito');
  assert.ok((await tablasExistentes()).includes('usuario')); // la 001 todavía está
  assert.equal(await revertirUltima(), '001_esquema_inicial');
  const tras = await tablasExistentes();
  assert.ok(!tras.includes('usuario') && !tras.includes('v_resumen'));
  assert.equal(await revertirUltima(), null); // nada más para revertir

  assert.deepEqual(await migrarArriba(),
    ['001_esquema_inicial', '002_montos_negativos_en_credito', '003_cuota_inicial', '004_pago_misma_tarjeta',
      '005_etiquetas', '006_caja_ahorro']);
  assert.ok((await tablasExistentes()).includes('egreso'));
});

test('migrar dos veces seguidas no aplica nada la segunda', async () => {
  assert.deepEqual(await migrarArriba(), []);
});

test('CHECK de egreso: contado con tarjeta o con cuotas es rechazado', async () => {
  await sequelize.query("INSERT INTO usuario (username, nombre, password_hash) VALUES ('u1','U1','x')");
  await sequelize.query("INSERT INTO categoria (nombre) VALUES ('SERVICIOS')");
  await sequelize.query("INSERT INTO comercio (nombre, categoria_id) VALUES ('ABSA', 1)");
  await sequelize.query("INSERT INTO tarjeta (usuario_id, nombre) VALUES (1, 'VISA')");

  const msg = await debeFallar(`INSERT INTO egreso (usuario_id, medio, tarjeta_id, comercio_id, fecha, monto)
    VALUES (1, 'CONTADO', 1, 1, '2026-11-01', 100)`);
  assert.equal(msg, CHECK);
  const msg2 = await debeFallar(`INSERT INTO egreso (usuario_id, medio, comercio_id, fecha, monto, cuotas)
    VALUES (1, 'CONTADO', 1, '2026-11-01', 100, 3)`);
  assert.equal(msg2, CHECK);
  // Un crédito sin tarjeta tampoco es válido
  const msg3 = await debeFallar(`INSERT INTO egreso (usuario_id, medio, comercio_id, fecha, monto)
    VALUES (1, 'CREDITO', 1, '2026-11-01', 100)`);
  assert.equal(msg3, CHECK);
});

test('aislamiento: un egreso no puede usar la tarjeta de otro usuario', async () => {
  await sequelize.query("INSERT INTO usuario (username, nombre, password_hash) VALUES ('u2','U2','x')");
  const msg = await debeFallar(`INSERT INTO egreso (usuario_id, medio, tarjeta_id, comercio_id, fecha, monto)
    VALUES (2, 'CREDITO', 1, 1, '2026-11-01', 100)`);
  assert.equal(msg, FK);
});

test('el mes de un resumen debe ser día 1 y el vencimiento posterior al cierre', async () => {
  const m1 = await debeFallar(`INSERT INTO resumen (tarjeta_id, mes, fecha_cierre, fecha_vencimiento)
    VALUES (1, '2026-11-15', '2026-11-25', '2026-12-05')`);
  assert.equal(m1, CHECK);
  const m2 = await debeFallar(`INSERT INTO resumen (tarjeta_id, mes, fecha_cierre, fecha_vencimiento)
    VALUES (1, '2026-11-01', '2026-11-25', '2026-11-20')`);
  assert.equal(m2, CHECK);
});

test('comercio y categoría: el nombre es único sin distinguir mayúsculas', async () => {
  const msg = await debeFallar("INSERT INTO comercio (nombre) VALUES ('absa')");
  assert.equal(msg, UNICO);
});

test('v_resumen calcula fecha_desde con el cierre anterior + 1 día', async () => {
  await sequelize.query(`INSERT INTO resumen (tarjeta_id, mes, fecha_cierre, fecha_vencimiento) VALUES
    (1, '2026-10-01', '2026-10-27', '2026-11-05'),
    (1, '2026-11-01', '2026-11-26', '2026-12-04')`);
  const [filas] = await sequelize.query(
    'SELECT mes, fecha_desde FROM v_resumen ORDER BY fecha_cierre');
  assert.equal(String(filas[0].fecha_desde), '2026-10-01'); // el primero parte del día 1 del mes
  assert.equal(String(filas[1].fecha_desde), '2026-10-28'); // el segundo, un día después del cierre previo
});

test('caja de ahorro: monto positivo, aislamiento por usuario y saldo de la vista', async () => {
  // u1 (id 1) y u2 (id 2) ya existen de los tests anteriores
  await sequelize.query("INSERT INTO caja_ahorro (usuario_id, nombre) VALUES (1, 'BANCO NACIÓN')");
  // Mismo nombre para el mismo usuario: rechazado (único por usuario); para otro usuario: permitido
  assert.equal(await debeFallar("INSERT INTO caja_ahorro (usuario_id, nombre) VALUES (1, 'BANCO NACIÓN')"), UNICO);
  await sequelize.query("INSERT INTO caja_ahorro (usuario_id, nombre) VALUES (2, 'BANCO NACIÓN')");

  // El monto de un movimiento no puede ser cero ni negativo
  for (const monto of [0, -5]) {
    assert.equal(await debeFallar(`INSERT INTO movimiento_caja (usuario_id, caja_id, sentido, fecha, concepto, monto)
      VALUES (1, 1, 'ENTRADA', '2026-12-01', 'DEPÓSITO', ${monto})`), CHECK);
  }
  // Un usuario no puede cargar un movimiento en la caja de otro (FK compuesta)
  assert.equal(await debeFallar(`INSERT INTO movimiento_caja (usuario_id, caja_id, sentido, fecha, concepto, monto)
    VALUES (2, 1, 'ENTRADA', '2026-12-01', 'DEPÓSITO', 100)`), FK);

  // v_caja_saldo = entradas − salidas, y una caja sin movimientos vale 0
  await sequelize.query(`INSERT INTO movimiento_caja (usuario_id, caja_id, sentido, fecha, concepto, monto) VALUES
    (1, 1, 'ENTRADA', '2026-12-01', 'SALDO INICIAL', 1000.50),
    (1, 1, 'SALIDA',  '2026-12-05', 'RETIRO', 300.25)`);
  // (se compara por usuario: los ids de la secuencia avanzan también con los INSERT que fallaron arriba)
  const [filas] = await sequelize.query('SELECT usuario_id, saldo FROM v_caja_saldo ORDER BY usuario_id');
  assert.deepEqual(filas.map((f) => [f.usuario_id, f.saldo]), [[1, '700.25'], [2, '0.00']]);
});
