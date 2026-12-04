// Utilidades de texto para el catálogo compartido.

// Normaliza un nombre del catálogo: sin espacios de más y en mayúsculas ("  mercado   libre " → "MERCADO LIBRE").
// Los acentos y la Ñ se conservan. Así el catálogo se ve parejo y no hay "Coto" y "COTO" como cosas distintas.
export const normalizarNombre = (texto) =>
  texto.trim().replace(/\s+/g, ' ').toLocaleUpperCase('es');

// Escapa % _ \ para usar un texto del usuario dentro de un LIKE sin que actúen como comodines
export const escaparLike = (texto) => texto.replace(/[\\%_]/g, '\\$&');
