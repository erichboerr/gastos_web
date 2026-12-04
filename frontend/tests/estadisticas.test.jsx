// Estadísticas: resumen anual (tabla + gráfico), filtro por tarjeta, cambio de año y reparto por categoría.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from '../src/api/estadisticas.js';
import * as apiTarjetas from '../src/api/tarjetas.js';
import Estadisticas from '../src/pages/Estadisticas.jsx';
import { mesActual } from '../src/utils/fechas.js';

vi.mock('../src/api/estadisticas.js');
vi.mock('../src/api/tarjetas.js');

const anio = Number(mesActual().slice(0, 4));
const errorApi = (mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje } } });
const mesISO = (i) => `${anio}-${String(i + 1).padStart(2, '0')}-01`;

// Resumen anual: enero con consumo y contado, febrero con un pago; el resto en cero.
// `contado: false` = con una tarjeta elegida (sin contado); `soloContado: true` = filtro Débito/Efectivo (sin crédito).
const CERO = { consumo: '0.00', pago: '0.00', deuda: '0.00' };
const anual = ({ tarjetaId = null, contado = true, soloContado = false } = {}) => ({
  anio,
  tarjetaId,
  medio: soloContado ? 'CONTADO' : null,
  meses: Array.from({ length: 12 }, (_, i) => ({
    mes: mesISO(i),
    credito: soloContado ? null : (
      i === 0
        ? { consumo: '100000.00', pago: '0.00', deuda: '100000.00' }
        : i === 1 ? { consumo: '50000.00', pago: '30000.00', deuda: '20000.00' } : CERO),
    contado: contado ? (i === 0 ? { consumo: '20000.00', pago: '15000.00', deuda: '5000.00' } : CERO) : null,
  })),
  totales: {
    credito: soloContado ? null : { consumo: '150000.00', pago: '30000.00', deuda: '120000.00' },
    contado: contado ? { consumo: '20000.00', pago: '15000.00', deuda: '5000.00' } : null,
  },
  tarjetas: soloContado ? [] : [
    { id: 5, nombre: 'VISA', habilitada: true, meses: [], total: { consumo: '150000.00', pago: '30000.00', deuda: '120000.00' } },
    { id: 6, nombre: 'MASTER', habilitada: false, meses: [], total: CERO },
  ],
});

const meses12 = (primero) => Array.from({ length: 12 }, (_, i) => ({ mes: mesISO(i), total: i === 0 ? primero : '0.00' }));
const categorias = (cambios = {}) => ({
  anio,
  tarjetaId: null,
  total: '200000.00',
  categorias: [
    { categoriaId: 1, nombre: 'SUPERMERCADO', total: '91000.00', credito: '60000.00', contado: '31000.00', porcentaje: '45.50', meses: meses12('91000.00') },
    { categoriaId: null, nombre: 'Sin categoría', total: '109000.00', credito: '109000.00', contado: '0.00', porcentaje: '54.50', meses: meses12('109000.00') },
  ],
  cuotasSinResumen: { cantidad: 0, monto: '0.00' },
  ...cambios,
});

beforeEach(() => {
  vi.resetAllMocks();
  apiTarjetas.listarTarjetas.mockResolvedValue([
    { id: 5, nombre: 'VISA', habilitado: true },
    { id: 6, nombre: 'MASTER', habilitado: false },
  ]);
  api.resumenAnual.mockResolvedValue(anual());
  api.porCategoria.mockResolvedValue(categorias());
});

