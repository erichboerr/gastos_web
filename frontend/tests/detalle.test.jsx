// Detalle de un resumen de tarjeta: filas por tipo, totales, navegación entre resúmenes y pagos manuales.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as egresos from '../src/api/egresos.js';
import * as etiquetasApi from '../src/api/etiquetas.js';
import * as pagos from '../src/api/pagos.js';
import * as api from '../src/api/tarjetas.js';
import DetalleTarjeta from '../src/pages/DetalleTarjeta.jsx';

vi.mock('../src/api/catalogo.js');
vi.mock('../src/api/etiquetas.js');
vi.mock('../src/api/egresos.js');
vi.mock('../src/api/pagos.js');
vi.mock('../src/api/tarjetas.js');

const errorApi = (codigo, mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje, codigo } } });

// Resúmenes de VISA, del más nuevo al más viejo
const resumenes = [
  { id: 12, tarjetaId: 5, mes: '2026-12-01', fechaDesde: '2026-11-26', fechaCierre: '2026-12-26', fechaVencimiento: '2027-01-05' },
  { id: 11, tarjetaId: 5, mes: '2026-11-01', fechaDesde: '2026-10-26', fechaCierre: '2026-11-25', fechaVencimiento: '2026-12-05' },
];

const detalle11 = {
  tarjeta: { id: 5, nombre: 'VISA', marca: 'Galicia' },
  resumen: resumenes[1],
  filas: [
    { tipo: 'PAGO_UNICO', fecha: '2026-10-30', comercio: { id: 1, nombre: 'COTO' }, categoria: { id: 1, nombre: 'SUPERMERCADO' }, nota: 'carnicería', monto: '12000.00', nroCuota: 1, totalCuotas: 1, egresoId: 100, pagoId: null },
    { tipo: 'CUOTA', fecha: '2026-11-02', comercio: { id: 2, nombre: 'MERCADO LIBRE' }, categoria: { id: 2, nombre: 'HOGAR' }, nota: 'ventilador', monto: '10000.00', nroCuota: 3, totalCuotas: 12, egresoId: 101, pagoId: null },
    { tipo: 'CUOTA', fecha: '2026-11-10', comercio: { id: 3, nombre: 'ZARA' }, categoria: { id: null, nombre: 'Sin categoría' }, nota: null, monto: '-1000.00', nroCuota: 1, totalCuotas: 2, egresoId: 102, pagoId: null },
    { tipo: 'PAGO', fecha: '2026-12-01', comercio: null, categoria: null, nota: 'parcial', monto: '5000.00', nroCuota: null, totalCuotas: null, egresoId: null, pagoId: 7 },
  ],
  // Consumo por categoría, de mayor a menor (la devolución de ZARA resta)
  porCategoria: [
    { categoriaId: 1, nombre: 'SUPERMERCADO', total: '12000.00', porcentaje: '57.14' },
    { categoriaId: 2, nombre: 'HOGAR', total: '10000.00', porcentaje: '47.62' },
    { categoriaId: null, nombre: 'Sin categoría', total: '-1000.00', porcentaje: '-4.76' },
  ],
  totales: { consumos: '21000.00', pagos: '5000.00', saldo: '16000.00' },
};

// Muestra la ruta actual para comprobar la navegación
function Ruta() {
  return <p data-testid="ruta">{useLocation().pathname}</p>;
}

const montar = (resumenId = '11') => render(
  <MemoryRouter initialEntries={[`/tarjetas/5/detalle/${resumenId}`]}>
    <Routes>
      <Route path="/tarjetas/:id/detalle/:resumenId" element={<><DetalleTarjeta /><Ruta /></>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.resetAllMocks();
  api.detalleDeResumen.mockResolvedValue(detalle11);
  api.listarResumenes.mockResolvedValue(resumenes);
  etiquetasApi.listarEtiquetas.mockResolvedValue([]);
});

