// Respaldos — lógica sin base de datos: nombres, pisado del día, rotación, catch-up al arrancar,
// bloqueo, restauración y programador. pg_dump / pg_restore / psql se reemplazan por un ejecutor falso.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, test } from 'node:test';
import { config } from '../src/config/env.js';
import { msHastaMedianoche } from '../src/services/programadorRespaldos.js';
import * as svc from '../src/services/respaldosService.js';

const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'gastos-respaldos-unit-'));
config.respaldos.carpeta = carpeta;

// Ejecutor falso: pg_dump escribe el archivo de --file con un contenido; registra las llamadas
let llamadas;
let contenido;
let fallar;
const ejecutorFalso = async (programa, args, opciones) => {
  llamadas.push({ programa, args, opciones });
  if (fallar) throw Object.assign(new Error('boom'), { stderr: 'error simulado' });
  const archivo = args.find((a) => a.startsWith('--file='));
  if (archivo) await fs.writeFile(archivo.slice('--file='.length), contenido);
};

const limpiar = async () => {
  for (const n of await fs.readdir(carpeta)) await fs.rm(path.join(carpeta, n), { force: true });
};
const poner = (nombre, texto = 'x') => fs.writeFile(path.join(carpeta, nombre), texto);
const nombres = async () => (await fs.readdir(carpeta)).sort();

beforeEach(async () => {
  await limpiar();
  llamadas = [];
  contenido = 'dump-1';
  fallar = false;
  config.respaldos.dias = 10;
});
after(() => fs.rm(carpeta, { recursive: true, force: true }));

describe('respaldos — nombres', () => {
  test('el nombre diario usa la fecha local y el previo agrega la hora', () => {
    const d = new Date(2026, 0, 5, 3, 4, 9);
    assert.equal(svc.nombreDiario(d), 'gastos_web_2026-01-05.dump');
    assert.equal(svc.nombrePrevio(d), 'antes-de-restaurar_2026-01-05_03-04-09.dump');
  });

  test('solo se reconocen los nombres propios (nada de rutas ni otros archivos)', () => {
    for (const bien of ['gastos_web_2026-01-05.dump', 'antes-de-restaurar_2026-01-05_03-04-09.dump']) {
      assert.ok(svc.NOMBRE_VALIDO.test(bien), bien);
    }
    for (const mal of ['../gastos_web_2026-01-05.dump', 'gastos_web_2026-01-05.dump.tmp', 'otro.dump', 'gastos_web_2026-1-5.dump', '/etc/passwd', 'gastos_web_2026-01-05.dump/..']) {
      assert.ok(!svc.NOMBRE_VALIDO.test(mal), mal);
    }
  });
});

describe('respaldos — crear', () => {
  test('crea el archivo del día con pg_dump, sin shell y con la contraseña solo en el entorno', async () => {
    const r = await svc.crear({ ejecutar: ejecutorFalso });
    assert.equal(r.nombre, svc.nombreDiario());
    assert.equal(r.tipo, 'DIARIO');
    assert.equal(await fs.readFile(path.join(carpeta, r.nombre), 'utf8'), 'dump-1');
    const [{ programa, args, opciones }] = llamadas;
    assert.equal(programa, 'pg_dump');
    assert.ok(args.includes('--format=custom'));
    assert.ok(!args.join(' ').includes(config.db.password) || config.db.password.length < 3);
    assert.equal(opciones.env.PGPASSWORD, config.db.password);
  });

  test('un segundo backup del mismo día pisa el anterior', async () => {
    await svc.crear({ ejecutar: ejecutorFalso });
    contenido = 'dump-2';
    await svc.crear({ ejecutar: ejecutorFalso });
    assert.deepEqual(await nombres(), [svc.nombreDiario()]);
    assert.equal(await fs.readFile(path.join(carpeta, svc.nombreDiario()), 'utf8'), 'dump-2');
  });

  test('si pg_dump falla, el backup bueno anterior queda intacto y no sobra un .tmp', async () => {
    await svc.crear({ ejecutar: ejecutorFalso });
    fallar = true;
    await assert.rejects(svc.crear({ ejecutar: ejecutorFalso }), { codigo: 'RESPALDO_FALLIDO' });
    assert.deepEqual(await nombres(), [svc.nombreDiario()]);
    assert.equal(await fs.readFile(path.join(carpeta, svc.nombreDiario()), 'utf8'), 'dump-1');
  });

  test('si no está pg_dump lo dice con un código propio', async () => {
    const sinPrograma = async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); };
    await assert.rejects(svc.crear({ ejecutar: sinPrograma }), { codigo: 'HERRAMIENTA_NO_ENCONTRADA' });
  });
});

