// Escala "redonda" para el eje vertical de los gráficos: elige un paso de 1, 2, 5 × 10^n (1.000, 2.000, 5.000,
// 10.000, 20.000...) con a lo sumo 6 tramos hasta el máximo, y un tope que es múltiplo de ese paso.
// Ej.: máximo 45.000 → paso 10.000, tope 50.000 (marcas 0, 10.000 … 50.000); 91.000 → paso 20.000, tope 100.000.
// Es solo geometría (altura de las marcas): trabaja con números, nunca para mostrar un importe.
import { formatearNumero } from './dinero.js';

const MAX_TRAMOS = 6;

// → { paso, tope, marcas: [0, paso, 2·paso, … tope] }. Sin valores positivos devuelve solo la marca 0.
export function escalaEje(maximo) {
  if (!Number.isFinite(maximo) || maximo <= 0) return { paso: 0, tope: 0, marcas: [0] };
  let paso = 1;
  // Prueba 1, 2 y 5 en cada potencia de diez, de menor a mayor, hasta que el máximo entre en MAX_TRAMOS tramos
  for (let potencia = 1; ; potencia *= 10) {
    const candidato = [1, 2, 5].map((k) => k * potencia).find((p) => maximo / p <= MAX_TRAMOS);
    if (candidato) { paso = candidato; break; }
  }
  const tramos = Math.ceil(maximo / paso);
  return { paso, tope: tramos * paso, marcas: Array.from({ length: tramos + 1 }, (_, i) => i * paso) };
}

// 10000 → '10.000' (los pasos son enteros; para el rótulo no hacen falta los decimales)
export const rotuloEje = (n) => formatearNumero(String(Math.round(n))).replace(/,00$/, '');