describe('detalle de tarjeta', () => {
  test('muestra el período, los totales y las filas con su tipo', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Detalle de VISA' })).toBeInTheDocument();
    expect(api.detalleDeResumen).toHaveBeenCalledWith('5', '11');
    // El período aparece en pantalla y en el encabezado que solo sale impreso
    expect(screen.getAllByText(/Consumos del 26\/10\/2026 al 25\/11\/2026 · vence el 05\/12\/2026/)).toHaveLength(2);

    const totales = screen.getByLabelText('Totales del resumen');
    expect(totales).toHaveTextContent('$ 21.000,00');
    expect(totales).toHaveTextContent('$ 5.000,00');
    expect(totales).toHaveTextContent('$ 16.000,00');

    expect(screen.getByText('Pago único')).toBeInTheDocument();
    expect(screen.getByText('Cuota 3 de 12')).toBeInTheDocument();
    expect(screen.getByText('Devolución')).toBeInTheDocument();
    expect(screen.getByText('-$ 1.000,00')).toBeInTheDocument();
    expect(screen.getByText(/ventilador/)).toBeInTheDocument();
  });

  test('«Imprimir / PDF» abre la impresión del navegador', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: /Imprimir \/ PDF/ }));
    expect(imprimir).toHaveBeenCalledTimes(1);
    imprimir.mockRestore();
  });

  test('el encabezado impreso lleva tarjeta, mes y período; los controles se excluyen del papel', async () => {
    montar();
    const titulo = await screen.findByRole('heading', { name: 'Resumen de VISA (Galicia)' });
    const documento = titulo.closest('header');
    expect(documento).toHaveClass('solo-imprimir');
    expect(documento).toHaveTextContent('noviembre de 2026');
    expect(documento).toHaveTextContent('vence el 05/12/2026');
    // Navegación entre resúmenes y botones de cada fila no salen en papel
    expect(screen.getByRole('button', { name: 'Resumen anterior' }).closest('.no-imprimir')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Editar Pago del 01/12/2026' }).closest('.no-imprimir')).not.toBeNull();
    expect(screen.getByRole('button', { name: /Registrar pago/ }).closest('.no-imprimir')).not.toBeNull();
  });

  test('las flechas recorren los resúmenes de la tarjeta', async () => {
    const u = userEvent.setup();
    montar();
    await screen.findByRole('heading', { name: 'Detalle de VISA' });
    // El 11 es el más viejo: no hay anterior; sí hay siguiente
    expect(screen.getByRole('button', { name: 'Resumen anterior' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Resumen siguiente' }));
    expect(screen.getByTestId('ruta')).toHaveTextContent('/tarjetas/5/detalle/12');
  });

  test('un resumen sin período (resumen: null) no rompe la pantalla', async () => {
    api.detalleDeResumen.mockResolvedValue({ ...detalle11, resumen: null, filas: [], totales: { consumos: '0.00', pagos: '0.00', saldo: '0.00' } });
    montar();
    expect(await screen.findByRole('heading', { name: 'Detalle de VISA' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).not.toBeInTheDocument();
  });

  test('registrar un pago manual lo imputa a este resumen y recarga', async () => {
    pagos.crearPago.mockResolvedValue({ id: 8 });
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: /Registrar pago/ }));
    const importe = screen.getByLabelText('Importe');
    expect(importe).toHaveValue('16000.00'); // sugiere el saldo
    await u.clear(importe);
    await u.type(importe, '2500,5');
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Registrar pago' }));
    await waitFor(() => expect(pagos.crearPago).toHaveBeenCalledWith(
      expect.objectContaining({ resumenId: 11, monto: '2500.5' })));
    await waitFor(() => expect(api.detalleDeResumen).toHaveBeenCalledTimes(2));
  });

  test('el importe del pago debe ser mayor a cero', async () => {
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: /Registrar pago/ }));
    const importe = screen.getByLabelText('Importe');
    await u.clear(importe);
    await u.type(importe, '-5');
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Registrar pago' }));
    expect(await screen.findByText(/mayor a cero/)).toBeInTheDocument();
    expect(pagos.crearPago).not.toHaveBeenCalled();
  });

  test('editar un pago lo abre con sus datos y guarda los cambios', async () => {
    pagos.modificarPago.mockResolvedValue({ id: 7 });
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Editar Pago del 01/12/2026' }));
    const importe = screen.getByLabelText('Importe');
    expect(importe).toHaveValue('5000.00');
    await u.clear(importe);
    await u.type(importe, '6000');
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(pagos.modificarPago).toHaveBeenCalledWith(7, expect.objectContaining({ monto: '6000', nota: 'parcial' })));
  });

  test('borrar un pago pide confirmación y lo elimina', async () => {
    pagos.eliminarPago.mockResolvedValue();
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Borrar Pago del 01/12/2026' }));
    expect(screen.getByText(/Se borra el pago de \$ 5\.000,00/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(pagos.eliminarPago).toHaveBeenCalledWith(7));
  });

  test('borrar una cuota advierte que se borra la compra completa', async () => {
    egresos.eliminarEgreso.mockResolvedValue();
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Borrar MERCADO LIBRE del 02/11/2026' }));
    expect(screen.getByText(/con todas sus cuotas/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(egresos.eliminarEgreso).toHaveBeenCalledWith(101));
  });

  test('editar una cuota abre el formulario con el egreso completo', async () => {
    egresos.obtenerEgreso.mockResolvedValue({
      id: 101, medio: 'CREDITO', tarjeta: { id: 5, nombre: 'VISA' }, comercio: { id: 2, nombre: 'MERCADO LIBRE' },
      fecha: '2026-09-02', monto: '120000.00', cuotas: 12, cuotaInicial: 1, nota: 'ventilador',
    });
    api.listarTarjetas.mockResolvedValue([{ id: 5, nombre: 'VISA', habilitado: true }]);
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Editar MERCADO LIBRE del 02/11/2026' }));
    expect(egresos.obtenerEgreso).toHaveBeenCalledWith(101);
    // El formulario muestra el TOTAL de la compra, no el monto de la cuota
    expect(await screen.findByDisplayValue('120000.00')).toBeInTheDocument();
  });

  test('si falla la carga muestra el motivo', async () => {
    api.detalleDeResumen.mockRejectedValue(errorApi('NO_ENCONTRADO', 'Resumen no encontrado'));
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Resumen no encontrado');
  });
});