describe('estadísticas — resumen anual', () => {
  test('pide el año actual con todas las tarjetas y muestra los totales', async () => {
    render(<Estadisticas />);
    const totales = await screen.findByLabelText('Totales del año');
    expect(api.resumenAnual).toHaveBeenCalledWith(anio, undefined);
    expect(totales).toHaveTextContent('$ 150.000,00');
    expect(totales).toHaveTextContent('$ 30.000,00');
    expect(totales).toHaveTextContent('$ 120.000,00');
    expect(totales).toHaveTextContent('$ 20.000,00'); // gasto de Débito/Efectivo
    expect(totales).toHaveTextContent('$ 15.000,00'); // pagado de Débito/Efectivo
    expect(totales).toHaveTextContent('$ 5.000,00'); // pendiente de Débito/Efectivo
  });

  test('la tabla trae los 12 meses y una fila de total, con la columna de Débito/Efectivo', async () => {
    render(<Estadisticas />);
    const tabla = await screen.findByRole('table', { name: `Detalle mensual de ${anio}` });
    expect(within(tabla).getByRole('columnheader', { name: 'Débito/Efectivo' })).toBeInTheDocument();
    // 12 meses + 2 filas de encabezado (grupos y columnas) + fila de total
    expect(within(tabla).getAllByRole('row')).toHaveLength(15);
    const febrero = within(tabla).getByRole('row', { name: /febrero/ });
    expect(febrero).toHaveTextContent('$ 50.000,00');
    expect(febrero).toHaveTextContent('$ 30.000,00');
    expect(febrero).toHaveTextContent('$ 20.000,00');
    // Débito/Efectivo también muestra su consumo, pago y deuda
    expect(within(tabla).getByRole('row', { name: /enero/ })).toHaveTextContent('$ 15.000,00');
    expect(within(tabla).getByRole('row', { name: /^Total/ })).toHaveTextContent('$ 120.000,00');
  });

  test('el gráfico describe cada mes con sus importes', async () => {
    render(<Estadisticas />);
    await screen.findByRole('table');
    expect(screen.getByRole('img', { name: 'ene: Crédito (consumo) $ 100.000,00, Débito/Efectivo (consumo) $ 20.000,00' })).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(12);
  });

  test('muestra los totales por tarjeta, marcando las de baja', async () => {
    render(<Estadisticas />);
    const seccion = await screen.findByRole('region', { name: 'Totales por tarjeta' });
    expect(within(seccion).getByText('VISA')).toBeInTheDocument();
    expect(within(seccion).getByText('MASTER (de baja)')).toBeInTheDocument();
  });

  test('con una tarjeta elegida pide solo esa, y sin contado ni «Por tarjeta»', async () => {
    api.resumenAnual.mockResolvedValue(anual({ tarjetaId: 5, contado: false }));
    const u = userEvent.setup();
    render(<Estadisticas />);
    await screen.findByRole('table');
    await u.selectOptions(screen.getByLabelText('Tarjeta'), '5');
    await waitFor(() => expect(api.resumenAnual).toHaveBeenLastCalledWith(anio, '5'));
    await waitFor(() => expect(screen.queryByRole('columnheader', { name: 'Débito/Efectivo' })).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: 'Totales por tarjeta' })).not.toBeInTheDocument();
  });

  test('el filtro incluye «Débito/Efectivo» y al elegirlo muestra solo ese medio, sin crédito ni «Por tarjeta»', async () => {
    const u = userEvent.setup();
    render(<Estadisticas />);
    await screen.findByRole('table');
    api.resumenAnual.mockResolvedValue(anual({ soloContado: true }));
    await u.selectOptions(screen.getByLabelText('Tarjeta'), 'Débito/Efectivo');
    await waitFor(() => expect(api.resumenAnual).toHaveBeenLastCalledWith(anio, 'contado'));
    const tabla = await screen.findByRole('table', { name: `Detalle mensual de ${anio}` });
    await waitFor(() => expect(within(tabla).queryByRole('columnheader', { name: 'Crédito' })).not.toBeInTheDocument());
    expect(within(tabla).getByRole('columnheader', { name: 'Débito/Efectivo' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Totales por tarjeta' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Totales del año')).toHaveTextContent('$ 15.000,00');
  });

  test('las tarjetas de baja también están en el filtro', async () => {
    render(<Estadisticas />);
    await screen.findByRole('table');
    expect(await screen.findByRole('option', { name: 'MASTER (de baja)' })).toBeInTheDocument();
    expect(apiTarjetas.listarTarjetas).toHaveBeenCalledWith({ incluirBajas: true });
  });

  test('cambiar de año pide el año elegido', async () => {
    const u = userEvent.setup();
    render(<Estadisticas />);
    await screen.findByRole('table');
    await u.click(screen.getByRole('button', { name: 'Año anterior' }));
    await waitFor(() => expect(api.resumenAnual).toHaveBeenLastCalledWith(anio - 1, undefined));
    expect(screen.getByRole('heading', { name: String(anio - 1) })).toBeInTheDocument();
  });

  test('si falla la carga muestra el motivo', async () => {
    api.resumenAnual.mockRejectedValue(errorApi('Algo falló'));
    render(<Estadisticas />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo falló');
  });
});

