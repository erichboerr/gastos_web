// Guardas de rutas y pantallas de sesión: quién ve qué, y qué ve el usuario cuando algo falla.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, test, vi } from 'vitest';
import { RutaProtegida } from '../src/components/RutaProtegida.jsx';
import { AuthContext } from '../src/context/AuthContext.jsx';
import CambiarPassword from '../src/pages/CambiarPassword.jsx';
import Login from '../src/pages/Login.jsx';

const lorena = { id: 2, nombre: 'Lorena', rol: 'USUARIO', debeCambiarPassword: false };
const erich = { id: 1, nombre: 'Erich', rol: 'ADMIN', debeCambiarPassword: false };

// Monta las rutas con un contexto de sesión falso
function montar({ usuario = null, cargando = false, inicial = '/', acciones = {}, errorRed = null }) {
  const valor = {
    usuario, cargando, errorRed,
    iniciarSesion: vi.fn(), cerrarSesion: vi.fn(), cambiarPassword: vi.fn(), ...acciones,
  };
  render(
    <AuthContext.Provider value={valor}>
      <MemoryRouter initialEntries={[inicial]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RutaProtegida />}>
            <Route path="/" element={<p>Pantalla de inicio</p>} />
            <Route path="/cambiar-password" element={<CambiarPassword />} />
          </Route>
          <Route element={<RutaProtegida rol="ADMIN" />}>
            <Route path="/usuarios" element={<p>Pantalla de usuarios</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return valor;
}

describe('guardas de rutas', () => {
  test('sin sesión manda al login', () => {
    montar({ inicial: '/' });
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  test('mientras se recupera la sesión muestra espera, no el login', () => {
    montar({ cargando: true });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando');
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument();
  });

  test('con sesión muestra la pantalla', () => {
    montar({ usuario: lorena });
    expect(screen.getByText('Pantalla de inicio')).toBeInTheDocument();
  });

  test('con contraseña temporal solo deja cambiarla', () => {
    montar({ usuario: { ...lorena, debeCambiarPassword: true }, inicial: '/' });
    expect(screen.getByRole('heading', { name: 'Elegí tu contraseña' })).toBeInTheDocument();
    expect(screen.queryByText('Pantalla de inicio')).not.toBeInTheDocument();
  });

  test('un usuario común no entra a pantallas de administrador', () => {
    montar({ usuario: lorena, inicial: '/usuarios' });
    expect(screen.getByRole('heading', { name: /No tenés permiso/ })).toBeInTheDocument();
    expect(screen.queryByText('Pantalla de usuarios')).not.toBeInTheDocument();
  });

  test('el administrador sí entra', () => {
    montar({ usuario: erich, inicial: '/usuarios' });
    expect(screen.getByText('Pantalla de usuarios')).toBeInTheDocument();
  });

  test('con sesión, el login redirige al inicio', () => {
    montar({ usuario: lorena, inicial: '/login' });
    expect(screen.getByText('Pantalla de inicio')).toBeInTheDocument();
  });
});

describe('login', () => {
  test('muestra el mensaje del backend si las credenciales son inválidas', async () => {
    const iniciarSesion = vi.fn().mockRejectedValue({
      isAxiosError: true, response: { status: 401, data: { error: 'Usuario o contraseña incorrectos', codigo: 'CREDENCIALES_INVALIDAS' } },
    });
    montar({ inicial: '/login', acciones: { iniciarSesion } });
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText('Usuario'), 'lorena');
    await usuario.type(screen.getByLabelText('Contraseña'), 'mala');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos');
    expect(iniciarSesion).toHaveBeenCalledWith('lorena', 'mala');
  });

  test('el botón Entrar espera a que haya usuario y contraseña', async () => {
    montar({ inicial: '/login' });
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled();
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText('Usuario'), 'a');
    await usuario.type(screen.getByLabelText('Contraseña'), 'b');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });

  test('el ojo muestra y oculta la contraseña', async () => {
    montar({ inicial: '/login' });
    const campo = screen.getByLabelText('Contraseña');
    expect(campo).toHaveAttribute('type', 'password');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(campo).toHaveAttribute('type', 'text');
  });

  test('avisa si el servidor no está accesible', () => {
    montar({ inicial: '/login', errorRed: 'No se pudo conectar con el servidor.' });
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo conectar');
  });
});

describe('cambio de contraseña', () => {
  const usuarioTemporal = { ...lorena, debeCambiarPassword: true };

  test('valida largo, coincidencia y que sea distinta; el botón se habilita recién al estar todo bien', async () => {
    montar({ usuario: usuarioTemporal, inicial: '/cambiar-password' });
    const u = userEvent.setup();
    const guardar = screen.getByRole('button', { name: 'Guardar contraseña' });
    await u.type(screen.getByLabelText('Contraseña temporal'), 'TempClave12');
    await u.type(screen.getByLabelText('Contraseña nueva'), 'corta');
    expect(screen.getByText(/al menos 8 caracteres/)).toBeInTheDocument();
    expect(guardar).toBeDisabled();
    await u.clear(screen.getByLabelText('Contraseña nueva'));
    await u.type(screen.getByLabelText('Contraseña nueva'), 'ClaveNueva123');
    await u.type(screen.getByLabelText('Repetí la contraseña nueva'), 'otra');
    expect(screen.getByText(/No coincide/)).toBeInTheDocument();
    expect(guardar).toBeDisabled();
    await u.clear(screen.getByLabelText('Repetí la contraseña nueva'));
    await u.type(screen.getByLabelText('Repetí la contraseña nueva'), 'ClaveNueva123');
    expect(guardar).toBeEnabled();
  });

  test('envía la contraseña y vuelve al inicio', async () => {
    const cambiarPassword = vi.fn().mockResolvedValue();
    montar({ usuario: usuarioTemporal, inicial: '/cambiar-password', acciones: { cambiarPassword } });
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Contraseña temporal'), 'TempClave12');
    await u.type(screen.getByLabelText('Contraseña nueva'), 'ClaveNueva123');
    await u.type(screen.getByLabelText('Repetí la contraseña nueva'), 'ClaveNueva123');
    await u.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await waitFor(() => expect(cambiarPassword).toHaveBeenCalledWith('TempClave12', 'ClaveNueva123'));
  });

  test('si el servidor rechaza, muestra por qué', async () => {
    const cambiarPassword = vi.fn().mockRejectedValue({
      isAxiosError: true, response: { status: 401, data: { error: 'La contraseña actual no es correcta' } },
    });
    montar({ usuario: usuarioTemporal, inicial: '/cambiar-password', acciones: { cambiarPassword } });
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Contraseña temporal'), 'mala');
    await u.type(screen.getByLabelText('Contraseña nueva'), 'ClaveNueva123');
    await u.type(screen.getByLabelText('Repetí la contraseña nueva'), 'ClaveNueva123');
    await u.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La contraseña actual no es correcta');
  });
});
