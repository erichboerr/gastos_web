// Fechas como TEXTO 'AAAA-MM-DD' / 'AAAA-MM', igual que la API. Nunca usar new Date('2026-11-30'):
// ese texto se interpreta como UTC y en Argentina (UTC-3) mostraría el día anterior.

const dos = (n) => String(n).padStart(2, '0');

// Hoy en la hora local del dispositivo, 'AAAA-MM-DD'
export function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

// Mes actual local, 'AAAA-MM'
export const mesActual = () => hoy().slice(0, 7);

// '2026-12' + 1 → '2027-01'
export function sumarMeses(anioMes, cantidad) {
  const [anio, mes] = anioMes.split('-').map(Number);
  const total = anio * 12 + (mes - 1) + cantidad;
  return `${Math.floor(total / 12)}-${dos((total % 12) + 1)}`;
}

// '2026-11-30' → '30/11/2026'
export function formatearFecha(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '–';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
  'octubre', 'noviembre', 'diciembre'];

// '2026-11' (o '2026-11-01') → 'noviembre de 2026'
export function nombreDeMes(mes) {
  const m = /^(\d{4})-(\d{2})/.exec(mes ?? '');
  return m ? `${MESES[Number(m[2]) - 1]} de ${m[1]}` : '–';
}
