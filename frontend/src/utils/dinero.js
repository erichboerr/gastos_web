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
