// Caja de ahorro (sprint 21.2): lista de cajas, alta con saldo inicial, baja, depósitos y retiros desde la lista,
// y el detalle por mes con edición y borrado de movimientos.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from '../src/api/cajas.js';
import CajaDetalle from '../src/pages/CajaDetalle.jsx';
import Ahorro from '../src/pages/Ahorro.jsx';
import { hoy, mesActual, sumarMeses } from '../src/utils/fechas.js';

vi.mock('../src/api/cajas.js');

const errorApi = (mensaje) => Object.assign(new Error(mensaje), { response: { data: { error: mensaje } } });

// Cajas de ejemplo con la forma del backend
const banco = { id: 1, nombre: 'BANCO NACIÓN', habilitado: true, saldo: '850000.00' };
const viaje = { id: 2, nombre: 'VIAJE', habilitado: true, saldo: '0.00' };
const listado = (cajas, total) => ({ cajas, total });

const montarLista = () => render(<MemoryRouter><Ahorro /></MemoryRouter>);

beforeEach(() => {
  vi.resetAllMocks();
  api.listarCajas.mockResolvedValue(listado([banco, viaje], '850000.00'));
  api.conceptosDeCaja.mockResolvedValue([]);
});

describe('lista de cajas', () => {
  test('muestra el total ahorrado y cada caja con su saldo', async () => {
    montarLista();
    expect(await screen.findByText('$ 850.000,00', { selector: 'dd' })).toBeInTheDocument();
    expect(api.listarCajas).toHaveBeenCalledWith({ incluirBajas: false });
    expect(screen.getByRole('link', { name: /BANCO NACIÓN/ })).toHaveAttribute('href', '/ahorro/1');
    expect(screen.getByRole('link', { name: /VIAJE/ })).toHaveAttribute('href', '/ahorro/2');
  });

  test('sin cajas invita a crear la primera', async () => {
    api.listarCajas.mockResolvedValue(listado([], '0.00'));
    montarLista();
    expect(await screen.findByText(/Todavía no tenés ninguna caja de ahorro/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear mi primera caja' })).toBeInTheDocument();
  });

  test('si falla la carga muestra el motivo', async () => {
    api.listarCajas.mockRejectedValue(errorApi('Algo falló'));
    montarLista();
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo falló');
  });
});

describe('alta, edición y baja de cajas', () => {
  test('crear una caja con saldo inicial: crea la caja y carga una entrada «SALDO INICIAL» de hoy', async () => {
    api.crearCaja.mockResolvedValue({ id: 9, nombre: 'AHORRO', habilitado: true, saldo: '0.00' });
    api.crearMovimiento.mockResolvedValue({ id: 1 });
    const u = userEvent.setup();
    montarLista();
    await screen.findByText('BANCO NACIÓN');
    await u.click(screen.getByRole('button', { name: /Nueva caja/ }));

    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Nombre'), 'ahorro');
    await u.type(within(dialogo).getByLabelText('Saldo inicial (opcional)'), '1500,5');
    await u.click(within(dialogo).getByRole('button', { name: 'Crear caja' }));

    await waitFor(() => expect(api.crearCaja).toHaveBeenCalledWith({ nombre: 'ahorro' }));
    expect(api.crearMovimiento).toHaveBeenCalledWith(9, {
      sentido: 'ENTRADA', fecha: hoy(), monto: '1500.5', concepto: 'SALDO INICIAL',
    });
    await waitFor(() => expect(api.listarCajas).toHaveBeenCalledTimes(2));
  });

  test('crear una caja sin saldo inicial no carga ningún movimiento', async () => {
    api.crearCaja.mockResolvedValue({ id: 9, nombre: 'AHORRO', habilitado: true, saldo: '0.00' });
    const u = userEvent.setup();
    montarLista();
    await screen.findByText('BANCO NACIÓN');
    await u.click(screen.getByRole('button', { name: /Nueva caja/ }));
    await u.type(within(screen.getByRole('dialog')).getByLabelText('Nombre'), 'Ahorro');
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Crear caja' }));
    await waitFor(() => expect(api.crearCaja).toHaveBeenCalledWith({ nombre: 'Ahorro' }));
    expect(api.crearMovimiento).not.toHaveBeenCalled();
  });

  test('si el saldo inicial no se puede cargar, la caja queda creada y se avisa', async () => {
    api.crearCaja.mockResolvedValue({ id: 9, nombre: 'AHORRO', habilitado: true, saldo: '0.00' });
    api.crearMovimiento.mockRejectedValue(errorApi('Falló'));
    const u = userEvent.setup();
    montarLista();
    await screen.findByText('BANCO NACIÓN');
    await u.click(screen.getByRole('button', { name: /Nueva caja/ }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Nombre'), 'Ahorro');
    await u.type(within(dialogo).getByLabelText('Saldo inicial (opcional)'), '100');
    await u.click(within(dialogo).getByRole('button', { name: 'Crear caja' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/se creó, pero no se pudo cargar el saldo inicial/);
    expect(screen.queryByRole('dialog', { name: 'Nueva caja' })).not.toBeInTheDocument();
  });

  test('valida el nombre y el saldo inicial antes de enviar', async () => {
    const u = userEvent.setup();
    montarLista();
    await screen.findByText('BANCO NACIÓN');
    await u.click(screen.getByRole('button', { name: /Nueva caja/ }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Saldo inicial (opcional)'), '-5');
    await u.click(within(dialogo).getByRole('button', { name: 'Crear caja' }));
    expect(await within(dialogo).findByText(/Indicá el nombre/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/mayor a cero/)).toBeInTheDocument();
    expect(api.crearCaja).not.toHaveBeenCalled();
  });

  test('si el backend rechaza el alta (nombre repetido), muestra el motivo y deja el formulario abierto', async () => {
    api.crearCaja.mockRejectedValue(errorApi('Ya tenés una caja con ese nombre'));
    const u = userEvent.setup();
    montarLista();
    await screen.findByText('BANCO NACIÓN');
    await u.click(screen.getByRole('button', { name: /Nueva caja/ }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Nombre'), 'viaje');
    await u.click(within(dialogo).getByRole('button', { name: 'Crear caja' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Ya tenés una caja con ese nombre');
  });

  test('editar solo cambia el nombre (no pide saldo inicial)', async () => {
    api.modificarCaja.mockResolvedValue({ ...viaje, nombre: 'VACACIONES' });
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Editar VIAJE' }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).queryByLabelText('Saldo inicial (opcional)')).not.toBeInTheDocument();
    const nombre = within(dialogo).getByLabelText('Nombre');
    expect(nombre).toHaveValue('VIAJE');
    await u.clear(nombre);
    await u.type(nombre, 'Vacaciones');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.modificarCaja).toHaveBeenCalledWith(2, { nombre: 'Vacaciones' }));
  });

  test('una caja con saldo no se puede dar de baja: el botón está deshabilitado y se explica por qué', async () => {
    montarLista();
    const baja = await screen.findByRole('button', { name: 'Dar de baja BANCO NACIÓN' });
    expect(baja).toBeDisabled();
    expect(baja).toHaveAttribute('title', 'Retirá el saldo antes de darla de baja');
    expect(screen.getByText('Retirá el saldo antes de darla de baja.')).toBeInTheDocument();
  });

  test('una caja sin saldo se da de baja con confirmación', async () => {
    api.darDeBajaCaja.mockResolvedValue({ ...viaje, habilitado: false });
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Dar de baja VIAJE' }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByText(/El historial se conserva/)).toBeInTheDocument();
    await u.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }));
    await waitFor(() => expect(api.darDeBajaCaja).toHaveBeenCalledWith(2));
    await waitFor(() => expect(api.listarCajas).toHaveBeenCalledTimes(2));
  });

  test('si el backend rechaza la baja, el diálogo muestra el motivo', async () => {
    api.darDeBajaCaja.mockRejectedValue(errorApi('La caja todavía tiene saldo'));
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Dar de baja VIAJE' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Dar de baja' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('La caja todavía tiene saldo');
  });

  test('«Mostrar cajas dadas de baja» las pide y permite reactivarlas', async () => {
    const dePasada = { id: 3, nombre: 'VIEJA', habilitado: false, saldo: '0.00' };
    api.listarCajas.mockImplementation(async ({ incluirBajas }) =>
      (incluirBajas ? listado([banco, dePasada], '850000.00') : listado([banco], '850000.00')));
    api.reactivarCaja.mockResolvedValue({ ...dePasada, habilitado: true });
    const u = userEvent.setup();
    montarLista();
    await screen.findByText('BANCO NACIÓN');
    expect(screen.queryByText('VIEJA')).not.toBeInTheDocument();

    await u.click(screen.getByLabelText('Mostrar cajas dadas de baja'));
    expect(await screen.findByText('VIEJA')).toBeInTheDocument();
    expect(api.listarCajas).toHaveBeenLastCalledWith({ incluirBajas: true });
    // Una caja de baja no ofrece depositar ni retirar
    expect(screen.queryByRole('button', { name: 'Depositar en VIEJA' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Reactivar VIEJA' }));
    await waitFor(() => expect(api.reactivarCaja).toHaveBeenCalledWith(3));
  });
});

describe('depositar y retirar desde la lista', () => {
  test('depositar: el título nombra la caja y el importe viaja como texto, sin concepto si queda vacío', async () => {
    api.crearMovimiento.mockResolvedValue({ id: 5 });
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Depositar en BANCO NACIÓN' }));
    const dialogo = screen.getByRole('dialog', { name: 'Depositar en BANCO NACIÓN' });
    expect(within(dialogo).getByLabelText('Fecha')).toHaveValue(hoy());
    // En un depósito la nota se llama «Nota»
    expect(within(dialogo).getByLabelText('Nota')).toBeInTheDocument();
    expect(within(dialogo).queryByLabelText('¿En qué se usó?')).not.toBeInTheDocument();
    await u.type(within(dialogo).getByLabelText('Importe'), '1000,5');
    await u.click(within(dialogo).getByRole('button', { name: 'Depositar' }));

    await waitFor(() => expect(api.crearMovimiento).toHaveBeenCalledWith(1, {
      sentido: 'ENTRADA', fecha: hoy(), monto: '1000.5', nota: null,
    }));
    await waitFor(() => expect(api.listarCajas).toHaveBeenCalledTimes(2));
  });

  test('retirar: muestra el saldo disponible, pide «¿En qué se usó?» y envía la nota', async () => {
    api.crearMovimiento.mockResolvedValue({ id: 6 });
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Retirar de BANCO NACIÓN' }));
    const dialogo = screen.getByRole('dialog', { name: 'Retirar de BANCO NACIÓN' });
    expect(within(dialogo).getByText('$ 850.000,00')).toBeInTheDocument();
    await u.type(within(dialogo).getByLabelText('Importe'), '250000');
    await u.type(within(dialogo).getByLabelText('¿En qué se usó?'), '  arreglo del auto ');
    await u.click(within(dialogo).getByRole('button', { name: 'Retirar' }));

    await waitFor(() => expect(api.crearMovimiento).toHaveBeenCalledWith(1, {
      sentido: 'SALIDA', fecha: hoy(), monto: '250000', nota: 'arreglo del auto',
    }));
  });

  test('un retiro mayor al saldo se frena en el formulario, sin llamar al backend', async () => {
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Retirar de BANCO NACIÓN' }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Importe'), '850000,01');
    await u.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
    expect(await within(dialogo).findByText(/supera el saldo disponible \(\$ 850\.000,00\)/)).toBeInTheDocument();
    expect(api.crearMovimiento).not.toHaveBeenCalled();
    // Retirar todo el saldo exacto sí está permitido
    const importe = within(dialogo).getByLabelText('Importe');
    await u.clear(importe);
    await u.type(importe, '850000');
    api.crearMovimiento.mockResolvedValue({ id: 7 });
    await u.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(api.crearMovimiento).toHaveBeenCalledTimes(1));
  });

  test('el error de un campo desaparece al corregirlo, sin esperar a enviar de nuevo', async () => {
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Retirar de BANCO NACIÓN' }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Importe'), '900000');
    await u.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
    expect(await within(dialogo).findByText(/supera el saldo disponible/)).toBeInTheDocument();
    await u.clear(within(dialogo).getByLabelText('Importe'));
    await u.type(within(dialogo).getByLabelText('Importe'), '1000');
    expect(within(dialogo).queryByText(/supera el saldo disponible/)).not.toBeInTheDocument();
  });

  test('retirar está deshabilitado cuando no hay saldo', async () => {
    montarLista();
    expect(await screen.findByRole('button', { name: 'Retirar de VIAJE' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Retirar de BANCO NACIÓN' })).toBeEnabled();
  });

  test('los conceptos usados se ofrecen como botones según el sentido y el valor viaja normalizado por el backend', async () => {
    api.conceptosDeCaja.mockImplementation(async (sentido) => (sentido === 'SALIDA' ? ['COMPRA', 'RETIRO'] : ['INTERESES']));
    api.crearMovimiento.mockResolvedValue({ id: 8 });
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Retirar de BANCO NACIÓN' }));
    const dialogo = screen.getByRole('dialog');
    await u.click(await within(dialogo).findByRole('button', { name: 'COMPRA' }));
    expect(within(dialogo).getByLabelText('Concepto')).toHaveValue('COMPRA');
    expect(api.conceptosDeCaja).toHaveBeenCalledWith('SALIDA');
    await u.type(within(dialogo).getByLabelText('Importe'), '10');
    await u.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(api.crearMovimiento).toHaveBeenCalledWith(1, expect.objectContaining({ concepto: 'COMPRA' })));
  });

  test('si el backend rechaza el movimiento, muestra el motivo y deja el formulario abierto', async () => {
    api.crearMovimiento.mockRejectedValue(errorApi('Saldo insuficiente: la caja tiene $100'));
    const u = userEvent.setup();
    montarLista();
    await u.click(await screen.findByRole('button', { name: 'Retirar de BANCO NACIÓN' }));
    const dialogo = screen.getByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Importe'), '10');
    await u.click(within(dialogo).getByRole('button', { name: 'Retirar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Saldo insuficiente');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

// ------------------------------------------------------------------ Detalle
const movDeposito = { id: 10, sentido: 'ENTRADA', fecha: `${mesActual()}-05`, concepto: 'DEPÓSITO', monto: '500200.00', nota: null };
const movRetiro = { id: 11, sentido: 'SALIDA', fecha: `${mesActual()}-20`, concepto: 'RETIRO', monto: '100100.00', nota: 'arreglo del auto' };
const resumenDelMes = (extra = {}) => ({
  mes: `${mesActual()}-01`,
  caja: { id: 1, nombre: 'BANCO NACIÓN', habilitado: true },
  saldoAnterior: '800050.00',
  entradas: '500200.00',
  salidas: '100100.00',
  saldoFinal: '1200150.00',
  saldoActual: '1200150.00',
  movimientos: [movDeposito, movRetiro],
  ...extra,
});

const montarDetalle = () => render(
  <MemoryRouter initialEntries={['/ahorro/1']}>
    <Routes><Route path="/ahorro/:id" element={<CajaDetalle />} /></Routes>
  </MemoryRouter>,
);

describe('detalle de una caja', () => {
  beforeEach(() => {
    api.listarMovimientos.mockResolvedValue(resumenDelMes());
  });

  test('pide el mes actual y muestra el resumen y los movimientos con su signo y su nota', async () => {
    montarDetalle();
    expect(await screen.findByRole('heading', { name: 'BANCO NACIÓN' })).toBeInTheDocument();
    expect(api.listarMovimientos).toHaveBeenCalledWith('1', mesActual());

    const resumen = screen.getByRole('region', { name: 'Resumen del mes' });
    expect(within(resumen).getByText('$ 800.050,00')).toBeInTheDocument();
    expect(within(resumen).getByText('+ $ 500.200,00')).toBeInTheDocument();
    expect(within(resumen).getByText('− $ 100.100,00')).toBeInTheDocument();
    expect(within(resumen).getAllByText('$ 1.200.150,00')).toHaveLength(2); // saldo final y saldo actual

    // Cada movimiento lleva «+» o «−», y la nota de los retiros se ve debajo del concepto
    const lista = screen.getByRole('list');
    expect(within(lista).getByText('+ $ 500.200,00')).toBeInTheDocument();
    expect(within(lista).getByText('− $ 100.100,00')).toBeInTheDocument();
    expect(within(lista).getByText('arreglo del auto')).toBeInTheDocument();
  });

  test('cambiar de mes pide el mes elegido', async () => {
    const u = userEvent.setup();
    montarDetalle();
    await screen.findByText('arreglo del auto');
    await u.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(api.listarMovimientos).toHaveBeenLastCalledWith('1', sumarMeses(mesActual(), -1)));
  });

  test('un mes sin movimientos lo dice e invita a cargar', async () => {
    api.listarMovimientos.mockResolvedValue(resumenDelMes({ movimientos: [], entradas: '0.00', salidas: '0.00' }));
    montarDetalle();
    expect(await screen.findByText(/No hay movimientos en/)).toBeInTheDocument();
  });

  test('si la caja no existe muestra el motivo', async () => {
    api.listarMovimientos.mockRejectedValue(errorApi('Caja de ahorro no encontrada'));
    montarDetalle();
    expect(await screen.findByRole('alert')).toHaveTextContent('Caja de ahorro no encontrada');
  });

  test('en un mes distinto del actual, depositar propone el día 1 de ese mes', async () => {
    const u = userEvent.setup();
    montarDetalle();
    await screen.findByText('arreglo del auto');
    await u.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await u.click(await screen.findByRole('button', { name: /Depositar/ }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Fecha')).toHaveValue(`${sumarMeses(mesActual(), -1)}-01`);
  });

  test('retirar desde el detalle usa el saldo actual de la caja', async () => {
    const u = userEvent.setup();
    montarDetalle();
    await screen.findByText('arreglo del auto');
    await u.click(screen.getByRole('button', { name: /^Retirar$/ }));
    const dialogo = screen.getByRole('dialog', { name: 'Retirar de BANCO NACIÓN' });
    expect(within(dialogo).getByText('$ 1.200.150,00')).toBeInTheDocument();
  });

  test('editar un retiro abre sus datos y guarda los cambios, incluida la nota', async () => {
    api.modificarMovimiento.mockResolvedValue({ id: 11 });
    const u = userEvent.setup();
    montarDetalle();
    await u.click(await screen.findByRole('button', { name: `Editar RETIRO del 20/${mesActual().slice(5)}/${mesActual().slice(0, 4)}` }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar retiro' });
    expect(within(dialogo).getByLabelText('¿En qué se usó?')).toHaveValue('arreglo del auto');
    const importe = within(dialogo).getByLabelText('Importe');
    expect(importe).toHaveValue('100100.00');
    await u.clear(importe);
    await u.type(importe, '90000');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.modificarMovimiento).toHaveBeenCalledWith(1, 11, {
      sentido: 'SALIDA', fecha: movRetiro.fecha, monto: '90000', concepto: 'RETIRO', nota: 'arreglo del auto',
    }));
  });

  test('editar permite quitar la nota (se envía null)', async () => {
    api.modificarMovimiento.mockResolvedValue({ id: 11 });
    const u = userEvent.setup();
    montarDetalle();
    await u.click(await screen.findByRole('button', { name: /^Editar RETIRO/ }));
    const dialogo = screen.getByRole('dialog');
    await u.clear(within(dialogo).getByLabelText('¿En qué se usó?'));
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.modificarMovimiento).toHaveBeenCalledWith(1, 11, expect.objectContaining({ nota: null })));
  });

  test('borrar pide confirmación y elimina el movimiento', async () => {
    api.eliminarMovimiento.mockResolvedValue();
    const u = userEvent.setup();
    montarDetalle();
    await u.click(await screen.findByRole('button', { name: /^Borrar RETIRO/ }));
    expect(screen.getByText(/Se borra «RETIRO» de \$ 100\.100,00/)).toBeInTheDocument();
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(api.eliminarMovimiento).toHaveBeenCalledWith('1', 11));
    await waitFor(() => expect(api.listarMovimientos).toHaveBeenCalledTimes(2));
  });

  test('si borrar dejaría el saldo negativo, el diálogo muestra el motivo del backend', async () => {
    api.eliminarMovimiento.mockRejectedValue(errorApi('Saldo insuficiente: la caja tiene $10'));
    const u = userEvent.setup();
    montarDetalle();
    await u.click(await screen.findByRole('button', { name: /^Borrar DEPÓSITO/ }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Saldo insuficiente');
  });

  test('una caja de baja es de solo lectura: sin depositar, retirar, editar ni borrar', async () => {
    api.listarMovimientos.mockResolvedValue(resumenDelMes({
      caja: { id: 1, nombre: 'BANCO NACIÓN', habilitado: false },
    }));
    montarDetalle();
    expect(await screen.findByText(/dada de baja: solo se puede consultar/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Depositar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Retirar$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Borrar/ })).not.toBeInTheDocument();
    // Los movimientos siguen visibles
    expect(screen.getByText('arreglo del auto')).toBeInTheDocument();
  });
});
