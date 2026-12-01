// Tarjetas, resúmenes y aviso de compras sin resumen.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as egresos from '../src/api/egresos.js';
import * as api from '../src/api/tarjetas.js';
import TarjetaResumenes from '../src/pages/TarjetaResumenes.jsx';
import Tarjetas from '../src/pages/Tarjetas.jsx';

vi.mock('../src/api/catalogo.js');
vi.mock('../src/api/egresos.js');
vi.mock('../src/api/tarjetas.js');

const errorApi = (codigo, mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje, codigo } } });
const visa = { id: 5, nombre: 'VISA', marca: 'Galicia', habilitado: true };
const mp = { id: 6, nombre: 'MERCADO PAGO', marca: null, habilitado: true };

beforeEach(() => {
  vi.resetAllMocks();
  api.listarTarjetas.mockResolvedValue([visa, mp]);
  egresos.comprasSinResumen.mockResolvedValue([]);
});

const montarTarjetas = () => render(<MemoryRouter><Tarjetas /></MemoryRouter>);

describe('tarjetas', () => {
  test('lista las tarjetas con acceso a sus resúmenes', async () => {
    montarTarjetas();
    expect(await screen.findByText('VISA')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resúmenes de VISA' })).toHaveAttribute('href', '/tarjetas/5');
    expect(screen.queryByRole('region', { name: 'Compras sin resumen' })).not.toBeInTheDocument();
  });

  test('avisa de las compras con cuotas sin resumen', async () => {
    egresos.comprasSinResumen.mockResolvedValue([{
      id: 1, tarjeta: { id: 5, nombre: 'VISA' }, comercio: { id: 1, nombre: 'ZARA' }, fecha: '2026-12-01', monto: '100.00', cuotas: 3,
      cuotasSinResumen: [{ nroCuota: 2, monto: '33.33' }, { nroCuota: 3, monto: '33.33' }],
    }]);
    montarTarjetas();
    const region = await screen.findByRole('region', { name: 'Compras sin resumen' });
    expect(within(region).getByRole('status')).toHaveTextContent('1 compra con cuotas sin resumen');
    expect(within(region).getByText('2 cuotas sin resumen')).toBeInTheDocument();
  });

  test('crea una tarjeta', async () => {
    api.crearTarjeta.mockResolvedValue({ id: 7 });
    const u = userEvent.setup();
    montarTarjetas();
    await screen.findByText('VISA');
    await u.click(screen.getByRole('button', { name: /Nueva tarjeta/ }));
    await u.type(screen.getByLabelText('Nombre'), 'Naranja');
    await u.click(screen.getByRole('button', { name: 'Crear tarjeta' }));
    expect(api.crearTarjeta).toHaveBeenCalledWith({ nombre: 'Naranja', marca: null });
  });

  test('da de baja una tarjeta', async () => {
    api.darDeBajaTarjeta.mockResolvedValue({});
    const u = userEvent.setup();
    montarTarjetas();
    await screen.findByText('VISA');
    await u.click(screen.getByRole('button', { name: 'Dar de baja VISA' }));
    expect(api.darDeBajaTarjeta).toHaveBeenCalledWith(5);
  });
});

describe('resúmenes de una tarjeta', () => {
  const resumen = { id: 1, tarjetaId: 5, mes: '2026-11', fechaDesde: '2026-10-06', fechaCierre: '2026-11-05', fechaVencimiento: '2026-11-15' };

  function montar() {
    api.obtenerTarjeta.mockResolvedValue(visa);
    api.listarResumenes.mockResolvedValue([resumen]);
    render(
      <MemoryRouter initialEntries={['/tarjetas/5']}>
        <Routes><Route path="/tarjetas/:id" element={<TarjetaResumenes />} /></Routes>
      </MemoryRouter>,
    );
  }

  test('muestra el período de cada resumen', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Resúmenes de VISA' })).toBeInTheDocument();
    expect(screen.getByText(/Consumos del 06\/10\/2026 al 05\/11\/2026 · vence el 15\/11\/2026/)).toBeInTheDocument();
  });

  test('crea un resumen; el vencimiento debe ser posterior al cierre', async () => {
    api.crearResumen.mockResolvedValue({});
    const u = userEvent.setup();
    montar();
    await screen.findByText(/Consumos del/);
    await u.click(screen.getByRole('button', { name: /Nuevo resumen/ }));
    await u.type(screen.getByLabelText('Fecha de cierre'), '2026-12-05');
    await u.type(screen.getByLabelText('Fecha de vencimiento'), '2026-12-01');
    await u.click(screen.getByRole('button', { name: 'Crear resumen' }));
    expect(screen.getByRole('alert')).toHaveTextContent('posterior al cierre');
    expect(api.crearResumen).not.toHaveBeenCalled();
    await u.clear(screen.getByLabelText('Fecha de vencimiento'));
    await u.type(screen.getByLabelText('Fecha de vencimiento'), '2026-12-15');
    await u.click(screen.getByRole('button', { name: 'Crear resumen' }));
    await waitFor(() => expect(api.crearResumen).toHaveBeenCalledWith({ tarjetaId: 5, fechaCierre: '2026-12-05', fechaVencimiento: '2026-12-15' }));
  });

  test('un resumen con cuotas no se puede borrar y se ve el motivo', async () => {
    api.eliminarResumen.mockRejectedValue(errorApi('RESUMEN_CON_MOVIMIENTOS', 'El resumen tiene cuotas o pagos'));
    const u = userEvent.setup();
    montar();
    await screen.findByText(/Consumos del/);
    await u.click(screen.getByRole('button', { name: 'Borrar resumen de noviembre de 2026' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('tiene cuotas o pagos');
  });
});
