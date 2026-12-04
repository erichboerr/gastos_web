// Auditoría básica: deja en el log una línea por cada evento de seguridad importante (quién, qué y desde dónde).
// Formato:  AUDITORIA EVENTO clave=valor clave=valor
// Reglas: NUNCA se registran contraseñas, tokens ni hashes. Solo se aceptan los campos de CAMPOS_PERMITIDOS,
// así que aunque alguien pase un dato de más por descuido (ej.: `password`), no llega al log.
import { logger } from '../config/logger.js';

// Eventos que existen (el resto de los textos se rechaza: evita errores de tipeo en los nombres)
export const EVENTOS = Object.freeze({
  LOGIN_OK: 'LOGIN_OK',
  LOGIN_FALLIDO: 'LOGIN_FALLIDO',
  LOGIN_BLOQUEADO: 'LOGIN_BLOQUEADO',
  SESIONES_CERRADAS_POR_REUTILIZACION: 'SESIONES_CERRADAS_POR_REUTILIZACION',
  PASSWORD_CAMBIADA: 'PASSWORD_CAMBIADA',
  USUARIO_CREADO: 'USUARIO_CREADO',
  USUARIO_DESACTIVADO: 'USUARIO_DESACTIVADO',
  USUARIO_REACTIVADO: 'USUARIO_REACTIVADO',
  PASSWORD_BLANQUEADA: 'PASSWORD_BLANQUEADA',
  RESPALDO_MANUAL: 'RESPALDO_MANUAL',
  RESPALDO_RESTAURADO: 'RESPALDO_RESTAURADO',
});

// Campos que pueden figurar en una línea de auditoría
const CAMPOS_PERMITIDOS = ['usuarioId', 'username', 'actorId', 'ip', 'motivo', 'archivo', 'copiaPrevia'];

// Los textos se limpian: sin saltos de línea ni espacios (no se puede falsificar una línea de log)
// y con un largo máximo
const limpiar = (valor) => String(valor).replace(/[^\p{L}\p{N}_.:@/-]/gu, '_').slice(0, 80);

// Dónde se escribe. Es un objeto para que los tests puedan reemplazarlo y leer lo registrado.
export const destino = { escribir: (linea) => logger.info(linea) };

// Registra un evento. `datos` solo admite los campos permitidos; los vacíos se omiten.
export function auditar(evento, datos = {}) {
  if (!EVENTOS[evento]) throw new Error(`Evento de auditoría desconocido: ${evento}`);
  const campos = CAMPOS_PERMITIDOS
    .filter((c) => datos[c] !== undefined && datos[c] !== null && datos[c] !== '')
    .map((c) => `${c}=${limpiar(datos[c])}`);
  destino.escribir(['AUDITORIA', evento, ...campos].join(' '));
}
