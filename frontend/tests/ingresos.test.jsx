// Ingresos: lista del mes con total, alta con tipos sugeridos, validación, edición y borrado.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as etiquetasApi from '../src/api/etiquetas.js';
import * as api from '../src/api/ingresos.js';
import Ingresos from '../src/pages/Ingresos.jsx';
import { hoy, mesActual, sumarMeses } from '../src/utils/fechas.js';

vi.mock('../src/api/etiquetas.js');
vi.mock('../src/api/ingresos.js');

const errorApi = (mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje } } });

// Respuesta de ejemplo con la forma del backend
const mes = (ingresos, total) => ({ mes: `${mesActual()}-01`, ingresos, total });
const sueldo = { id: 1, fecha: `${mesActual()}-05`, tipo: 'SUELDO', monto: '1500000.00' };
const extra = { id: 2, fecha: `${mesActual()}-12`, tipo: 'EXTRA', monto: '50000.50' };

beforeEach(() => {
  vi.resetAllMocks();
  api.listarIngresos.mockResolvedValue(mes([sueldo, extra], '1550000.50'));
  api.tiposDeIngreso.mockResolvedValue(['SUELDO', 'EXTRA']);
  etiquetasApi.listarEtiquetas.mockResolvedValue([]);
});

describe('ingresos', () => {
  test('pide el mes actual y muestra el total y cada ingreso', async () => {
    render(<Ingresos />);
    expect(await screen.findByText('$ 1.550.000,50')).toBeInTheDocument();
    expect(api.listarIngresos).toHaveBeenCalledWith(mesActual());
    expect(screen.getByText('SUELDO')).toBeInTheDocument();
    expect(screen.getByText('$ 1.500.000,00')).toBeInTheDocument();
    expect(screen.getByText('$ 50.000,50')).toBeInTheDocument();
  });

  test('sin ingresos invita a cargar uno', async () => {
    api.listarIngresos.mockResolvedValue(mes([], '0.00'));
    render(<Ingresos />);
    expect(await screen.findByText(/No hay ingresos en/)).toBeInTheDocument();
  });

  test('cambiar de mes pide el mes elegido', async () => {
    const u = userEvent.setup();
    render(<Ingresos />);
    await screen.findByText('SUELDO');
    await u.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(api.listarIngresos).toHaveBeenLastCalledWith(sumarMeses(mesActual(), -1)));
  });

  test('si falla la carga muestra el motivo', async () => {
    api.listarIngresos.mockRejectedValue(errorApi('Algo falló'));
    render(<Ingresos />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo falló');
  });

  test('alta: los tipos usados se ofrecen como botones y el importe viaja como texto', async () => {
    api.crearIngreso.mockResolvedValue({ id: 3 });
    const u = userEvent.setup();
    render(<Ingresos />);
    await screen.findByText('SUELDO');
    await u.click(screen.getByRole('button', { name: /Nuevo ingreso/ }));

    const dialogo = screen.getByRole('dialog');
    await u.click(await within(dialogo).findByRole('button', { name: 'EXTRA' }));
    expect(within(dialogo).getByLabelText('Tipo')).toHaveValue('EXTRA');
    expect(within(dialogo).getByLabelText('Fecha')).toHaveValue(hoy());
    await u.type(within(dialogo).getByLabelText('Importe'), '25000,5');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar ingreso' }));

    await waitFor(() => expect(api.crearIngreso).toHaveBeenCalledWith({ fecha: hoy(), tipo: 'EXTRA', monto: '25000.5', etiquetaId: null }));
    // Tras guardar se vuelve a pedir el mes
    await waitFor(() => expect(api.listarIngresos).toHaveBeenCalledTimes(2));
  });

  test('alta con un tipo nuevo escrito a mano', async () => {
    api.crearIngreso.mockResolvedValue({ id: 3 });
    const u = userEvent.setup();
    render(<Ingresos />);
    await screen.findByText('SUELDO');
    await u.click(screen.getByRole('button', { name: /Nuevo ingreso/ }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Tipo'), '  aguinaldo ');
    await u.type(within(dialogo).getByLabelText('Importe'), '100');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar ingreso' }));
    await waitFor(() => expect(api.crearIngreso).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'aguinaldo', monto: '100' })));
  });

  test('en otro mes el alta propone el día 1 de ese mes', async () => {
    const u = userEvent.setup();
    render(<Ingresos />);
    await screen.findByText('SUELDO');
    await u.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await u.click(screen.getByRole('button', { name: /Nuevo ingreso/ }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Fecha')).toHaveValue(`${sumarMeses(mesActual(), -1)}-01`);
  });

  test('valida tipo e importe antes de enviar', async () => {
    const u = userEvent.setup();
    render(<Ingresos />);
    await screen.findByText('SUELDO');
    await u.click(screen.getByRole('button', { name: /Nuevo ingreso/ }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Importe'), '-5');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar ingreso' }));
    expect(await within(dialogo).findByText(/Indicá el tipo/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/mayor a cero/)).toBeInTheDocument();
    expect(api.crearIngreso).not.toHaveBeenCalled();
  });

  test('si el backend rechaza el alta, muestra el motivo y deja el formulario abierto', async () => {
    api.crearIngreso.mockRejectedValue(errorApi('No se pudo guardar'));
    const u = userEvent.setup();
    render(<Ingresos />);
    await screen.findByText('SUELDO');
    await u.click(screen.getByRole('button', { name: /Nuevo ingreso/ }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Tipo'), 'EXTRA');
    await u.type(within(dialogo).getByLabelText('Importe'), '10');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar ingreso' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('editar abre el ingreso con sus datos y guarda los cambios', async () => {
    api.modificarIngreso.mockResolvedValue({ id: 1 });
    const u = userEvent.setup();
    render(<Ingresos />);
    await u.click(await screen.findByRole('button', { name: `Editar SUELDO del 05/${mesActual().slice(5)}/${mesActual().slice(0, 4)}` }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByLabelText('Tipo')).toHaveValue('SUELDO');
    const importe = within(dialogo).getByLabelText('Importe');
    expect(importe).toHaveValue('1500000.00');
    await u.clear(importe);
    await u.type(importe, '1600000');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.modificarIngreso).toHaveBeenCalledWith(1, { fecha: sueldo.fecha, tipo: 'SUELDO', monto: '1600000', etiquetaId: null }));
  });

  test('borrar pide confirmación y elimina el ingreso', async () => {
    api.eliminarIngreso.mockResolvedValue();
    const u = userEvent.setup();
    render(<Ingresos />);
    await u.click(await screen.findByRole('button', { name: /^Borrar EXTRA/ }));
    expect(screen.getByText(/Se borra el ingreso «EXTRA» de \$ 50\.000,50/)).toBeInTheDocument();
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(api.eliminarIngreso).toHaveBeenCalledWith(2));
  });
});
