// Programador del backup automático: todos los días a las 00:00 (hora local del servidor), sin dependencias.
// Además, al arrancar hace el backup de hoy si todavía no existe (por si el equipo estaba apagado a las 00:00).
import { logger } from '../config/logger.js';
import { correrAutomatico } from './respaldosService.js';

// Margen para caer ya en el día nuevo aunque el temporizador se dispare unos milisegundos antes
const MARGEN_MS = 1000;
// setTimeout no admite más de ~24,8 días; un día entero entra de sobra
let temporizador = null;

// Milisegundos que faltan hasta la próxima medianoche local (usa el constructor local: respeta el horario de verano)
export function msHastaMedianoche(ahora = new Date()) {
  const proxima = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, 0, 0, 0, 0);
  return proxima.getTime() - ahora.getTime() + MARGEN_MS;
}

// Programa la próxima corrida; al ejecutarse, hace el backup y se vuelve a programar solo
function programar() {
  temporizador = setTimeout(async () => {
    await correrAutomatico('00:00'); // nunca lanza
    programar();
  }, msHastaMedianoche());
  temporizador.unref(); // no impide que el proceso termine
}

// Arranca el programador. La puesta al día del arranque no bloquea el inicio del servidor.
export function iniciarProgramador() {
  detenerProgramador();
  programar();
  correrAutomatico('al iniciar', { soloSiFalta: true });
  logger.info('Backup automático programado a las 00:00');
}

export function detenerProgramador() {
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
}
