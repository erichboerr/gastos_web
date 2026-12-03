// Catálogo (ADMIN) y selector de comercio al vuelo.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from '../src/api/catalogo.js';
import SelectorComercio from '../src/components/SelectorComercio.jsx';
import Catalogo from '../src/pages/Catalogo.jsx';

vi.mock('../src/api/catalogo.js');

const errorApi = (codigo, mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje, codigo } } });
const super_ = { id: 1, nombre: 'SUPERMERCADO', habilitado: true };
const salud = { id: 2, nombre: 'SALUD', habilitado: true };
const coto = { id: 10, nombre: 'COTO', habilitado: true, categoria: { id: 1, nombre: 'SUPERMERCADO' } };

beforeEach(() => {
  vi.resetAllMocks();
  api.listarCategorias.mockResolvedValue([super_, salud]);
  api.listarComercios.mockResolvedValue([coto]);
});

describe('catálogo', () => {
  test('lista comercios y busca por texto', async () => {
    const u = userEvent.setup();
    render(<Catalogo />);
    expect(await screen.findByText('COTO')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Buscar comercio'), 'cot');
    await waitFor(() => expect(api.listarComercios).toHaveBeenLastCalledWith({ q: 'cot', incluirBajas: false }));
  });

  test('borrar un comercio con egresos sugiere darlo de baja', async () => {
    api.eliminarComercio.mockRejectedValue(errorApi('COMERCIO_CON_EGRESOS', 'Tiene egresos: dalo de baja'));
    const u = userEvent.setup();
    render(<Catalogo />);
    await screen.findByText('COTO');
    await u.click(screen.getByRole('button', { name: 'Borrar COTO' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('dalo de baja');
  });

  test('dar de baja un comercio', async () => {
    api.darDeBajaComercio.mockResolvedValue({ ...coto, habilitado: false });
    const u = userEvent.setup();
    render(<Catalogo />);
    await screen.findByText('COTO');
    await u.click(screen.getByRole('button', { name: 'Dar de baja COTO' }));
    expect(api.darDeBajaComercio).toHaveBeenCalledWith(10);
  });

  test('categorías: crear y mostrar el error de categoría en uso', async () => {
    api.crearCategoria.mockResolvedValue({ id: 3, nombre: 'HOGAR' });
    api.eliminarCategoria.mockRejectedValue(errorApi('CATEGORIA_EN_USO', 'La categoría tiene comercios'));
    const u = userEvent.setup();
    render(<Catalogo />);
    await u.click(await screen.findByRole('tab', { name: 'Categorías' }));
    await u.click(await screen.findByRole('button', { name: /Nueva categoría/ }));
    await u.type(screen.getByLabelText('Nombre'), 'Hogar');
    await u.click(screen.getByRole('button', { name: 'Crear categoría' }));
    expect(api.crearCategoria).toHaveBeenCalledWith('Hogar');
    await u.click(await screen.findByRole('button', { name: 'Borrar SALUD' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('tiene comercios');
  });
});

// Envoltorio con estado para probar el selector como lo usará el formulario
function Contenedor({ alCambiar }) {
  const [valor, setValor] = useState(null);
  return <SelectorComercio valor={valor} onCambio={(c) => { setValor(c); alCambiar(c); }} demora={0} />;
}

describe('selector de comercio', () => {
  test('elige un comercio existente y permite cambiarlo', async () => {
    const alCambiar = vi.fn();
    const u = userEvent.setup();
    render(<Contenedor alCambiar={alCambiar} />);
    await u.click(screen.getByRole('combobox'));
    await u.click(await screen.findByRole('option', { name: /COTO/ }));
    expect(alCambiar).toHaveBeenCalledWith(coto);
    expect(screen.getByText('SUPERMERCADO')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Cambiar/ }));
    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });

  test('no ofrece crear si el nombre ya existe (sin importar mayúsculas)', async () => {
    const u = userEvent.setup();
    render(<Contenedor alCambiar={vi.fn()} />);
    await u.type(screen.getByRole('combobox'), 'coto');
    await screen.findByRole('option', { name: /COTO/ });
    expect(screen.queryByRole('option', { name: /Crear/ })).not.toBeInTheDocument();
  });

  test('crea al vuelo: pide categoría y usa el comercio creado', async () => {
    const nuevo = { id: 11, nombre: 'FARMACIA DEL PUEBLO', habilitado: true, categoria: { id: 2, nombre: 'SALUD' } };
    api.listarComercios.mockResolvedValue([]);
    api.crearComercio.mockResolvedValue({ comercio: nuevo, creado: true });
    const alCambiar = vi.fn();
    const u = userEvent.setup();
    render(<Contenedor alCambiar={alCambiar} />);
    await u.type(screen.getByRole('combobox'), 'farmacia del  pueblo');
    await u.click(await screen.findByRole('option', { name: /Crear «FARMACIA DEL PUEBLO»/ }));
    await u.selectOptions(await screen.findByLabelText('Categoría (opcional)'), '2');
    await u.click(screen.getByRole('button', { name: 'Crear comercio' }));
    expect(api.crearComercio).toHaveBeenCalledWith('FARMACIA DEL PUEBLO', 2);
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith(nuevo));
  });

  test('crea al vuelo SIN categoría: el botón está habilitado y se envía null', async () => {
    const nuevo = { id: 12, nombre: 'KIOSCO NUEVO', habilitado: true, categoria: null };
    api.listarComercios.mockResolvedValue([]);
    api.crearComercio.mockResolvedValue({ comercio: nuevo, creado: true });
    const alCambiar = vi.fn();
    const u = userEvent.setup();
    render(<Contenedor alCambiar={alCambiar} />);
    await u.type(screen.getByRole('combobox'), 'kiosco nuevo');
    await u.click(await screen.findByRole('option', { name: /Crear «KIOSCO NUEVO»/ }));
    expect(await screen.findByLabelText('Categoría (opcional)')).toHaveValue('');
    expect(screen.getByText(/el administrador se la asigna después/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Crear comercio' }));
    expect(api.crearComercio).toHaveBeenCalledWith('KIOSCO NUEVO', null);
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith(nuevo));
  });

  test('teclado: flecha abajo y Enter eligen la opción', async () => {
    const alCambiar = vi.fn();
    const u = userEvent.setup();
    render(<Contenedor alCambiar={alCambiar} />);
    await u.click(screen.getByRole('combobox'));
    await screen.findByRole('option', { name: /COTO/ });
    await u.keyboard('{ArrowDown}{Enter}');
    expect(alCambiar).toHaveBeenCalledWith(coto);
  });
});
