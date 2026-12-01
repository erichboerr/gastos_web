// Generación de cuotas. Aritmética EXACTA en centavos con BigInt: nada de decimales de punto flotante,
// que con dinero producen errores de un centavo (0.1 + 0.2 ≠ 0.3).
//
// Regla (decisión de Erich, distinta de la app Java): cada cuota es monto/cuotas redondeado al centavo
// "half up" (el .5 se aleja de cero), y el RESIDUO del redondeo va en la PRIMERA cuota. Así la suma de
// las cuotas es siempre igual al monto.
//   100,00 en 3  →  33,34 / 33,33 / 33,33
// Los montos negativos (devoluciones) se reparten igual, con el signo conservado:
//   -2000,00 en 2 → -1000,00 / -1000,00
import { datosInvalidos } from './errores.js';

// '123.45' | 123.45 | '-0.5' → centavos como BigInt. Acepta hasta 2 decimales; cualquier otra cosa es error.
export function aCentavos(valor) {
  const texto = typeof valor === 'number' ? String(valor) : valor;
  const m = typeof texto === 'string' ? /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(texto.trim()) : null;
  if (!m) throw datosInvalidos('El monto debe tener como máximo 2 decimales', ['monto inválido']);
  const centavos = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0') || '0');
  return m[1] === '-' ? -centavos : centavos;
}

// centavos BigInt → '1234.50' (siempre con 2 decimales)
export function deCentavos(centavos) {
  const negativo = centavos < 0n;
  const abs = negativo ? -centavos : centavos;
  const texto = `${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
  return negativo ? `-${texto}` : texto;
}

// Devuelve los montos de las `cantidad` cuotas, como textos con 2 decimales (cuota 1 primero).
export function generarCuotas(monto, cantidad) {
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    throw datosInvalidos('La cantidad de cuotas debe ser un entero de 1 en adelante', ['cuotas inválidas']);
  }
  const total = aCentavos(monto);
  if (total === 0n) throw datosInvalidos('El monto no puede ser cero', ['monto inválido']);

  const n = BigInt(cantidad);
  const signo = total < 0n ? -1n : 1n;
  const abs = total * signo;

  // Redondeo half up sobre el valor absoluto: floor((2·abs + n) / 2n). Con el signo aplicado después
  // equivale al HALF_UP de BigDecimal de Java (el .5 se redondea alejándose de cero).
  const cuotaAbs = (2n * abs + n) / (2n * n);
  const cuota = cuotaAbs * signo;
  const residuo = total - cuota * n;

  if (cuota === 0n) {
    throw datosInvalidos('El monto es demasiado chico para esa cantidad de cuotas', ['monto muy chico']);
  }
  const montos = Array.from({ length: cantidad }, () => cuota);
  montos[0] += residuo;
  // La cuota 1 puede haber quedado en cero si el residuo la compensa: tampoco es válida
  if (montos[0] === 0n) {
    throw datosInvalidos('El monto es demasiado chico para esa cantidad de cuotas', ['monto muy chico']);
  }
  return montos.map(deCentavos);
}
