// Respaldos de la base con pg_dump / pg_restore / psql, para la pantalla «Respaldos» (solo ADMIN) y para el
// programador automático de las 00:00.
//
// Reglas (sprint 16):
//   · UN archivo por día: gastos_web_AAAA-MM-DD.dump. Un backup manual del mismo día pisa al anterior.
//   · Se conservan los últimos `config.respaldos.dias` archivos diarios (10); los más viejos se borran solos.
//   · Restaurar guarda ANTES una copia de lo que hay (antes-de-restaurar_AAAA-MM-DD_HH-MM-SS.dump), que queda
//     fuera de la rotación de 10 días (se conservan las últimas 3), y bloquea la API con 503 mientras dura.
//   · Las operaciones son EXCLUYENTES: no se puede hacer un backup mientras se restaura ni dos a la vez.
//   · El cliente nunca manda una ruta: solo el nombre de un archivo, que debe estar en la lista real de la carpeta.
//
// Seguridad: los programas se ejecutan SIN shell (execFile) y la contraseña de la base viaja por la variable
// de entorno PGPASSWORD, nunca en los argumentos ni en los logs.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { config } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, conflicto, noEncontrado } from '../utils/errores.js';

const execFileP = promisify(execFile);

// ---------------------------------------------------------------- Nombres de archivo
export const PREFIJO_DIARIO = 'gastos_web_';
export const PREFIJO_PREVIO = 'antes-de-restaurar_';
// Únicos nombres que la aplicación reconoce, lista o toca dentro de la carpeta
export const NOMBRE_VALIDO = /^(gastos_web_\d{4}-\d{2}-\d{2}|antes-de-restaurar_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})\.dump$/;
// Cuántas copias «antes de restaurar» se conservan
export const COPIAS_PREVIAS = 3;
// Tope de tiempo para un pg_dump / pg_restore (una base hogareña tarda segundos)
const TIEMPO_MAXIMO_MS = 10 * 60 * 1000;

const dos = (n) => String(n).padStart(2, '0');
// Fecha y hora LOCALES del servidor (el «día» del backup es el del reloj del mini PC)
export const fechaLocal = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const horaLocal = (d) => `${dos(d.getHours())}-${dos(d.getMinutes())}-${dos(d.getSeconds())}`;

export const nombreDiario = (d = new Date()) => `${PREFIJO_DIARIO}${fechaLocal(d)}.dump`;
export const nombrePrevio = (d = new Date()) => `${PREFIJO_PREVIO}${fechaLocal(d)}_${horaLocal(d)}.dump`;
// 'DIARIO' (automático o manual del día) o 'PREVIO' (copia de seguridad hecha antes de restaurar)
export const tipoDe = (nombre) => (nombre.startsWith(PREFIJO_PREVIO) ? 'PREVIO' : 'DIARIO');

const carpeta = () => config.respaldos.carpeta;

// ---------------------------------------------------------------- Exclusión mutua
let enCurso = null; // 'RESPALDO' | 'RESTAURACION' | null
let ultimoErrorAutomatico = null; // { fecha, mensaje } del último backup automático que falló

// true mientras se restaura: la API responde 503 a todo lo demás (ver middlewares/mantenimiento.js)
export const enMantenimiento = () => enCurso === 'RESTAURACION';

// Estado que muestra la pantalla: si hay algo en curso y si el último automático falló
export const estado = () => ({ ocupado: enCurso, ultimoErrorAutomatico });

// Ejecuta `tarea` solo si no hay otra operación en curso; si no, responde 409
export async function conBloqueo(tipo, tarea) {
  if (enCurso) {
    throw conflicto(
      enCurso === 'RESTAURACION'
        ? 'Se está restaurando un backup: esperá a que termine'
        : 'Ya hay un backup en curso: esperá a que termine',
      'RESPALDO_EN_CURSO',
    );
  }
  enCurso = tipo;
  try {
    return await tarea();
  } finally {
    enCurso = null;
  }
}

// ---------------------------------------------------------------- pg_dump / pg_restore / psql
// Ruta del programa: dentro de PG_BIN_DIR si está configurada; si no, el nombre pelado (usa el PATH)
const programa = (nombre) => path.join(config.respaldos.carpetaPg, nombre);

