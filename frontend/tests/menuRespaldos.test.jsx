// El acceso a «Respaldos» aparece solo para el ADMIN, en «Más» (celular) y en la columna lateral (pantalla grande).
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import { Layout } from '../src/components/Layout.jsx';
import { AuthContext } from '../src/context/AuthContext.jsx';
import Mas from '../src/pages/Mas.jsx';

const admin = { id: 1, nombre: 'Erich', rol: 'ADMIN' };
const comun = { id: 2, nombre: 'Lorena', rol: 'USUARIO' };

const montar = (usuario, elemento) => render(
  <AuthContext.Provider value={{ usuario, cerrarSesion: async () => {} }}>
    <MemoryRouter initialEntries={['/']}>
      <Routes>{elemento}</Routes>
    </MemoryRouter>
  </AuthContext.Provider>,
);

describe('acceso a Respaldos', () => {
  test('«Más»: el ADMIN lo ve y un usuario común no', () => {
    const { unmount } = montar(admin, <Route path="/" element={<Mas />} />);
    expect(screen.getByRole('link', { name: 'Respaldos' })).toHaveAttribute('href', '/respaldos');
    unmount();
    montar(comun, <Route path="/" element={<Mas />} />);
    expect(screen.queryByRole('link', { name: 'Respaldos' })).not.toBeInTheDocument();
  });

  test('columna lateral: el ADMIN lo ve y un usuario común no', () => {
    const rutas = <Route element={<Layout />}><Route path="/" element={<p>Inicio</p>} /></Route>;
    const { unmount } = montar(admin, rutas);
    expect(screen.getByRole('link', { name: 'Respaldos' })).toHaveAttribute('href', '/respaldos');
    unmount();
    montar(comun, rutas);
    expect(screen.queryByRole('link', { name: 'Respaldos' })).not.toBeInTheDocument();
  });
});