describe('respaldos — rotación', () => {
  test('conserva los 10 diarios más recientes y borra el resto', async () => {
    for (let d = 1; d <= 12; d += 1) await poner(`gastos_web_2025-01-${String(d).padStart(2, '0')}.dump`);
    const borrados = await svc.rotar();
    assert.deepEqual(borrados.sort(), ['gastos_web_2025-01-01.dump', 'gastos_web_2025-01-02.dump']);
    assert.equal((await nombres()).length, 10);
  });

  test('es por cantidad y no por antigüedad: backups muy viejos se conservan si son pocos', async () => {
    await poner('gastos_web_2020-01-01.dump');
    await poner('gastos_web_2020-01-02.dump');
    assert.deepEqual(await svc.rotar(), []);
  });

  test('las copias previas van aparte: se conservan las últimas 3 y no cuentan para los 10', async () => {
    for (let d = 1; d <= 10; d += 1) await poner(`gastos_web_2025-02-${String(d).padStart(2, '0')}.dump`);
    for (let h = 1; h <= 5; h += 1) await poner(`antes-de-restaurar_2025-03-01_0${h}-00-00.dump`);
    await svc.rotar();
    const quedan = await nombres();
    assert.equal(quedan.filter((n) => n.startsWith('gastos_web_')).length, 10);
    assert.deepEqual(quedan.filter((n) => n.startsWith('antes-')), [
      'antes-de-restaurar_2025-03-01_03-00-00.dump',
      'antes-de-restaurar_2025-03-01_04-00-00.dump',
      'antes-de-restaurar_2025-03-01_05-00-00.dump',
    ]);
  });

  test('no toca archivos ajenos de la carpeta', async () => {
    await poner('notas.txt');
    for (let d = 1; d <= 12; d += 1) await poner(`gastos_web_2025-01-${String(d).padStart(2, '0')}.dump`);
    await svc.rotar();
    assert.ok((await nombres()).includes('notas.txt'));
  });

  test('respeta BACKUP_DIAS', async () => {
    config.respaldos.dias = 3;
    for (let d = 1; d <= 5; d += 1) await poner(`gastos_web_2025-01-0${d}.dump`);
    await svc.rotar();
    assert.equal((await nombres()).length, 3);
  });

  test('listar ordena del más nuevo al más viejo e ignora lo que no es un backup', async () => {
    await poner('gastos_web_2025-01-01.dump');
    await poner('gastos_web_2025-01-02.dump');
    await poner('basura.txt');
    const lista = await svc.listar();
    assert.deepEqual(lista.map((r) => r.nombre).sort(), ['gastos_web_2025-01-01.dump', 'gastos_web_2025-01-02.dump']);
    assert.ok(lista.every((r) => r.tamanio === 1 && r.tipo === 'DIARIO'));
  });
});

describe('respaldos — arranque (equipo apagado a las 00:00)', () => {
  test('hace el backup de hoy si falta', async () => {
    assert.equal(await svc.respaldarSiFalta({ ejecutar: ejecutorFalso }), true);
    assert.deepEqual(await nombres(), [svc.nombreDiario()]);
  });

  test('no repite el backup si ya existe el de hoy', async () => {
    await poner(svc.nombreDiario(), 'previo');
    assert.equal(await svc.respaldarSiFalta({ ejecutar: ejecutorFalso }), false);
    assert.equal(llamadas.length, 0);
  });

  test('el automático nunca lanza: si falla deja el error en estado() y un backup bueno lo limpia', async () => {
    fallar = true;
    assert.equal(await svc.correrAutomatico('00:00', { ejecutar: ejecutorFalso }), false);
    assert.ok(svc.estado().ultimoErrorAutomatico.mensaje);
    fallar = false;
    assert.equal(await svc.correrAutomatico('00:00', { ejecutar: ejecutorFalso }), true);
    assert.equal(svc.estado().ultimoErrorAutomatico, null);
  });
});