// Parámetros de conexión comunes; --no-password evita que el programa se quede esperando una contraseña
const conexion = () => [
  `--host=${config.db.host}`,
  `--port=${config.db.puerto}`,
  `--username=${config.db.usuario}`,
  `--dbname=${config.db.nombre}`,
  '--no-password',
];

// Corre un programa de PostgreSQL. `ejecutar` es execFile promisificado (los tests inyectan uno falso).
async function correrPg(nombre, argumentos, ejecutar, accion) {
  try {
    await ejecutar(programa(nombre), argumentos, {
      env: { ...process.env, PGPASSWORD: config.db.password },
      timeout: TIEMPO_MAXIMO_MS,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    });
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new AppError(500, `No se encontró ${nombre}. Instalá las herramientas cliente de PostgreSQL o indicá su carpeta en PG_BIN_DIR`, {
        codigo: 'HERRAMIENTA_NO_ENCONTRADA',
      });
    }
    // El detalle técnico va al log del servidor; al cliente, un mensaje genérico
    logger.error(`${nombre} falló: ${String(err.stderr || err.message).trim()}`);
    throw new AppError(500, `${accion}: revisá el log del servidor`, { codigo: 'RESPALDO_FALLIDO' });
  }
}

// Datos de un archivo de la carpeta (null si desapareció mientras se leía, por ejemplo por la rotación)
async function infoDe(nombre) {
  try {
    const st = await fs.stat(path.join(carpeta(), nombre));
    return { nombre, tipo: tipoDe(nombre), fecha: st.mtime.toISOString(), tamanio: st.size };
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

// Vuelca la base a `nombre`. Escribe en un .tmp y lo renombra al final: si pg_dump falla, el archivo
// anterior (el backup bueno del día) queda intacto y no se deja un archivo a medias.
async function volcar(nombre, ejecutar) {
  await fs.mkdir(carpeta(), { recursive: true });
  const destino = path.join(carpeta(), nombre);
  const temporal = `${destino}.tmp`;
  try {
    await correrPg('pg_dump', ['--format=custom', ...conexion(), `--file=${temporal}`], ejecutar, 'No se pudo hacer el backup');
    await fs.rename(temporal, destino); // pisa el archivo del mismo día, si existe
  } catch (err) {
    await fs.rm(temporal, { force: true });
    throw err;
  }
  return infoDe(nombre);
}

// ---------------------------------------------------------------- API del servicio
// Archivos de la carpeta que la aplicación reconoce, del más nuevo al más viejo
export async function listar() {
  let nombres;
  try {
    nombres = await fs.readdir(carpeta());
  } catch (err) {
    if (err.code === 'ENOENT') return []; // todavía no se hizo ningún backup
    throw err;
  }
  const info = await Promise.all(nombres.filter((n) => NOMBRE_VALIDO.test(n)).map(infoDe));
  return info
    .filter(Boolean)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.nombre.localeCompare(a.nombre));
}

// Borra lo que sobra: de los diarios, todo salvo los últimos `dias`; de los previos, todo salvo los últimos 3.
// El criterio es por cantidad de archivos y no por antigüedad: si el equipo estuvo apagado una semana,
// no se pierden los únicos backups que existen. Devuelve los nombres borrados.
export async function rotar() {
  let nombres;
  try {
    nombres = (await fs.readdir(carpeta())).filter((n) => NOMBRE_VALIDO.test(n));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  // El nombre lleva la fecha, así que ordenar por nombre es ordenar por día
  const masNuevosPrimero = (tipo) => nombres.filter((n) => tipoDe(n) === tipo).sort().reverse();
  const sobran = [
    ...masNuevosPrimero('DIARIO').slice(config.respaldos.dias),
    ...masNuevosPrimero('PREVIO').slice(COPIAS_PREVIAS),
  ];
  await Promise.all(sobran.map((n) => fs.rm(path.join(carpeta(), n), { force: true })));
  return sobran;
}

// La rotación es secundaria: si falla (permisos, por ejemplo) el backup igual está hecho y no se reporta como error
async function rotarSinFallar() {
  try {
    await rotar();
  } catch (err) {
    logger.error(`No se pudo rotar los backups: ${err.message}`);
  }
}

// Backup del día (manual o automático): pisa el archivo de hoy y rota
export function crear({ ejecutar = execFileP } = {}) {
  return conBloqueo('RESPALDO', async () => {
    const info = await volcar(nombreDiario(), ejecutar);
    ultimoErrorAutomatico = null; // hay un backup nuevo: el aviso de la falla anterior ya no corresponde
    await rotarSinFallar();
    return info;
  });
}

// Se ejecuta antes de cargar el backup: vacía la base por completo. `pg_restore --clean` no alcanza porque solo
// borra lo que figura en el backup: una tabla creada por una migración posterior hacía fallar la restauración
// (si dependía de otra) o quedaba huérfana. El esquema vuelve a quedar con su dueño original.
const VACIAR_ESQUEMA = 'DROP SCHEMA public CASCADE; CREATE SCHEMA public; ALTER SCHEMA public OWNER TO pg_database_owner;';

// Carga el archivo en la base. pg_restore solo lo convierte a SQL (en un temporal) y psql vacía el esquema y
// aplica ese SQL en UNA transacción: si algo falla, la base queda como estaba.
async function cargar(archivo, ejecutar) {
  const sql = path.join(carpeta(), 'restauracion.sql.tmp'); // no cumple NOMBRE_VALIDO: nunca se lista
  const accion = 'No se pudo restaurar el backup';
  try {
    await correrPg('pg_restore', ['--no-owner', '--no-privileges', '--no-comments', `--file=${sql}`, archivo], ejecutar, accion);
    await correrPg('psql', [
      '--no-psqlrc', '--quiet', '--single-transaction', '--set=ON_ERROR_STOP=1',
      ...conexion(),
      `--command=${VACIAR_ESQUEMA}`,
      `--file=${sql}`,
    ], ejecutar, accion);
  } finally {
    await fs.rm(sql, { force: true }); // contiene todos los datos en texto plano
  }
}

// Restaura el backup `nombre` (debe estar en la carpeta). Pasos: validar → copia de seguridad de lo actual →
// reemplazar la base en UNA transacción → rotar copias previas.
export function restaurar(nombre, { ejecutar = execFileP } = {}) {
  return conBloqueo('RESTAURACION', async () => {
    // Solo se acepta un archivo que figure en la carpeta: así no hay forma de apuntar a otra ruta
    const existentes = new Set((await listar()).map((r) => r.nombre));
    if (!existentes.has(nombre)) throw noEncontrado('Ese backup no existe en la carpeta');

    // El nombre de la copia previa llega hasta el segundo: si ya existe una (dos restauraciones seguidas,
    // p. ej. «deshacer» enseguida), se corre un segundo para no pisar justo el archivo que se va a restaurar
    let momento = new Date();
    while (existentes.has(nombrePrevio(momento))) momento = new Date(momento.getTime() + 1000);
    const copiaPrevia = await volcar(nombrePrevio(momento), ejecutar);
    await cargar(path.join(carpeta(), nombre), ejecutar);
    await rotarSinFallar();
    return { restaurado: nombre, copiaPrevia: copiaPrevia.nombre };
  });
}

// Hace el backup de hoy solo si todavía no existe (para cuando el equipo estaba apagado a las 00:00).
// Devuelve true si lo hizo.
export async function respaldarSiFalta({ ejecutar } = {}) {
  if ((await listar()).some((r) => r.nombre === nombreDiario())) return false;
  await crear({ ejecutar });
  return true;
}

// Corrida del programador: nunca lanza (no debe tumbar el servidor). Si falla, lo registra en el log y lo
// deja en `estado()` para que la pantalla avise.
export async function correrAutomatico(motivo, { soloSiFalta = false, ejecutar } = {}) {
  try {
    const hizo = soloSiFalta ? await respaldarSiFalta({ ejecutar }) : (await crear({ ejecutar }), true);
    if (hizo) logger.info(`Backup automático (${motivo}) realizado`);
    return hizo;
  } catch (err) {
    // Si justo había otra operación en curso no es una falla: ya se está haciendo un backup (o restaurando)
    if (err.codigo === 'RESPALDO_EN_CURSO') {
      logger.info(`Backup automático (${motivo}) omitido: ${err.message}`);
      return false;
    }
    ultimoErrorAutomatico = { fecha: new Date().toISOString(), mensaje: err.message };
    logger.error(`Backup automático (${motivo}) falló: ${err.message}`);
    return false;
  }
}
