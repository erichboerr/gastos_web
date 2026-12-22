// Dashboard (Inicio): encabezado, cards por tarjeta, contado, alerta de compras sin resumen y botón Pagar.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from '../src/api/dashboard.js';
import * as pagos from '../src/api/pagos.js';
import { AuthContext } from '../src/context/AuthContext.jsx';
import Inicio from '../src/pages/Inicio.jsx';
import { mesActual, sumarMeses } from '../src/utils/fechas.js';

vi.mock('../src/api/dashboard.js');
vi.mock('../src/api/pagos.js');

const lorena = { id: 2, nombre: 'Lorena', rol: 'USUARIO', debeCambiarPassword: false };

// Dashboard de ejemplo con la forma que devuelve el backend
const dashboard = (cambios = {}) => ({
  mes: '2026-12-01',
  encabezado: {
    ingresos: '1000000.00', egresos: '350000.50', balance: '649999.50',
    detalleEgresos: { credito: '300000.50', contado: '50000.00' },
  },
  tarjetas: [
    {
      id: 5, nombre: 'VISA', marca: 'Galicia', habilitada: true,
      aAbonar: { resumenId: 11, mes: '2026-11-01', fechaCierre: '2026-11-25', fechaVencimiento: '2026-12-05', consumos: '300000.50', pagos: '100000.00', resta: '200000.50' },
      consumoDelMes: { resumenId: 12, mes: '2026-12-01', fechaCierre: '2026-12-26', fechaVencimiento: '2027-01-05', consumos: '45000.00' },
    },
    { id: 6, nombre: 'MERCADO PAGO', marca: null, habilitada: true, aAbonar: null, consumoDelMes: null },
  ],
  contado: { total: '50000.00', pagado: '20000.00', pendiente: '30000.00', cantidad: 3, pendientes: 2 },
  comprasSinResumen: 0,
  cajaAhorro: { total: '850000.25', cantidad: 2 },
  ...cambios,
});

const montar = () => render(
  <AuthContext.Provider value={{ usuario: lorena }}>
    <MemoryRouter><Inicio /></MemoryRouter>
  </AuthContext.Provider>,
);

beforeEach(() => {
  vi.resetAllMocks();
  api.obtenerDashboard.mockResolvedValue(dashboard());
});

