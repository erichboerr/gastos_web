// El acceso a «Caja de ahorro» (con su chanchito) está para TODOS los usuarios: en «Más» (celular) y en la
// columna lateral (pantalla grande). No está en la barra inferior: ahí no entra una quinta sección.
import { render, screen, within } from '@testing-library/react';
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

describe('acceso a Caja de ahorro', () => {
  test.each([['ADMIN', admin], ['usuario común', comun]])('«Más»: lo ve el %s', (_, usuario) => {
    montar(usuario, <Route path="/" element={<Mas />} />);
    expect(screen.getByRole('link', { name: 'Caja de ahorro' })).toHaveAttribute('href', '/ahorro');
  });

  test.each([['ADMIN', admin], ['usuario común', comun]])('columna lateral: lo ve el %s', (_, usuario) => {
    montar(usuario, <Route element={<Layout />}><Route path="/" element={<p>Inicio</p>} /></Route>);
    // Hay dos navegaciones «Principal» (columna lateral y barra inferior): el enlace está solo en la columna
    const enlaces = screen.getAllByRole('link', { name: 'Caja de ahorro' });
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0]).toHaveAttribute('href', '/ahorro');
  });

  test('la barra inferior del celular no suma una quinta sección (solo está en «Más»)', () => {
    montar(comun, <Route element={<Layout />}><Route path="/" element={<p>Inicio</p>} /></Route>);
    const barra = screen.getAllByRole('navigation', { name: 'Principal' }).at(-1);
    expect(within(barra).queryByRole('link', { name: /ahorro/i })).not.toBeInTheDocument();
    expect(within(barra).getByRole('link', { name: 'Más' })).toBeInTheDocument();
  });
});