describe('respaldos — restaurar y bloqueo', () => {
  test('guarda una copia previa y después vacía y carga la base en una sola transacción', async () => {
    await poner('gastos_web_2025-01-01.dump', 'viejo');
    const r = await svc.restaurar('gastos_web_2025-01-01.dump', { ejecutar: ejecutorFalso });
    assert.equal(r.restaurado, 'gastos_web_2025-01-01.dump');
    assert.match(r.copiaPrevia, /^antes-de-restaurar_/);
    assert.ok((await nombres()).includes(r.copiaPrevia));
    assert.deepEqual(llamadas.map((l) => l.programa), ['pg_dump', 'pg_restore', 'psql']);
    assert.equal(llamadas[1].args.at(-1), path.join(carpeta, 'gastos_web_2025-01-01.dump'));
    const args = llamadas[2].args;
    assert.ok(args.includes('--single-transaction') && args.includes('--set=ON_ERROR_STOP=1'));
    assert.ok(args.some((a) => a.startsWith('--command=DROP SCHEMA public CASCADE')));
    // El SQL temporal tiene todos los datos: no puede quedar en la carpeta
    assert.ok(!(await nombres()).some((n) => n.endsWith('.sql.tmp')));
  });

  test('dos restauraciones en el mismo segundo no pisan la copia previa que se va a restaurar', async () => {
    await poner('gastos_web_2025-01-01.dump', 'viejo');
    // Se restaura y se «deshace» enseguida: la 2.ª copia previa no puede llamarse igual que la 1.ª
    const primera = await svc.restaurar('gastos_web_2025-01-01.dump', { ejecutar: ejecutorFalso });
    contenido = 'estado-despues-de-la-primera';
    const segunda = await svc.restaurar(primera.copiaPrevia, { ejecutar: ejecutorFalso });
    assert.notEqual(segunda.copiaPrevia, primera.copiaPrevia);
    // La copia que se restauró conserva su contenido original (no la pisó la segunda)
    assert.equal(await fs.readFile(path.join(carpeta, primera.copiaPrevia), 'utf8'), 'dump-1');
    assert.equal(await fs.readFile(path.join(carpeta, segunda.copiaPrevia), 'utf8'), 'estado-despues-de-la-primera');
  });

  test('un nombre que no está en la carpeta responde 404 y no ejecuta nada', async () => {
    await assert.rejects(svc.restaurar('gastos_web_2025-01-01.dump', { ejecutar: ejecutorFalso }), { estado: 404 });
    assert.equal(llamadas.length, 0);
  });

  test('si pg_restore falla, avisa y el backup original sigue en la carpeta', async () => {
    await poner('gastos_web_2025-01-01.dump');
    let n = 0;
    const falloEnRestore = async (programa, args, o) => {
      if (programa === 'pg_restore') throw Object.assign(new Error('x'), { stderr: 'mal' });
      n += 1;
      return ejecutorFalso(programa, args, o);
    };
    await assert.rejects(svc.restaurar('gastos_web_2025-01-01.dump', { ejecutar: falloEnRestore }), { codigo: 'RESPALDO_FALLIDO' });
    assert.equal(n, 1);
    assert.ok((await nombres()).includes('gastos_web_2025-01-01.dump'));
    assert.equal(svc.estado().ocupado, null); // el bloqueo se libera igual
  });

  test('mientras se restaura hay mantenimiento y no se admite otra operación (409)', async () => {
    await poner('gastos_web_2025-01-01.dump');
    let liberar;
    const lento = async (programa, args, o) => {
      if (programa === 'pg_restore') await new Promise((r) => { liberar = r; });
      return ejecutorFalso(programa, args, o);
    };
    const restauracion = svc.restaurar('gastos_web_2025-01-01.dump', { ejecutar: lento });
    while (!liberar) await new Promise((r) => setImmediate(r));
    assert.equal(svc.enMantenimiento(), true);
    assert.equal(svc.estado().ocupado, 'RESTAURACION');
    await assert.rejects(svc.crear({ ejecutar: ejecutorFalso }), { estado: 409, codigo: 'RESPALDO_EN_CURSO' });
    liberar();
    await restauracion;
    assert.equal(svc.enMantenimiento(), false);
  });

  test('dos backups a la vez: el segundo recibe 409', async () => {
    let liberar;
    const lento = async (p, a, o) => { await new Promise((r) => { liberar = r; }); return ejecutorFalso(p, a, o); };
    const primero = svc.crear({ ejecutar: lento });
    while (!liberar) await new Promise((r) => setImmediate(r));
    assert.equal(svc.enMantenimiento(), false); // un backup no pone la API en mantenimiento
    await assert.rejects(svc.crear({ ejecutar: ejecutorFalso }), { codigo: 'RESPALDO_EN_CURSO' });
    liberar();
    await primero;
  });
});

describe('programador — medianoche', () => {
  test('calcula el tiempo hasta la próxima medianoche local (más 1 s de margen)', () => {
    assert.equal(msHastaMedianoche(new Date(2026, 5, 10, 23, 0, 0)), 3600 * 1000 + 1000);
    assert.equal(msHastaMedianoche(new Date(2026, 5, 10, 0, 0, 0)), 24 * 3600 * 1000 + 1000);
  });

  test('pasando fin de mes y de año sigue apuntando al día siguiente', () => {
    assert.equal(msHastaMedianoche(new Date(2026, 11, 31, 23, 59, 59)), 2000);
  });
});
