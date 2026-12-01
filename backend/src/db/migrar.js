// Ejecutor de migraciones SQL, sin dependencias extra.
//   node src/db/migrar.js up        aplica las migraciones pendientes
//   node src/db/migrar.js down      revierte la última aplicada
//   node src/db/migrar.js reset     revierte todas y vuelve a aplicarlas (solo desarrollo/test)
// Convención de archivos en /migrations:  NNN_nombre.up.sql  y  NNN_nombre.down.sql
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sequelize } from './sequelize.js';

const carpeta = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

// Crea la tabla que recuerda qué migraciones ya se aplicaron
async function asegurarTablaControl() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS schema_migraciones (
      nombre     TEXT PRIMARY KEY,
      aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
}

// Lista los nombres base (sin .up.sql) en orden
async function listarMigraciones() {
  const archivos = await readdir(carpeta);
  return archivos
    .filter((a) => a.endsWith('.up.sql'))
    .map((a) => a.replace('.up.sql', ''))
    .sort();
}

async function aplicadas() {
  const [filas] = await sequelize.query('SELECT nombre FROM schema_migraciones ORDER BY nombre');
  return filas.map((f) => f.nombre);
}

// Cada migración corre en su propia transacción: o se aplica entera o no se aplica
async function ejecutar(nombre, sentido) {
  const sql = await readFile(path.join(carpeta, `${nombre}.${sentido}.sql`), 'utf8');
  await sequelize.transaction(async (t) => {
    await sequelize.query(sql, { transaction: t });
    if (sentido === 'up') {
      await sequelize.query('INSERT INTO schema_migraciones (nombre) VALUES (:nombre)',
        { replacements: { nombre }, transaction: t });
    } else {
      await sequelize.query('DELETE FROM schema_migraciones WHERE nombre = :nombre',
        { replacements: { nombre }, transaction: t });
    }
  });
}

export async function migrarArriba() {
  await asegurarTablaControl();
  const hechas = new Set(await aplicadas());
  const aplicadasAhora = [];
  for (const nombre of await listarMigraciones()) {
    if (hechas.has(nombre)) continue;
    await ejecutar(nombre, 'up');
    aplicadasAhora.push(nombre);
  }
  return aplicadasAhora;
}

export async function revertirUltima() {
  await asegurarTablaControl();
  const hechas = await aplicadas();
  const ultima = hechas[hechas.length - 1];
  if (!ultima) return null;
  await ejecutar(ultima, 'down');
  return ultima;
}

export async function reset() {
  while (await revertirUltima()) { /* sigue hasta dejar la base sin migraciones */ }
  return migrarArriba();
}

// --- Ejecución por línea de comandos (solo si se invoca este archivo directamente) ---
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const comando = process.argv[2];
  try {
    if (comando === 'up') {
      const hechas = await migrarArriba();
      console.log(hechas.length ? `Aplicadas: ${hechas.join(', ')}` : 'No hay migraciones pendientes');
    } else if (comando === 'down') {
      const rev = await revertirUltima();
      console.log(rev ? `Revertida: ${rev}` : 'No hay migraciones para revertir');
    } else if (comando === 'reset') {
      await reset();
      console.log('Base reiniciada y migraciones aplicadas');
    } else {
      console.log('Uso: node src/db/migrar.js up | down | reset');
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Error en la migración:', err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}
