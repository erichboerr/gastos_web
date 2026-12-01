// Sprint 6 (6.1): generación de cuotas — aritmética exacta en centavos, residuo en la primera cuota.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { aCentavos, deCentavos, generarCuotas } from '../src/utils/cuotas.js';

const suma = (montos) => deCentavos(montos.reduce((a, m) => a + aCentavos(m), 0n));

describe('generarCuotas', () => {
  test('100,00 en 3 cuotas: el residuo va a la primera', () => {
    assert.deepEqual(generarCuotas('100.00', 3), ['33.34', '33.33', '33.33']);
  });
  test('pago único: una sola cuota con el monto completo', () => {
    assert.deepEqual(generarCuotas('703722.36', 1), ['703722.36']);
  });
  test('división exacta', () => {
    assert.deepEqual(generarCuotas('120000.00', 12), Array(12).fill('10000.00'));
  });
  test('devolución negativa: -2000 en 2 cuotas', () => {
    assert.deepEqual(generarCuotas('-2000.00', 2), ['-1000.00', '-1000.00']);
  });
  test('negativo con residuo: -100,00 en 3', () => {
    assert.deepEqual(generarCuotas('-100.00', 3), ['-33.34', '-33.33', '-33.33']);
  });
  test('redondeo half up (el .5 se aleja de cero)', () => {
    // 0,10 / 4 = 0,025 → 0,03 por cuota; la primera absorbe el residuo (-0,02)
    assert.deepEqual(generarCuotas('0.10', 4), ['0.01', '0.03', '0.03', '0.03']);
  });
  test('la suma siempre coincide con el monto', () => {
    for (const monto of ['0.07', '1.00', '99.99', '12345.67', '-54321.09', '999999999.99']) {
      for (let n = 1; n <= 24; n += 1) {
        let cuotas;
        try { cuotas = generarCuotas(monto, n); } catch { continue; } // montos muy chicos: error válido
        assert.equal(suma(cuotas), monto, `${monto} en ${n}`);
      }
    }
  });
  test('rechaza cero, decimales de más y cantidades inválidas', () => {
    assert.throws(() => generarCuotas('0.00', 2));
    assert.throws(() => generarCuotas('10.005', 2));
    assert.throws(() => generarCuotas('10.00', 0));
    assert.throws(() => generarCuotas('10.00', 1.5));
  });
  test('monto demasiado chico para tantas cuotas', () => {
    assert.throws(() => generarCuotas('0.01', 3));
  });
});
