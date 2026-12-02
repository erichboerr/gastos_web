// Pantalla de respaldos (ADMIN): lista, «Hacer backup ahora» con toast, restaurar con confirmación y salida al login.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from '../src/api/respaldos.js';
import { AuthContext } from '../src/context/AuthContext.jsx';
import { DURACION_TOAST_MS, ToastProvider } from '../src/context/ToastContext.jsx';
import Respaldos from '../src/pages/Respaldos.jsx';
import { formatearTamano } from '../src/utils/dinero.js';

vi.mock('../src/api/respaldos.js');

const errorApi = (mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje } } });
const diario = { nombre: 'gastos_web_2026-12-01.dump', tipo: 'DIARIO', fecha: '2026-12-01T12:00:00.000Z', tamanio: 2048 };
const previo = { nombre: 'antes-de-restaurar_2026-12-01_10-00-00.dump', tipo: 'PREVIO', fecha: '2026-12-01T13:00:00.000Z', tamanio: 1024 };
const respuesta = (cambios = {}) => ({ respaldos: [diario, previo], conservarDias: 10, ocupado: null, ultimoErrorAutomatico: null, ...cambios });

let cerrarSesion;

function montar() {
  render(
    <AuthContext.Provider value={{ usuario: { id: 1, rol: 'ADMIN' }, cerrarSesion }}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/respaldos']}>
          <Routes>
            <Route path="/respaldos" element={<Respaldos />} />
            <Route path="/login" element={<p>Pantalla de login</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  cerrarSesion = vi.fn().mockResolvedValue();
  api.listarRespaldos.mockResolvedValue(respuesta());
});
afterEach(() => vi.useRealTimers());

describe('pantalla de respaldos', () => {
  test('lista los backups con su tamaño y marca los de «antes de restaurar»', async () => {
    montar();
    const lista = await screen.findByRole('list', { name: 'Backups guardados' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
    expect(within(lista).getByText('2,0 KB')).toBeInTheDocument();
    expect(within(lista).getByText('Antes de restaurar')).toBeInTheDocument();
    expect(screen.getByText(/últimos 10 días/)).toBeInTheDocument();
  });

  test('sin backups lo dice', async () => {
    api.listarRespaldos.mockResolvedValue(respuesta({ respaldos: [] }));
    montar();
    expect(await screen.findByText('Todavía no hay backups.')).toBeInTheDocument();
  });

  test('avisa si el último backup automático falló', async () => {
    api.listarRespaldos.mockResolvedValue(respuesta({ ultimoErrorAutomatico: { fecha: '2026-12-01T03:00:00.000Z', mensaje: 'No se pudo hacer el backup' } }));
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo hacer el backup');
  });

  test('si falla la carga muestra el motivo', async () => {
    api.listarRespaldos.mockRejectedValue(errorApi('Sin conexión con el servidor'));
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión con el servidor');
  });

  test('«Hacer backup ahora» lo ejecuta, muestra el toast y recarga la lista', async () => {
    api.crearRespaldo.mockResolvedValue(diario);
    const u = userEvent.setup();
    montar();
    await screen.findByRole('list');
    await u.click(screen.getByRole('button', { name: 'Hacer backup ahora' }));
    expect(await screen.findByText('Backup realizado')).toBeInTheDocument();
    expect(api.crearRespaldo).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(api.listarRespaldos).toHaveBeenCalledTimes(2));
  });

  test('si el backup falla, el toast muestra el motivo', async () => {
    api.crearRespaldo.mockRejectedValue(errorApi('Ya hay un backup en curso'));
    const u = userEvent.setup();
    montar();
    await screen.findByRole('list');
    await u.click(screen.getByRole('button', { name: 'Hacer backup ahora' }));
    expect(await screen.findByText('Ya hay un backup en curso')).toBeInTheDocument();
  });

  test('el toast desaparece solo', async () => {
    api.crearRespaldo.mockResolvedValue(diario);
    montar();
    await screen.findByRole('list');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await act(async () => { screen.getByRole('button', { name: 'Hacer backup ahora' }).click(); });
    expect(await screen.findByText('Backup realizado')).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(DURACION_TOAST_MS + 100); });
    expect(screen.queryByText('Backup realizado')).not.toBeInTheDocument();
  });

  test('restaurar pide confirmación, explica qué pasa y no llama a la API hasta confirmar', async () => {
    const u = userEvent.setup();
    montar();
    await screen.findByRole('list');
    await u.click(screen.getAllByRole('button', { name: /^Restaurar el backup/ })[0]);
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText(/reemplazar TODOS los datos/)).toBeInTheDocument();
    expect(api.restaurarRespaldo).not.toHaveBeenCalled();
    await u.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(api.restaurarRespaldo).not.toHaveBeenCalled();
  });

  test('al confirmar restaura el backup elegido, cierra la sesión y va al login', async () => {
    api.restaurarRespaldo.mockResolvedValue({ restaurado: diario.nombre, copiaPrevia: previo.nombre });
    const u = userEvent.setup();
    montar();
    await screen.findByRole('list');
    await u.click(screen.getAllByRole('button', { name: /^Restaurar el backup/ })[0]);
    const dialogo = await screen.findByRole('dialog');
    await u.click(within(dialogo).getByRole('button', { name: 'Restaurar' }));
    expect(await screen.findByText('Pantalla de login')).toBeInTheDocument();
    expect(api.restaurarRespaldo).toHaveBeenCalledWith(diario.nombre);
    expect(cerrarSesion).toHaveBeenCalled();
  });

  test('si restaurar falla muestra el motivo en el diálogo y no cierra la sesión', async () => {
    api.restaurarRespaldo.mockRejectedValue(errorApi('No se pudo restaurar el backup'));
    const u = userEvent.setup();
    montar();
    await screen.findByRole('list');
    await u.click(screen.getAllByRole('button', { name: /^Restaurar el backup/ })[0]);
    const dialogo = await screen.findByRole('dialog');
    await u.click(within(dialogo).getByRole('button', { name: 'Restaurar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('No se pudo restaurar el backup');
    expect(cerrarSesion).not.toHaveBeenCalled();
  });
});

describe('formatearTamano', () => {
  test('usa coma decimal y la unidad que corresponde', () => {
    expect(formatearTamano(500)).toBe('500 B');
    expect(formatearTamano(1536)).toBe('1,5 KB');
    expect(formatearTamano(3 * 1024 * 1024)).toBe('3,0 MB');
    expect(formatearTamano(null)).toBe('0 B');
  });
});
