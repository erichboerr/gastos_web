// Pantalla de usuarios (ADMIN): lista, alta con contraseña temporal, desactivar y blanquear.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AuthContext } from '../src/context/AuthContext.jsx';
import Usuarios from '../src/pages/Usuarios.jsx';
import * as api from '../src/api/usuarios.js';

vi.mock('../src/api/usuarios.js');

const erich = { id: 1, username: 'erich', nombre: 'Erich', rol: 'ADMIN', activo: true, debeCambiarPassword: false };
const lorena = { id: 2, username: 'lorena', nombre: 'Lorena', rol: 'USUARIO', activo: true, debeCambiarPassword: true };
const lucia = { id: 3, username: 'lucia', nombre: 'Lucía', rol: 'USUARIO', activo: false, debeCambiarPassword: false };

// Respuesta de error con la forma del backend
const errorApi = (codigo, mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje, codigo } } });

function montar() {
  render(
    <AuthContext.Provider value={{ usuario: erich }}>
      <Usuarios />
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  api.listarUsuarios.mockResolvedValue([erich, lorena, lucia]);
});

describe('pantalla de usuarios', () => {
  test('lista a todos con sus marcas y sin acciones sobre uno mismo', async () => {
    montar();
    expect(await screen.findByText('Lorena')).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByText('Inactivo')).toBeInTheDocument();
    expect(screen.getByText('Contraseña por cambiar')).toBeInTheDocument();
    // Solo Lorena (activa) tiene Desactivar; Erich es el propio ADMIN y Lucía está inactiva
    expect(screen.getAllByRole('button', { name: /Desactivar/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Reactivar/ })).toBeInTheDocument();
  });

  test('alta: muestra la contraseña temporal una sola vez', async () => {
    api.crearUsuario.mockResolvedValue({ usuario: { ...lorena, id: 4, username: 'nuevo', nombre: 'Nuevo' }, passwordTemporal: 'Abc123xyz789' });
    const u = userEvent.setup();
    montar();
    await screen.findByText('Lorena');
    await u.click(screen.getByRole('button', { name: /Nuevo usuario/ }));
    await u.type(screen.getByLabelText(/Nombre/), 'Nuevo');
    await u.type(screen.getByLabelText(/Usuario/), 'nuevo');
    await u.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(api.crearUsuario).toHaveBeenCalledWith({ username: 'nuevo', nombre: 'Nuevo' });
    expect(await screen.findByTestId('password-temporal')).toHaveTextContent('Abc123xyz789');
    expect(screen.getByText(/Se muestra una sola vez/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByTestId('password-temporal')).not.toBeInTheDocument());
  });

  test('alta: el usuario inválido no se puede enviar y el duplicado muestra el error', async () => {
    api.crearUsuario.mockRejectedValue(errorApi('USERNAME_EXISTENTE', 'Ese usuario ya existe'));
    const u = userEvent.setup();
    montar();
    await screen.findByText('Lorena');
    await u.click(screen.getByRole('button', { name: /Nuevo usuario/ }));
    await u.type(screen.getByLabelText(/Nombre/), 'Otra');
    await u.type(screen.getByLabelText(/Usuario/), 'a b');
    expect(screen.getByRole('button', { name: 'Crear usuario' })).toBeDisabled();
    await u.clear(screen.getByLabelText(/Usuario/));
    await u.type(screen.getByLabelText(/Usuario/), 'lorena');
    await u.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ese usuario ya existe');
  });

  test('desactivar pide confirmación y actualiza la lista', async () => {
    api.desactivarUsuario.mockResolvedValue({ ...lorena, activo: false });
    const u = userEvent.setup();
    montar();
    await screen.findByText('Lorena');
    await u.click(screen.getByRole('button', { name: /Desactivar/ }));
    const dialogo = screen.getByRole('dialog');
    expect(api.desactivarUsuario).not.toHaveBeenCalled();
    await u.click(within(dialogo).getByRole('button', { name: 'Desactivar' }));
    expect(api.desactivarUsuario).toHaveBeenCalledWith(2);
    await waitFor(() => expect(screen.getAllByText('Inactivo')).toHaveLength(2));
  });

  test('blanquear confirma y muestra la nueva contraseña', async () => {
    api.blanquearPassword.mockResolvedValue({ usuario: lorena, passwordTemporal: 'Nueva123456' });
    const u = userEvent.setup();
    montar();
    await screen.findByText('Lorena');
    await u.click(screen.getByRole('button', { name: /Blanquear/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Blanquear' }));
    expect(await screen.findByTestId('password-temporal')).toHaveTextContent('Nueva123456');
  });

  test('reactivar es directo', async () => {
    api.reactivarUsuario.mockResolvedValue({ ...lucia, activo: true });
    const u = userEvent.setup();
    montar();
    await screen.findByText('Lucía');
    await u.click(screen.getByRole('button', { name: /Reactivar/ }));
    expect(api.reactivarUsuario).toHaveBeenCalledWith(3);
    await waitFor(() => expect(screen.queryByText('Inactivo')).not.toBeInTheDocument());
  });
});