describe('filtro por categoría', () => {
  // La lista de movimientos (el desglose de categorías es otra lista, con botones)
  const lista = () => screen.getByRole('list', { name: 'Movimientos del resumen' });

  test('arranca contraído: no ocupa lugar hasta que se despliega', async () => {
    const u = userEvent.setup();
    montar();
    const boton = await screen.findByRole('button', { name: 'Por categoría' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /SUPERMERCADO/ })).not.toBeInTheDocument();
    // Contraído no filtra: se ven todas las filas y los totales completos
    expect(screen.getByLabelText('Totales del resumen')).toHaveTextContent('$ 21.000,00');

    await u.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    // Desglose: nombre, importe y porcentaje de cada categoría (devolución incluida)
    const supermercado = screen.getByRole('button', { name: /SUPERMERCADO/ });
    expect(supermercado).toHaveTextContent('$ 12.000,00');
    expect(supermercado).toHaveTextContent('57,14 %');
    expect(screen.getByRole('button', { name: /^Sin categoría/ })).toHaveTextContent('-$ 1.000,00');
  });

  test('elegir una categoría filtra la lista y cambia los totales', async () => {
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Por categoría' }));
    await u.click(screen.getByRole('button', { name: /HOGAR/ }));

    // Solo queda la compra de HOGAR: ni las otras categorías ni el pago
    expect(within(lista()).getByText('MERCADO LIBRE')).toBeInTheDocument();
    expect(within(lista()).queryByText('COTO')).not.toBeInTheDocument();
    expect(within(lista()).queryByText('ZARA')).not.toBeInTheDocument();
    expect(within(lista()).queryByText('Pago')).not.toBeInTheDocument();

    const totales = screen.getByLabelText('Totales del resumen');
    expect(totales).toHaveTextContent('Consumos · HOGAR');
    expect(totales).toHaveTextContent('$ 10.000,00');
    // Pagos y saldo no aplican con filtro: no se muestran los importes del resumen completo
    expect(totales).not.toHaveTextContent('$ 5.000,00');
    expect(totales).not.toHaveTextContent('$ 16.000,00');
    expect(totales).toHaveTextContent('no aplica con un filtro activo');
  });

  test('contraer el bloque mantiene el filtro, y la ✕ lo quita sin desplegar', async () => {
    const u = userEvent.setup();
    montar();
    const boton = await screen.findByRole('button', { name: 'Por categoría' });
    await u.click(boton);
    await u.click(screen.getByRole('button', { name: /SUPERMERCADO/ }));
    await u.click(boton); // se contrae

    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(within(lista()).getByText('COTO')).toBeInTheDocument();
    expect(within(lista()).queryByText('MERCADO LIBRE')).not.toBeInTheDocument();

    // El filtro sigue visible en la barra aunque esté contraído
    await u.click(screen.getByRole('button', { name: 'Quitar el filtro SUPERMERCADO' }));
    expect(screen.queryByRole('button', { name: /Quitar el filtro/ })).not.toBeInTheDocument();
    expect(within(lista()).getByText('MERCADO LIBRE')).toBeInTheDocument();
    // El pago vuelve a la lista (el título «Pago» y la marca repiten el texto: se lo busca por su botón)
    expect(within(lista()).getByRole('button', { name: 'Editar Pago del 01/12/2026' })).toBeInTheDocument();
    expect(screen.getByLabelText('Totales del resumen')).toHaveTextContent('$ 21.000,00');
  });

  test('tocar de nuevo la categoría elegida quita el filtro y «Sin categoría» también se puede elegir', async () => {
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Por categoría' }));
    await u.click(screen.getByRole('button', { name: /^Sin categoría/ }));
    expect(screen.getByRole('button', { name: /^Sin categoría/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(lista()).getByText('ZARA')).toBeInTheDocument();
    expect(within(lista()).queryByText('COTO')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Totales del resumen')).toHaveTextContent('-$ 1.000,00');

    await u.click(screen.getByRole('button', { name: /^Sin categoría/ }));
    expect(screen.getByRole('button', { name: /^Sin categoría/ })).toHaveAttribute('aria-pressed', 'false');
    expect(within(lista()).getByText('COTO')).toBeInTheDocument();
  });

  test('al cambiar de resumen el filtro se limpia', async () => {
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Por categoría' }));
    await u.click(screen.getByRole('button', { name: /HOGAR/ }));
    expect(screen.getByRole('button', { name: 'Quitar el filtro HOGAR' })).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Resumen siguiente' }));
    expect(screen.getByTestId('ruta')).toHaveTextContent('/tarjetas/5/detalle/12');
    expect(await screen.findByRole('button', { name: 'Por categoría' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quitar el filtro/ })).not.toBeInTheDocument();
  });

  test('si la categoría elegida desaparece tras recargar, la lista vuelve a mostrarse completa', async () => {
    egresos.eliminarEgreso.mockResolvedValue();
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole('button', { name: 'Por categoría' }));
    await u.click(screen.getByRole('button', { name: /HOGAR/ }));

    // Se borra la única compra de HOGAR: el backend ya no la trae en el desglose
    api.detalleDeResumen.mockResolvedValue({
      ...detalle11,
      filas: detalle11.filas.filter((f) => f.egresoId !== 101),
      porCategoria: detalle11.porCategoria.filter((c) => c.categoriaId !== 2),
    });
    await u.click(screen.getByRole('button', { name: 'Borrar MERCADO LIBRE del 02/11/2026' }));
    await u.click(screen.getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(api.detalleDeResumen).toHaveBeenCalledTimes(2));

    expect(await screen.findByText('COTO')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quitar el filtro/ })).not.toBeInTheDocument();
  });

  test('en papel: el bloque no se imprime y el título aclara la categoría filtrada', async () => {
    const u = userEvent.setup();
    montar();
    const boton = await screen.findByRole('button', { name: 'Por categoría' });
    expect(boton.closest('section')).toHaveClass('no-imprimir');
    const documento = screen.getByRole('heading', { name: 'Resumen de VISA (Galicia)' }).closest('header');
    expect(documento).not.toHaveTextContent('Solo la categoría');

    await u.click(boton);
    await u.click(screen.getByRole('button', { name: /HOGAR/ }));
    expect(documento).toHaveTextContent('Solo la categoría HOGAR');
  });

  test('sin consumos (solo pagos) no se dibuja el bloque', async () => {
    api.detalleDeResumen.mockResolvedValue({
      ...detalle11, filas: detalle11.filas.filter((f) => f.tipo === 'PAGO'), porCategoria: [],
    });
    montar();
    await screen.findByRole('heading', { name: 'Detalle de VISA' });
    expect(screen.queryByRole('button', { name: 'Por categoría' })).not.toBeInTheDocument();
  });
});
