// Formulario de egreso (crédito y contado) y lista de Débito/Efectivo.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as catalogo from '../src/api/catalogo.js';
import * as egresos from '../src/api/egresos.js';
import * as etiquetasApi from '../src/api/etiquetas.js';
import * as tarjetasApi from '../src/api/tarjetas.js';
import FormularioEgreso from '../src/components/FormularioEgreso.jsx';
import Contado from '../src/pages/Contado.jsx';
import { parsearMonto, repartirEnCuotas } from '../src/utils/dinero.js';
import { mesActual, sumarMeses } from '../src/utils/fechas.js';

vi.mock('../src/api/catalogo.js');
vi.mock('../src/api/etiquetas.js');
vi.mock('../src/api/egresos.js');
vi.mock('../src/api/tarjetas.js');

const coto = { id: 10, nombre: 'COTO', habilitado: true, categoria: { id: 1, nombre: 'SUPERMERCADO' } };
const visa = { id: 5, nombre: 'VISA', marca: null, habilitado: true };

beforeEach(() => {
  vi.resetAllMocks();
  catalogo.listarComercios.mockResolvedValue([coto]);
  tarjetasApi.listarTarjetas.mockResolvedValue([visa]);
  etiquetasApi.listarEtiquetas.mockResolvedValue([]);
});

describe('utilidades de monto', () => {
  test('parsearMonto acepta coma o punto, signo y hasta 2 decimales', () => {
    expect(parsearMonto('1234,5')).toBe('1234.5');
    expect(parsearMonto(' -2000 ')).toBe('-2000');
    expect(parsearMonto('10.25')).toBe('10.25');
    expect(parsearMonto('10,255')).toBeNull();
    expect(parsearMonto('1.000,50')).toBeNull();
    expect(parsearMonto('abc')).toBeNull();
  });

  test('repartirEnCuotas replica al backend: residuo en la primera, negativos con su signo', () => {
    expect(repartirEnCuotas('100', 3)).toEqual({ primera: '33.34', demas: '33.33' });
    expect(repartirEnCuotas('-2000', 2)).toEqual({ primera: '-1000.00', demas: '-1000.00' });
    expect(repartirEnCuotas('120000', 12)).toEqual({ primera: '10000.00', demas: '10000.00' });
    expect(repartirEnCuotas('0', 3)).toBeNull();
  });
});

// Elige el comercio COTO en el combobox
async function elegirComercio(u) {
  await u.click(screen.getByRole('combobox', { name: 'Comercio' }));
  await u.click(await screen.findByRole('option', { name: /COTO/ }));
}

