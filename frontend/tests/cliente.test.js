// Capa de red: renovación automática del access token, sin que el usuario vea el error.
// Se simula el servidor con un "adaptador" de Axios (no hay red real).
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cliente, clienteSinInterceptores } from '../src/api/cliente.js';
import { limpiarToken, obtenerToken, ponerToken, suscribir } from '../src/api/sesion.js';

// Respuesta o error con la forma que arma Axios
const ok = (config, data = {}, status = 200) => Promise.resolve({ data, status, statusText: '', headers: {}, config });
const falla = (config, status, data) => Promise.reject(
  new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, {}, { status, data, headers: {}, config }),
);

let llamadas;
let eventos;
let baja;

beforeEach(() => {
  llamadas = [];
  eventos = [];
  baja = suscribir((evento, datos) => eventos.push([evento, datos]));
  limpiarToken();
});
afterEach(() => baja());

// Servidor falso: `datos` está en cada petición y se anota para poder contarlas
function servidor({ refresh, datos }) {
  clienteSinInterceptores.defaults.adapter = (config) => {
    llamadas.push(`${config.method} ${config.url}`);
    return refresh(config);
  };
  cliente.defaults.adapter = (config) => {
    llamadas.push(`${config.method} ${config.url} [${config.headers.Authorization ?? 'sin token'}]`);
    return datos(config);
  };
}

describe('access token vencido', () => {
  test('renueva y repite la petición: el llamador recibe la respuesta, no el error', async () => {
    ponerToken('viejo');
    servidor({
      refresh: (c) => ok(c, { accessToken: 'nuevo', usuario: { id: 1, nombre: 'Lorena' } }),
      datos: (c) => (c.headers.Authorization === 'Bearer nuevo'
        ? ok(c, { tarjetas: [] })
        : falla(c, 401, { codigo: 'TOKEN_EXPIRADO' })),
    });
    const r = await cliente.get('/tarjetas');
    expect(r.data).toEqual({ tarjetas: [] });
    expect(obtenerToken()).toBe('nuevo');
    expect(llamadas).toEqual([
      'get /tarjetas [Bearer viejo]', 'post /auth/refresh', 'get /tarjetas [Bearer nuevo]',
    ]);
    expect(eventos).toEqual([['sesion-renovada', { id: 1, nombre: 'Lorena' }]]);
  });

  test('varias peticiones vencidas a la vez hacen UNA sola renovación', async () => {
    ponerToken('viejo');
    servidor({
      refresh: (c) => new Promise((resolver) => setTimeout(() => resolver({
        data: { accessToken: 'nuevo', usuario: {} }, status: 200, statusText: '', headers: {}, config: c,
      }), 20)),
      datos: (c) => (c.headers.Authorization === 'Bearer nuevo' ? ok(c, { ok: true }) : falla(c, 401, { codigo: 'TOKEN_EXPIRADO' })),
    });
    const respuestas = await Promise.all([cliente.get('/a'), cliente.get('/b'), cliente.get('/c')]);
    expect(respuestas.map((r) => r.data.ok)).toEqual([true, true, true]);
    expect(llamadas.filter((l) => l.includes('/auth/refresh'))).toHaveLength(1);
  });

  test('si el refresh token ya no sirve: cierra la sesión y el error original llega al llamador', async () => {
    ponerToken('viejo');
    servidor({
      refresh: (c) => falla(c, 401, { codigo: 'REFRESH_INVALIDO' }),
      datos: (c) => falla(c, 401, { codigo: 'TOKEN_EXPIRADO' }),
    });
    await expect(cliente.get('/tarjetas')).rejects.toMatchObject({ response: { status: 401 } });
    expect(obtenerToken()).toBeNull();
    expect(eventos).toEqual([['sesion-expirada', undefined]]);
  });

  test('un corte de red al renovar NO cierra la sesión', async () => {
    ponerToken('viejo');
    servidor({
      refresh: (c) => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK', c)),
      datos: (c) => falla(c, 401, { codigo: 'TOKEN_EXPIRADO' }),
    });
    await expect(cliente.get('/tarjetas')).rejects.toBeTruthy();
    expect(obtenerToken()).toBe('viejo');
    expect(eventos).toEqual([]);
  });

  test('la petición se repite una sola vez: si vuelve a vencer no hay bucle', async () => {
    ponerToken('viejo');
    servidor({
      refresh: (c) => ok(c, { accessToken: 'nuevo', usuario: {} }),
      datos: (c) => falla(c, 401, { codigo: 'TOKEN_EXPIRADO' }),
    });
    await expect(cliente.get('/tarjetas')).rejects.toBeTruthy();
    expect(llamadas.filter((l) => l.startsWith('get /tarjetas'))).toHaveLength(2);
    expect(llamadas.filter((l) => l.includes('/auth/refresh'))).toHaveLength(1);
  });

  test('un error real de la petición repetida (ej.: 404) es el que se muestra', async () => {
    ponerToken('viejo');
    servidor({
      refresh: (c) => ok(c, { accessToken: 'nuevo', usuario: {} }),
      datos: (c) => (c.headers.Authorization === 'Bearer nuevo'
        ? falla(c, 404, { error: 'Tarjeta no encontrada' })
        : falla(c, 401, { codigo: 'TOKEN_EXPIRADO' })),
    });
    await expect(cliente.get('/tarjetas/9')).rejects.toMatchObject({ response: { status: 404 } });
  });
});

describe('otros errores', () => {
  test('credenciales inválidas en el login no disparan renovación', async () => {
    servidor({
      refresh: (c) => ok(c, { accessToken: 'x', usuario: {} }),
      datos: (c) => falla(c, 401, { codigo: 'CREDENCIALES_INVALIDAS', error: 'Credenciales inválidas' }),
    });
    await expect(cliente.post('/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
    expect(llamadas.some((l) => l.includes('/auth/refresh'))).toBe(false);
  });

  test('401 que no es de token (otro código) no se reintenta', async () => {
    servidor({
      refresh: (c) => ok(c, { accessToken: 'x', usuario: {} }),
      datos: (c) => falla(c, 401, { codigo: 'OTRO' }),
    });
    await expect(cliente.get('/x')).rejects.toBeTruthy();
    expect(llamadas.some((l) => l.includes('/auth/refresh'))).toBe(false);
  });

  test('PASSWORD_CAMBIO_REQUERIDO avisa a la app', async () => {
    servidor({
      refresh: (c) => ok(c, {}),
      datos: (c) => falla(c, 403, { codigo: 'PASSWORD_CAMBIO_REQUERIDO' }),
    });
    await expect(cliente.get('/tarjetas')).rejects.toBeTruthy();
    expect(eventos).toEqual([['cambio-password-requerido', undefined]]);
  });

  test('sin token no manda el encabezado Authorization', async () => {
    servidor({ refresh: (c) => ok(c, {}), datos: (c) => ok(c, {}) });
    await cliente.get('/health');
    expect(llamadas[0]).toBe('get /health [sin token]');
  });
});

vi.useRealTimers();
