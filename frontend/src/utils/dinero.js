// Formato de dinero para mostrar. Los importes llegan de la API como TEXTO con 2 decimales ('1234.50',
// '-20.00'): se formatean con texto, sin pasar por números de punto flotante.

// '1234567.5' → '1.234.567,50'  (sin símbolo)
export function formatearNumero(importe) {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(importe ?? '').trim());
  if (!m) return '–';
  const [, signo, enteros, decimales = ''] = m;
  const miles = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${signo}${miles},${decimales.padEnd(2, '0')}`;
}

// '1234.5' → '$ 1.234,50'; los negativos llevan el signo adelante: '-$ 20,00'
export function formatearPesos(importe) {
  const numero = formatearNumero(importe);
  if (numero === '–') return numero;
  return numero.startsWith('-') ? `-$ ${numero.slice(1)}` : `$ ${numero}`;
}

// ¿El importe de la API ('12.50') es mayor que cero? Se decide mirando el texto, sin pasar por Number.
export const esPositivo = (importe) => /^\d+(\.\d+)?$/.test(String(importe ?? '').trim()) && /[1-9]/.test(String(importe));

// Lo que escribe la persona en un campo de monto → texto para la API ('1234.5'), o null si no es válido.
// Acepta coma o punto decimal, hasta 2 decimales y signo menos (devoluciones). No acepta separador de miles.
export function parsearMonto(texto) {
  const m = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/.exec(String(texto ?? '').trim());
  if (!m) return null;
  return `${m[1]}${m[2]}${m[3] ? `.${m[3]}` : ''}`;
}

// '123.45' → centavos (BigInt)
const aCentavos = (monto) => {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(monto);
  const c = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0') || '0');
  return m[1] ? -c : c;
};

const deCentavos = (c) => {
  const abs = c < 0n ? -c : c;
  return `${c < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
};

// ¿El importe `a` es mayor que `b`? Ambos son textos con hasta 2 decimales ('250000.5', '850.00').
// Se compara en centavos, sin pasar por Number (por ejemplo, para avisar que un retiro supera el saldo).
export const esMayorQue = (a, b) => aCentavos(a) > aCentavos(b);

// Vista previa del reparto en cuotas. MISMA regla que el backend (`utils/cuotas.js`): half up al centavo y
// el residuo en la primera cuota. Devuelve { primera, demas } como textos, o null si no se puede repartir.
export function repartirEnCuotas(monto, cuotas) {
  if (!monto || !Number.isInteger(cuotas) || cuotas < 1) return null;
  const total = aCentavos(monto);
  if (total === 0n) return null;
  const n = BigInt(cuotas);
  const signo = total < 0n ? -1n : 1n;
  const cuota = ((2n * total * signo + n) / (2n * n)) * signo;
  if (cuota === 0n) return null;
  return { primera: deCentavos(cuota + (total - cuota * n)), demas: deCentavos(cuota) };
}

// Tamaño de un archivo: 1536 → '1,5 KB'; 3145728 → '3,0 MB' (coma decimal, como el resto de la app)
export function formatearTamano(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '–';
  if (n < 1024) return `${n} B`;
  const unidades = ['KB', 'MB', 'GB'];
  let valor = n / 1024;
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) { valor /= 1024; i += 1; }
  return `${valor.toFixed(1).replace('.', ',')} ${unidades[i]}`;
}
