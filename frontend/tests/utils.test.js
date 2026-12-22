// Utilidades de formato: dinero y fechas (todo como texto, sin Date ni floats).
import { describe, expect, test } from 'vitest';
import { esMayorQue, formatearNumero, formatearPesos } from '../src/utils/dinero.js';
import { escalaEje, rotuloEje } from '../src/utils/escala.js';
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
  test('esMayorQue compara en centavos, sin errores de punto flotante', () => {
    expect(esMayorQue('850000.01', '850000.00')).toBe(true);
    expect(esMayorQue('850000', '850000.00')).toBe(false); // igual: no es mayor
    expect(esMayorQue('0.3', '0.30')).toBe(false);
    expect(esMayorQue('0.1', '0.09')).toBe(true);
    expect(esMayorQue('9999999999.99', '9999999999.98')).toBe(true);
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

describe('escalaEje (eje vertical de los gráficos)', () => {
  test('elige pasos redondos de 1, 2 o 5 × 10^n con a lo sumo 6 tramos', () => {
    expect(escalaEje(45000)).toMatchObject({ paso: 10000, tope: 50000 });
    expect(escalaEje(91000)).toMatchObject({ paso: 20000, tope: 100000 });
    expect(escalaEje(109000)).toMatchObject({ paso: 20000, tope: 120000 });
    expect(escalaEje(60000)).toMatchObject({ paso: 10000, tope: 60000 });
    expect(escalaEje(8500)).toMatchObject({ paso: 2000, tope: 10000 });
    expect(escalaEje(1250000)).toMatchObject({ paso: 500000, tope: 1500000 });
  });

  test('las marcas van de 0 al tope y el tope nunca queda por debajo del máximo', () => {
    expect(escalaEje(45000).marcas).toEqual([0, 10000, 20000, 30000, 40000, 50000]);
    for (const m of [1, 7, 99, 100, 101, 12345, 987654, 5000000]) {
      const { tope, marcas, paso } = escalaEje(m);
      expect(tope).toBeGreaterThanOrEqual(m);
      expect(marcas.length - 1).toBeLessThanOrEqual(6);
      expect(marcas.at(-1)).toBe(tope);
      expect(tope % paso).toBe(0);
    }
  });

  test('sin valores positivos solo hay la marca 0', () => {
    expect(escalaEje(0)).toEqual({ paso: 0, tope: 0, marcas: [0] });
    expect(escalaEje(-5).marcas).toEqual([0]);
  });

  test('los rótulos usan punto de miles y sin decimales', () => {
    expect(rotuloEje(10000)).toBe('10.000');
    expect(rotuloEje(1500000)).toBe('1.500.000');
    expect(rotuloEje(0)).toBe('0');
  });
});
