// Fechas "sin hora" (DATEONLY): se manejan siempre como texto 'YYYY-MM-DD' y nunca como objetos Date,
// para que la zona horaria del servidor no pueda correr un día. Todo el cálculo usa UTC.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const ANIO_MIN = 2000; // rango razonable: atrapa errores de tipeo como 2062 o 0026
const ANIO_MAX = 2100;

// true si es una fecha real del calendario (rechaza 2026-02-30, 2026-13-01, 2027-02-29...)
export function esFechaISO(texto) {
  if (typeof texto !== 'string') return false;
  const m = ISO.exec(texto);
  if (!m) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (anio < ANIO_MIN || anio > ANIO_MAX) return false;
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  return f.getUTCFullYear() === anio && f.getUTCMonth() === mes - 1 && f.getUTCDate() === dia;
}

// '2026-11-26' → '2026-11' (el mes como "año-mes", cómodo para comparar como texto)
export const mesDeFecha = (fecha) => fecha.slice(0, 7);

// '2026-11-26' → '2026-11-01'
export const primerDiaDelMes = (fecha) => `${mesDeFecha(fecha)}-01`;

// '2026-12' + 1 → '2027-01'
export function sumarMeses(anioMes, cantidad) {
  const [anio, mes] = anioMes.split('-').map(Number);
  const total = anio * 12 + (mes - 1) + cantidad;
  const nuevoAnio = Math.floor(total / 12);
  const nuevoMes = (total % 12) + 1;
  return `${nuevoAnio}-${String(nuevoMes).padStart(2, '0')}`;
}