describe('formulario de egreso', () => {
  test('crédito: manda cuotas y cuota inicial, y muestra la vista previa del reparto', async () => {
    const guardado = { id: 1, medio: 'CREDITO', tarjeta: visa, sinResumen: false, cuotasDetalle: [] };
    egresos.crearEgreso.mockResolvedValue(guardado);
    const alGuardar = vi.fn();
    const u = userEvent.setup();
    render(<FormularioEgreso onCerrar={vi.fn()} onGuardado={alGuardar} />);
    await screen.findByRole('option', { name: 'VISA' });
    await u.selectOptions(screen.getByLabelText('Tarjeta'), '5');
    await elegirComercio(u);
    await u.type(screen.getByLabelText('Importe total'), '100');
    await u.clear(screen.getByLabelText('Cantidad de cuotas'));
    await u.type(screen.getByLabelText('Cantidad de cuotas'), '3');
    expect(screen.getByTestId('reparto')).toHaveTextContent('Cuota 1 de $ 33,34 y 2 de $ 33,33');
    await u.click(screen.getByRole('checkbox', { name: /Compra en curso/ }));
    await u.clear(screen.getByLabelText('Cargar desde la cuota'));
    await u.type(screen.getByLabelText('Cargar desde la cuota'), '2');
    await u.click(screen.getByRole('button', { name: 'Guardar gasto' }));
    await waitFor(() => expect(alGuardar).toHaveBeenCalledWith(guardado));
    expect(egresos.crearEgreso).toHaveBeenCalledWith(expect.objectContaining({
      medio: 'CREDITO', tarjetaId: 5, comercioId: 10, monto: '100', cuotas: 3, cuotaInicial: 2, nota: null,
    }));
  });

  test('crédito: acepta devoluciones (monto negativo)', async () => {
    egresos.crearEgreso.mockResolvedValue({ id: 2, sinResumen: false, cuotasDetalle: [] });
    const u = userEvent.setup();
    render(<FormularioEgreso onCerrar={vi.fn()} onGuardado={vi.fn()} />);
    await screen.findByRole('option', { name: 'VISA' });
    await u.selectOptions(screen.getByLabelText('Tarjeta'), '5');
    await elegirComercio(u);
    await u.type(screen.getByLabelText('Importe total'), '-2000');
    await u.click(screen.getByRole('button', { name: 'Guardar gasto' }));
    await waitFor(() => expect(egresos.crearEgreso).toHaveBeenCalledWith(expect.objectContaining({ monto: '-2000' })));
  });

  test('crédito: avisa si alguna cuota quedó sin resumen y espera confirmación', async () => {
    const guardado = {
      id: 3, medio: 'CREDITO', tarjeta: visa, sinResumen: true,
      cuotasDetalle: [{ nroCuota: 1, monto: '50.00', resumen: { id: 1, mes: '2026-12' } }, { nroCuota: 2, monto: '50.00', resumen: null }],
    };
    egresos.crearEgreso.mockResolvedValue(guardado);
    const alGuardar = vi.fn();
    const u = userEvent.setup();
    render(<FormularioEgreso onCerrar={vi.fn()} onGuardado={alGuardar} />);
    await screen.findByRole('option', { name: 'VISA' });
    await u.selectOptions(screen.getByLabelText('Tarjeta'), '5');
    await elegirComercio(u);
    await u.type(screen.getByLabelText('Importe total'), '100');
    await u.clear(screen.getByLabelText('Cantidad de cuotas'));
    await u.type(screen.getByLabelText('Cantidad de cuotas'), '2');
    await u.click(screen.getByRole('button', { name: 'Guardar gasto' }));
    expect(await screen.findByRole('status')).toHaveTextContent('La cuota 2 no tiene resumen todavía: VISA no tiene cargado el resumen');
    expect(alGuardar).not.toHaveBeenCalled();
    await u.click(screen.getByRole('button', { name: 'Listo' }));
    expect(alGuardar).toHaveBeenCalledWith(guardado);
  });

  test('valida los campos antes de enviar', async () => {
    const u = userEvent.setup();
    render(<FormularioEgreso onCerrar={vi.fn()} onGuardado={vi.fn()} />);
    await screen.findByRole('option', { name: 'VISA' });
    await u.click(screen.getByRole('button', { name: 'Guardar gasto' }));
    expect(screen.getByText('Elegí la tarjeta')).toBeInTheDocument();
    expect(screen.getByText('Elegí o creá el comercio')).toBeInTheDocument();
    expect(screen.getByText(/importe con hasta 2 decimales/)).toBeInTheDocument();
    expect(egresos.crearEgreso).not.toHaveBeenCalled();
  });

  test('contado: sin tarjeta ni cuotas y el importe no puede ser negativo', async () => {
    egresos.crearEgreso.mockResolvedValue({ id: 4, medio: 'CONTADO' });
    const u = userEvent.setup();
    render(<FormularioEgreso medioInicial="CONTADO" onCerrar={vi.fn()} onGuardado={vi.fn()} />);
    expect(screen.queryByLabelText('Tarjeta')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Cantidad de cuotas')).not.toBeInTheDocument();
    await elegirComercio(u);
    await u.type(screen.getByLabelText('Importe'), '-5');
    await u.click(screen.getByRole('button', { name: 'Guardar gasto' }));
    expect(screen.getByText(/es positivo/)).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Importe'));
    await u.type(screen.getByLabelText('Importe'), '1500,50');
    await u.click(screen.getByRole('button', { name: 'Guardar gasto' }));
    await waitFor(() => expect(egresos.crearEgreso).toHaveBeenCalledTimes(1));
    const enviado = egresos.crearEgreso.mock.calls[0][0];
    expect(enviado).toMatchObject({ medio: 'CONTADO', comercioId: 10, monto: '1500.50' });
    expect(enviado).not.toHaveProperty('tarjetaId');
    expect(enviado).not.toHaveProperty('cuotas');
  });

  test('al editar no se puede cambiar el medio y se manda PATCH', async () => {
    egresos.modificarEgreso.mockResolvedValue({ id: 7, medio: 'CONTADO' });
    const u = userEvent.setup();
    render(
      <FormularioEgreso
        egreso={{ id: 7, medio: 'CONTADO', comercio: { id: 10, nombre: 'COTO' }, fecha: '2026-12-01', monto: '100.00', nota: null }}
        onCerrar={vi.fn()}
        onGuardado={vi.fn()}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Tarjeta de crédito' })).toBeDisabled();
    await u.clear(screen.getByLabelText('Importe'));
    await u.type(screen.getByLabelText('Importe'), '120');
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(egresos.modificarEgreso).toHaveBeenCalledWith(7, expect.objectContaining({ comercioId: 10, monto: '120' })));
  });
});

describe('Débito/Efectivo del mes', () => {
  const gasto = (id, nombre, pagado) => ({
    id, medio: 'CONTADO', comercio: { id, nombre }, fecha: '2026-12-01', monto: '1000.00', nota: null,
    fechaPago: pagado ? '2026-12-02' : null, pagado,
  });
  const mes = {
    mes: '2026-12-01',
    egresos: [gasto(1, 'COTO', false), gasto(2, 'ABSA', true)],
    totales: { total: '2000.00', pagado: '1000.00', pendiente: '1000.00' },
  };

  test('lista el mes con totales y permite pagar y deshacer', async () => {
    egresos.listarContado.mockResolvedValue(mes);
    egresos.pagarEgreso.mockResolvedValue({});
    egresos.deshacerPago.mockResolvedValue({});
    const u = userEvent.setup();
    render(<Contado />);
    expect(await screen.findByText('COTO')).toBeInTheDocument();
    expect(egresos.listarContado).toHaveBeenCalledWith(mesActual());
    expect(screen.getByText('Pendiente', { selector: 'dt' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Pagar COTO' }));
    expect(egresos.pagarEgreso).toHaveBeenCalledWith(1);
    await u.click(screen.getByRole('button', { name: 'Deshacer pago de ABSA' }));
    expect(egresos.deshacerPago).toHaveBeenCalledWith(2);
  });

  test('navega entre meses', async () => {
    egresos.listarContado.mockResolvedValue({ mes: '2026-12-01', egresos: [], totales: { total: '0.00', pagado: '0.00', pendiente: '0.00' } });
    const u = userEvent.setup();
    render(<Contado />);
    expect(await screen.findByText(/No hay gastos en/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(egresos.listarContado).toHaveBeenLastCalledWith(sumarMeses(mesActual(), -1)));
  });

  test('borrar pide confirmación', async () => {
    egresos.listarContado.mockResolvedValue(mes);
    egresos.eliminarEgreso.mockResolvedValue();
    const u = userEvent.setup();
    render(<Contado />);
    await screen.findByText('COTO');
    await u.click(screen.getByRole('button', { name: 'Borrar COTO' }));
    expect(egresos.eliminarEgreso).not.toHaveBeenCalled();
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar' }));
    expect(egresos.eliminarEgreso).toHaveBeenCalledWith(1);
  });
});
