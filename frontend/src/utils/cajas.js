// Textos compartidos por las pantallas de la caja de ahorro.

// Concepto con el que se carga el saldo inicial al crear una caja (igual que lo documenta el backend)
export const CONCEPTO_SALDO_INICIAL = 'SALDO INICIAL';

// Título del diálogo de un movimiento. `sentido` es 'ENTRADA' (depósito) o 'SALIDA' (retiro);
// con `movimiento` se está editando uno existente.
export function tituloDeMovimiento(caja, sentido, movimiento) {
  const retiro = sentido === 'SALIDA';
  if (movimiento) return retiro ? 'Editar retiro' : 'Editar depósito';
  return `${retiro ? 'Retirar de' : 'Depositar en'} ${caja.nombre}`;
}
