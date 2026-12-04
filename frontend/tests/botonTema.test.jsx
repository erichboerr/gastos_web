// El interruptor de tema fija claro/oscuro en <html>, lo recuerda y arranca según lo ya fijado.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { BotonTema } from '../src/components/BotonTema.jsx';

const html = document.documentElement;

describe('botón de tema', () => {
  beforeEach(() => { localStorage.clear(); html.removeAttribute('data-tema'); });
  afterEach(() => { localStorage.clear(); html.removeAttribute('data-tema'); });

  test('sin tema fijado arranca en claro (jsdom no tiene tema de sistema) y pasa a oscuro y vuelve', () => {
    render(<BotonTema />);
    const interruptor = screen.getByRole('switch', { name: 'Tema oscuro' });
    expect(interruptor).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(interruptor);
    expect(interruptor).toHaveAttribute('aria-checked', 'true');
    expect(html).toHaveAttribute('data-tema', 'oscuro');
    expect(localStorage.getItem('gastos.tema')).toBe('oscuro');

    fireEvent.click(interruptor);
    expect(interruptor).toHaveAttribute('aria-checked', 'false');
    expect(html).toHaveAttribute('data-tema', 'claro');
    expect(localStorage.getItem('gastos.tema')).toBe('claro');
  });

  test('si el tema ya estaba fijado en oscuro, arranca activado', () => {
    html.setAttribute('data-tema', 'oscuro');
    render(<BotonTema />);
    expect(screen.getByRole('switch', { name: 'Tema oscuro' })).toHaveAttribute('aria-checked', 'true');
  });
});
