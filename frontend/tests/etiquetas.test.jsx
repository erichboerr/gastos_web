// Etiquetas: selector en los formularios, resaltado de filas con chip y pantalla de cuentas por etiqueta.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from '../src/api/etiquetas.js';
import * as ingresosApi from '../src/api/ingresos.js';
import FormularioIngreso from '../src/components/FormularioIngreso.jsx';
import Etiquetas from '../src/pages/Etiquetas.jsx';
import Ingresos from '../src/pages/Ingresos.jsx';
import { hoy, mesActual } from '../src/utils/fechas.js';

vi.mock('../src/api/etiquetas.js');
vi.mock('../src/api/ingresos.js');

const lucia = { id: 7, nombre: 'LUCIA', color: 'azul', habilitado: true };

// Bloque de un período con la forma del backend
const bloque = (credito, contado, ingresos, saldo) => ({
  credito, contado, gastos: String(Number(credito) + Number(contado)), ingresos, saldo,
});

beforeEach(() => {
  vi.resetAllMocks();
  api.listarEtiquetas.mockResolvedValue([lucia]);
  ingresosApi.tiposDeIngreso.mockResolvedValue([]);
});

describe('formulario con etiqueta', () => {
  test('elegir una etiqueta la envía como número; «Sin etiqueta» envía null', async () => {
    ingresosApi.crearIngreso.mockResolvedValue({ id: 1 });
    const u = userEvent.setup();
    render(<FormularioIngreso fechaInicial={hoy()} onCerrar={() => {}} onGuardado={() => {}} />);
    await u.type(screen.getByLabelText('Tipo'), 'EXTRA');
    await u.type(screen.getByLabelText('Importe'), '1000');
    await u.selectOptions(await screen.findByLabelText('Etiqueta (opcional)'), 'LUCIA');
    await u.click(screen.getByRole('button', { name: 'Guardar ingreso' }));
    await waitFor(() => expect(ingresosApi.crearIngreso).toHaveBeenCalledWith(expect.objectContaining({ etiquetaId: 7 })));
  });

  test('al editar, la etiqueta actual aparece elegida aunque esté de baja y se puede quitar', async () => {
    api.listarEtiquetas.mockResolvedValue([]); // la actual no figura entre las habilitadas
    ingresosApi.modificarIngreso.mockResolvedValue({ id: 1 });
    const ingreso = { id: 1, fecha: hoy(), tipo: 'EXTRA', monto: '500.00', etiqueta: { id: 9, nombre: 'VIEJA', color: 'rojo' } };
    const u = userEvent.setup();
    render(<FormularioIngreso ingreso={ingreso} onCerrar={() => {}} onGuardado={() => {}} />);
    const selector = await screen.findByLabelText('Etiqueta (opcional)');
    await waitFor(() => expect(selector).toHaveValue('9'));
    await u.selectOptions(selector, '');
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(ingresosApi.modificarIngreso).toHaveBeenCalledWith(1, expect.objectContaining({ etiquetaId: null })));
  });
});

describe('lista resaltada', () => {
  test('el ingreso con etiqueta muestra su chip y la fila lleva el color; sin etiqueta no se marca', async () => {
    ingresosApi.listarIngresos.mockResolvedValue({
      mes: `${mesActual()}-01`,
      total: '300.00',
      ingresos: [
        { id: 1, fecha: `${mesActual()}-05`, tipo: 'DEVOLUCION', monto: '100.00', etiqueta: lucia },
        { id: 2, fecha: `${mesActual()}-06`, tipo: 'SUELDO', monto: '200.00', etiqueta: null },
      ],
    });
    render(<Ingresos />);
    const chip = await screen.findByText('LUCIA');
    expect(chip.closest('[data-etiqueta]')).toHaveAttribute('data-etiqueta', 'azul');
    const filaConEtiqueta = screen.getByText('DEVOLUCION').closest('li');
    expect(filaConEtiqueta).toHaveClass('fila-etiqueta');
    expect(screen.getByText('SUELDO').closest('li')).not.toHaveClass('fila-etiqueta');
  });
});

describe('cuentas por etiqueta', () => {
  const respuesta = {
    mes: `${mesActual()}-01`,
    etiquetas: [
      {
        ...lucia,
        mes: bloque('30000.00', '10000.00', '15000.00', '25000.00'),
        acumulado: bloque('80000.00', '10000.00', '15000.00', '75000.00'),
        cuotasSinResumen: 2,
      },
      {
        id: 8, nombre: 'MARTIN', color: 'verde', habilitado: true,
        mes: bloque('0.00', '0.00', '5000.00', '-5000.00'),
        acumulado: bloque('0.00', '0.00', '5000.00', '-5000.00'),
        cuotasSinResumen: 0,
      },
    ],
  };

  test('muestra «te debe» con el acumulado, «saldo a favor» si es negativo y avisa las cuotas sin resumen', async () => {
    api.saldosDeEtiquetas.mockResolvedValue(respuesta);
    render(<Etiquetas />);
    expect(await screen.findByText('$ 75.000,00')).toBeInTheDocument();
    expect(api.saldosDeEtiquetas).toHaveBeenCalledWith(mesActual());
    expect(screen.getByText(/Te debe \(acumulado/)).toBeInTheDocument();
    expect(screen.getByText(/Saldo a favor \(acumulado/)).toBeInTheDocument();
    expect(screen.getAllByText('$ 5.000,00').length).toBeGreaterThan(0); // sin el signo menos
    expect(screen.getByText(/Hay 2 cuotas sin resumen/)).toBeInTheDocument();
  });

  test('crea una etiqueta con nombre y color y recarga las cuentas', async () => {
    api.saldosDeEtiquetas.mockResolvedValue({ mes: respuesta.mes, etiquetas: [] });
    api.crearEtiqueta.mockResolvedValue({ id: 1 });
    const u = userEvent.setup();
    render(<Etiquetas />);
    await screen.findByText(/Todavía no hay etiquetas/);
    await u.click(screen.getByRole('button', { name: /Nueva etiqueta/ }));
    const dialogo = await screen.findByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Nombre'), 'Lucía');
    await u.click(within(dialogo).getByRole('button', { name: /Verde/ }));
    await u.click(within(dialogo).getByRole('button', { name: 'Crear etiqueta' }));
    await waitFor(() => expect(api.crearEtiqueta).toHaveBeenCalledWith({ nombre: 'Lucía', color: 'verde' }));
    await waitFor(() => expect(api.saldosDeEtiquetas).toHaveBeenCalledTimes(2));
  });

  test('dar de baja una etiqueta llama a la API y recarga', async () => {
    api.saldosDeEtiquetas.mockResolvedValue(respuesta);
    api.darDeBajaEtiqueta.mockResolvedValue({});
    const u = userEvent.setup();
    render(<Etiquetas />);
    await u.click(await screen.findByRole('button', { name: 'Dar de baja la etiqueta LUCIA' }));
    await waitFor(() => expect(api.darDeBajaEtiqueta).toHaveBeenCalledWith(7));
    await waitFor(() => expect(api.saldosDeEtiquetas).toHaveBeenCalledTimes(2));
  });
});
