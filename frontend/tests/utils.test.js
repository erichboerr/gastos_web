// Utilidades de formato: dinero y fechas (todo como texto, sin Date ni floats).
import { describe, expect, test } from 'vitest';
import { formatearNumero, formatearPesos } from '../src/utils/dinero.js';
import { formatearFecha, hoy, mesActual, nombreDeMes, sumarMeses } from '../src/utils/fechas.js';
import { mensajeDeError } from '../src/utils/errores.js';

describe('dinero', () => {
  test('separador de miles y coma decimal', () => {
    expect(formatearNumero('1234567.5')).toBe('1.234.567,50');
    expect(formatearNumero('0.00')).toBe('0,00');
    expect(formatearNumero('999.99')).toBe('999,99');
    expect(formatearNumero('9999999999.99')).toBe('9.999.999.999,99');
  });
  test('pesos y negativos (devoluciones)', () => {
    expect(formatearPesos('1489289.71')).toBe('$ 1.489.289,71');
    expect(formatearPesos('-1000.00')).toBe('-$ 1.000,00');
  });
  test('valores no numéricos no rompen la pantalla', () => {
    expect(formatearPesos(null)).toBe('–');
    expect(formatearPesos('abc')).toBe('–');
  });
});

describe('fechas', () => {
  test('formatear sin pasar por Date (no se corre un día)', () => {
    expect(formatearFecha('2026-11-30')).toBe('30/11/2026');
    expect(formatearFecha(undefined)).toBe('–');
  });
  test('nombre de mes', () => {
    expect(nombreDeMes('2026-11')).toBe('noviembre de 2026');
    expect(nombreDeMes('2026-12-01')).toBe('diciembre de 2026');
  });
  test('sumar meses cruza el año', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01');
    expect(sumarMeses('2026-01', -1)).toBe('2025-12');
  });
  test('hoy y mes actual tienen el formato de la API', () => {
    expect(hoy()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mesActual()).toMatch(/^\d{4}-\d{2}$/);
  });
});

describe('mensajeDeError', () => {
  test('usa los detalles del backend, luego el mensaje, luego el de red', () => {
    const con = (data) => ({ isAxiosError: true, response: { data } });
    expect(mensajeDeError(con({ error: 'Datos inválidos', detalles: ['a', 'b'] }))).toBe('a. b');
    expect(mensajeDeError(con({ error: 'Credenciales inválidas' }))).toBe('Credenciales inválidas');
    expect(mensajeDeError({ isAxiosError: true })).toMatch(/No se pudo conectar/);
    expect(mensajeDeError(new Error('x'), 'por defecto')).toBe('por defecto');
  });
});
