// Avisos de configuración insegura en producción (sin base de datos).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { advertenciasDeConfiguracion } from '../src/config/advertencias.js';

// Configuración "sana" de producción; cada test cambia lo que quiere probar
const sana = (cambios = {}) => ({
  entorno: 'production',
  trustProxy: true,
  auth: { cookieSegura: true, rondasBcrypt: 12 },
  db: { usuario: 'gastos' },
  respaldos: { automatico: true },
  ...cambios,
});

describe('advertenciasDeConfiguracion', () => {
  test('una configuración sana de producción no advierte nada', () => {
    assert.deepEqual(advertenciasDeConfiguracion(sana()), []);
  });

  test('fuera de producción nunca advierte (desarrollo y tests usan estos valores a propósito)', () => {
    const insegura = sana({ entorno: 'development', trustProxy: false, auth: { cookieSegura: false, rondasBcrypt: 4 } });
    assert.deepEqual(advertenciasDeConfiguracion(insegura), []);
    assert.deepEqual(advertenciasDeConfiguracion({ ...insegura, entorno: 'test' }), []);
  });

  test('COOKIE_SECURE=false avisa, y aclara que sin HTTPS es aceptable', () => {
    const [aviso, ...resto] = advertenciasDeConfiguracion(sana({ auth: { cookieSegura: false, rondasBcrypt: 12 } }));
    assert.equal(resto.length, 0);
    assert.match(aviso, /COOKIE_SECURE=false/);
    assert.match(aviso, /red local/);
  });

  test('TRUST_PROXY=false avisa', () => {
    const [aviso] = advertenciasDeConfiguracion(sana({ trustProxy: false }));
    assert.match(aviso, /TRUST_PROXY=false/);
  });

  test('bcrypt con pocas rondas avisa e indica el valor', () => {
    const [aviso] = advertenciasDeConfiguracion(sana({ auth: { cookieSegura: true, rondasBcrypt: 4 } }));
    assert.match(aviso, /BCRYPT_RONDAS=4/);
  });

  test('conectarse como «postgres» avisa', () => {
    const [aviso] = advertenciasDeConfiguracion(sana({ db: { usuario: 'postgres' } }));
    assert.match(aviso, /superusuario/);
  });

  test('backup automático apagado avisa', () => {
    const [aviso] = advertenciasDeConfiguracion(sana({ respaldos: { automatico: false } }));
    assert.match(aviso, /BACKUP_AUTOMATICO=false/);
  });

  test('con varios problemas devuelve un aviso por cada uno', () => {
    const avisos = advertenciasDeConfiguracion(sana({
      trustProxy: false, auth: { cookieSegura: false, rondasBcrypt: 12 }, db: { usuario: 'postgres' },
    }));
    assert.equal(avisos.length, 3);
  });
});