describe('estadísticas — por categoría', () => {
  const abrirCategorias = async () => {
    const u = userEvent.setup();
    render(<Estadisticas />);
    await screen.findByRole('table');
    await u.click(screen.getByRole('tab', { name: 'Por categoría' }));
    await screen.findByText('45,50 %');
    return u;
  };

  test('la pestaña pide por categoría del año y lista cada una con su porcentaje y su reparto', async () => {
    await abrirCategorias();
    expect(api.porCategoria).toHaveBeenCalledWith(anio, undefined);
    expect(screen.getByRole('tab', { name: 'Por categoría' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('45,50 %')).toBeInTheDocument();
    expect(screen.getByText('54,50 %')).toBeInTheDocument();
    expect(screen.getByText('Sin categoría')).toBeInTheDocument();
    expect(screen.getByText('Crédito $ 60.000,00 · Débito/Efectivo $ 31.000,00')).toBeInTheDocument();
    expect(screen.getByText('$ 200.000,00')).toBeInTheDocument();
  });

  test('cada categoría tiene su gráfico mes a mes', async () => {
    await abrirCategorias();
    expect(screen.getByRole('img', { name: 'ene: Total del mes $ 91.000,00' })).toBeInTheDocument();
    // Eje vertical con referencias redondas: máximo 109.000 → de 20.000 en 20.000 hasta 120.000
    expect(screen.getAllByText('20.000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('120.000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mes a mes')).toHaveLength(2);
  });

  test('avisa de las cuotas sin resumen, que no suman a ningún mes', async () => {
    api.porCategoria.mockResolvedValue(categorias({ cuotasSinResumen: { cantidad: 3, monto: '30000.00' } }));
    await abrirCategorias();
    expect(screen.getByText(/3 cuotas sin resumen por \$ 30\.000,00/)).toBeInTheDocument();
  });

  test('con una tarjeta elegida aclara que solo cuenta su crédito', async () => {
    const u = await abrirCategorias();
    api.porCategoria.mockResolvedValue(categorias({ tarjetaId: 5 }));
    await u.selectOptions(screen.getByLabelText('Tarjeta'), '5');
    await waitFor(() => expect(api.porCategoria).toHaveBeenLastCalledWith(anio, '5'));
    expect(await screen.findByText(/solo cuenta el crédito de esa tarjeta/)).toBeInTheDocument();
  });

  test('sin gastos en el año lo dice', async () => {
    api.porCategoria.mockResolvedValue(categorias({ total: '0.00', categorias: [] }));
    const u = userEvent.setup();
    render(<Estadisticas />);
    await screen.findByRole('table');
    await u.click(screen.getByRole('tab', { name: 'Por categoría' }));
    expect(await screen.findByText(`No hay gastos en ${anio}.`)).toBeInTheDocument();
  });

  test('volver a «Resumen anual» muestra la tabla otra vez', async () => {
    const u = await abrirCategorias();
    await u.click(screen.getByRole('tab', { name: 'Resumen anual' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
