// Avisos de configuración insegura o descuidada para PRODUCCIÓN. Función pura (no escribe en el log ni lee el
// entorno): recibe la configuración y devuelve la lista de textos, así se prueba fácil. server.js los muestra al arrancar.
//
// Solo ADVIERTEN, no frenan el arranque: la app se usa por HTTP dentro de la red local, y ahí `COOKIE_SECURE=true`
// haría que el navegador descarte la cookie de sesión y el login dejara de funcionar al recargar.

// `cfg` es el objeto `config` de env.js (solo se leen entorno, trustProxy, auth, db y respaldos)
export function advertenciasDeConfiguracion(cfg) {
  if (cfg.entorno !== 'production') return []; // en desarrollo y tests estos valores son los esperados

  const avisos = [];
  if (!cfg.auth.cookieSegura) {
    avisos.push(
      'COOKIE_SECURE=false: la cookie de sesión viaja sin cifrar. Es aceptable solo si el acceso es por HTTP dentro '
      + 'de la red local; si se sirve por HTTPS, poné COOKIE_SECURE=true.',
    );
  }
  if (!cfg.trustProxy) {
    avisos.push(
      'TRUST_PROXY=false: detrás de Nginx el límite de intentos de login vería la IP del proxy y todos los '
      + 'dispositivos compartirían el mismo límite. Poné TRUST_PROXY=true si hay un proxy inverso.',
    );
  }
  if (cfg.auth.rondasBcrypt < 10) {
    avisos.push(`BCRYPT_RONDAS=${cfg.auth.rondasBcrypt}: es muy bajo; las contraseñas se descifrarían más rápido por fuerza bruta. Usá 12.`);
  }
  if (cfg.db.usuario === 'postgres') {
    avisos.push('La API se conecta como el superusuario "postgres": creá un usuario propio, dueño solo de la base de la aplicación.');
  }
  if (!cfg.respaldos.automatico) {
    avisos.push('BACKUP_AUTOMATICO=false: no se hará el backup diario de las 00:00 ni el del arranque.');
  }
  return avisos;
}
