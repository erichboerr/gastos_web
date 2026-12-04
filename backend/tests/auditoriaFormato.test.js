// Auditoría — formato y filtro de campos (sin base de datos).
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { auditar, destino, EVENTOS } from '../src/utils/auditoria.js';

const original = destino.escribir;
let lineas;
beforeEach(() => { lineas = []; destino.escribir = (l) => lineas.push(l); });
afterEach(() => { destino.escribir = original; });

describe('auditar', () => {
  test('escribe una sola línea con el evento y los campos permitidos', () => {
    auditar('LOGIN_OK', { ip: '192.168.0.10', usuarioId: 3, username: 'erich' });
    assert.deepEqual(lineas, ['AUDITORIA LOGIN_OK usuarioId=3 username=erich ip=192.168.0.10']);
  });

  test('descarta cualquier campo no permitido: contraseñas y tokens nunca llegan al log', () => {
    auditar('LOGIN_OK', {
      username: 'erich', password: 'SuperSecreta1', passwordHash: '$2b$12$abc', accessToken: 'eyJ.x.y', refreshToken: 'tok',
    });
    assert.equal(lineas.length, 1);
    for (const prohibido of ['SuperSecreta1', '$2b$12', 'eyJ', 'tok', 'password']) {
      assert.ok(!lineas[0].includes(prohibido), prohibido);
    }
  });

  test('omite los campos vacíos', () => {
    auditar('LOGIN_BLOQUEADO', { ip: '10.0.0.1', username: undefined, motivo: null, archivo: '' });
    assert.deepEqual(lineas, ['AUDITORIA LOGIN_BLOQUEADO ip=10.0.0.1']);
  });

  test('un valor con saltos de línea o espacios no puede falsificar otra línea del log', () => {
    auditar('LOGIN_FALLIDO', { username: 'x\nAUDITORIA LOGIN_OK usuarioId=1' });
    assert.equal(lineas.length, 1);
    assert.ok(!lineas[0].includes('\n'));
    assert.equal(lineas[0].split(' ').length, 3); // AUDITORIA, evento y un único campo
  });

  test('los valores se recortan a 80 caracteres', () => {
    auditar('LOGIN_FALLIDO', { username: 'a'.repeat(500) });
    assert.equal(lineas[0].split('username=')[1].length, 80);
  });

  test('rechaza un evento que no existe (evita errores de tipeo)', () => {
    assert.throws(() => auditar('LOGIN_OKK'), /desconocido/);
  });

  test('la lista de eventos cubre lo pedido en el backlog', () => {
    for (const e of ['LOGIN_OK', 'LOGIN_FALLIDO', 'PASSWORD_CAMBIADA', 'USUARIO_CREADO', 'USUARIO_DESACTIVADO', 'RESPALDO_RESTAURADO']) {
      assert.ok(EVENTOS[e], e);
    }
  });
});
