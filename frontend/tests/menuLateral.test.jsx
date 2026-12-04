// La columna lateral (pantalla grande) se puede contraer a solo íconos y recuerda la elección.
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { Layout } from '../src/components/Layout.jsx';
import { AuthContext } from '../src/context/AuthContext.jsx';

const CLAVE = 'gastos.menuContraido';

const montar = () => render(
  <AuthContext.Provider value={{ usuario: { id: 1, nombre: 'Erich', rol: 'ADMIN' }, cerrarSesion: async () => {} }}>
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<Layout />}><Route path="/" element={<p>Inicio</p>} /></Route>
      </Routes>
    </MemoryRouter>
  </AuthContext.Provider>,
);

// Cambia el ancho de la ventana simulada
const conAncho = (px) => { window.innerWidth = px; };

describe('menú lateral contraíble', () => {
  beforeEach(() => { localStorage.clear(); conAncho(1280); });
  afterEach(() => { localStorage.clear(); conAncho(1024); });

  test('arranca expandido en una ventana ancha y se contrae con el botón', () => {
    montar();
    const boton = screen.getByRole('button', { name: 'Contraer el menú lateral' });
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('gastos')).toBeInTheDocument();

    fireEvent.click(boton);

    // Contraído: ya no está el título, el botón ofrece expandir y los enlaces siguen con su nombre accesible
    const expandir = screen.getByRole('button', { name: 'Expandir el menú lateral' });
    expect(expandir).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('gastos')).not.toBeInTheDocument();
    const respaldos = screen.getByRole('link', { name: 'Respaldos' });
    expect(respaldos).toHaveAttribute('title', 'Respaldos');
    expect(localStorage.getItem(CLAVE)).toBe('si');

    fireEvent.click(expandir);
    expect(screen.getByText('gastos')).toBeInTheDocument();
    expect(localStorage.getItem(CLAVE)).toBe('no');
  });

  test('recuerda la elección guardada, aunque la ventana sea ancha', () => {
    localStorage.setItem(CLAVE, 'si');
    montar();
    expect(screen.getByRole('button', { name: 'Expandir el menú lateral' })).toBeInTheDocument();
  });

  test('sin elección guardada, una ventana angosta (media pantalla) arranca contraída', () => {
    conAncho(900);
    montar();
    expect(screen.getByRole('button', { name: 'Expandir el menú lateral' })).toBeInTheDocument();
  });

  test('una elección guardada gana sobre el ancho de la ventana', () => {
    conAncho(900);
    localStorage.setItem(CLAVE, 'no');
    montar();
    expect(screen.getByRole('button', { name: 'Contraer el menú lateral' })).toBeInTheDocument();
  });
});