describe('dashboard', () => {
  test('pide el mes actual y muestra el encabezado con ingresos, egresos y balance', async () => {
    montar();
    const balance = await screen.findByRole('region', { name: 'Balance del mes' });
    expect(api.obtenerDashboard).toHaveBeenCalledWith(mesActual());
    expect(within(balance).getByText('$ 1.000.000,00')).toBeInTheDocument();
    expect(within(balance).getByText('$ 350.000,50')).toBeInTheDocument();
    expect(within(balance).getByText('$ 649.999,50')).toBeInTheDocument();
    expect(balance).toHaveTextContent('crédito a abonar $ 300.000,50 + débito/efectivo $ 50.000,00');
  });

  test('cada tarjeta muestra lo que se abona y lo que se consume', async () => {
    montar();
    const visa = await screen.findByRole('article', { name: 'VISA' });
    const abonar = within(visa).getByRole('region', { name: 'A abonar de VISA' });
    expect(abonar).toHaveTextContent('$ 300.000,50');
    expect(abonar).toHaveTextContent('$ 100.000,00');
    expect(abonar).toHaveTextContent('$ 200.000,50');
    expect(abonar).toHaveTextContent('vence el 05/12/2026');
    const consumo = within(visa).getByRole('region', { name: 'Consumo del mes de VISA' });
    expect(consumo).toHaveTextContent('$ 45.000,00');
    expect(consumo).toHaveTextContent('cierra el 26/12/2026');
    expect(within(visa).getByRole('link', { name: 'Detalle a abonar de VISA' })).toHaveAttribute('href', '/tarjetas/5/detalle/11');
    expect(within(visa).getByRole('link', { name: 'Detalle del consumo de VISA' })).toHaveAttribute('href', '/tarjetas/5/detalle/12');
  });

  test('una tarjeta sin resumen que venza ni cierre en el mes avisa «sin cierre definido»', async () => {
    montar();
    const mp = await screen.findByRole('article', { name: 'MERCADO PAGO' });
    expect(mp).toHaveTextContent('Ningún resumen vence en');
    expect(mp).toHaveTextContent('Sin cierre definido');
    expect(within(mp).queryByRole('button', { name: /Pagar/ })).not.toBeInTheDocument();
  });

  test('muestra el contado del mes con sus gastos sin pagar', async () => {
    montar();
    const contado = await screen.findByRole('article', { name: 'Débito/Efectivo' });
    expect(contado).toHaveTextContent('$ 50.000,00');
    expect(contado).toHaveTextContent('$ 30.000,00');
    expect(contado).toHaveTextContent('2 gastos sin pagar');
    expect(within(contado).getByRole('link', { name: 'Ver Débito/Efectivo' })).toHaveAttribute('href', '/contado');
  });

  test('sin compras sin resumen no hay alerta; con ellas, sí', async () => {
    const { unmount } = montar();
    await screen.findByRole('region', { name: 'Balance del mes' });
    expect(screen.queryByText(/sin resumen/)).not.toBeInTheDocument();
    unmount();

    api.obtenerDashboard.mockResolvedValue(dashboard({ comprasSinResumen: 2 }));
    montar();
    expect(await screen.findByText(/2 compras en cuotas sin resumen/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revisá tus tarjetas' })).toHaveAttribute('href', '/tarjetas');
  });

  test('Pagar abre el formulario con lo que resta y registra el pago en el resumen que vence', async () => {
    pagos.crearPago.mockResolvedValue({ id: 1 });
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Pagar VISA' }));
    const importe = screen.getByLabelText('Importe');
    expect(importe).toHaveValue('200000.50');
    await u.click(screen.getByRole('button', { name: 'Registrar pago' }));
    await waitFor(() => expect(pagos.crearPago).toHaveBeenCalledWith(
      expect.objectContaining({ resumenId: 11, monto: '200000.50' })));
    // Tras pagar se vuelve a pedir el dashboard
    await waitFor(() => expect(api.obtenerDashboard).toHaveBeenCalledTimes(2));
  });

  test('cambiar de mes pide el dashboard de ese mes', async () => {
    const u = userEvent.setup();
    montar();
    await screen.findByRole('region', { name: 'Balance del mes' });
    await u.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(api.obtenerDashboard).toHaveBeenLastCalledWith(sumarMeses(mesActual(), -1)));
  });

  test('si falla la carga muestra el error', async () => {
    api.obtenerDashboard.mockRejectedValue(Object.assign(new Error('x'), { response: { data: { error: 'Algo falló' } } }));
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo falló');
  });

  test('la card de Caja de ahorro muestra el saldo total y lleva a /ahorro', async () => {
    montar();
    const card = await screen.findByRole('article', { name: 'Caja de ahorro' });
    expect(within(card).getByText('$ 850.000,25')).toBeInTheDocument();
    expect(card).toHaveTextContent('Saldo de hoy en 2 cajas');
    expect(within(card).getByRole('link', { name: 'Ver Caja de ahorro' })).toHaveAttribute('href', '/ahorro');
  });

  test('sin cajas, la card invita a crear una', async () => {
    api.obtenerDashboard.mockResolvedValue(dashboard({ cajaAhorro: { total: '0.00', cantidad: 0 } }));
    montar();
    const card = await screen.findByRole('article', { name: 'Caja de ahorro' });
    expect(card).toHaveTextContent('Todavía no tenés cajas de ahorro.');
    expect(within(card).getByRole('link', { name: 'Crear una caja' })).toHaveAttribute('href', '/ahorro');
  });

  test('si el backend no manda cajaAhorro (versión vieja), el inicio igual se muestra', async () => {
    const { cajaAhorro: _omitida, ...sinCaja } = dashboard();
    api.obtenerDashboard.mockResolvedValue(sinCaja);
    montar();
    expect(await screen.findByRole('region', { name: 'Balance del mes' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Caja de ahorro' })).not.toBeInTheDocument();
  });
});
