// Rutas /api/auth.
//   POST /login              público, con límite de intentos fallidos
//   POST /refresh            público: la credencial es la cookie del refresh token
//   POST /logout             público: cerrar sesión siempre funciona
//   POST /cambiar-password   requiere sesión (permitido aunque deba cambiarla, es justo para eso)
//   GET  /me                 requiere sesión (idem)
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';
import * as ctrl from '../controllers/authController.js';
import { autenticar } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { cambiarPasswordSchema, loginSchema } from '../validators/authValidator.js';
import { auditar } from '../utils/auditoria.js';
import { demasiadosIntentos } from '../utils/errores.js';

// Express 5 envía solo al errorHandler los errores de los controladores async: no hace falta try/catch

// `loginMaxFallos` es parámetro para poder probar el límite con un número chico
export function crearAuthRouter({ loginMaxFallos = config.auth.loginMaxFallos } = {}) {
  const router = Router();

  // Solo cuentan los intentos fallidos: entrar bien muchas veces no bloquea a nadie
  const limitarLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginMaxFallos,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => {
      auditar('LOGIN_BLOQUEADO', { ip: req.ip }); // quedó registrado desde qué IP se superó el límite
      next(demasiadosIntentos('Demasiados intentos fallidos. Probá de nuevo en unos minutos.'));
    },
  });

  router.post('/login', limitarLogin, validar(loginSchema), ctrl.login);
  router.post('/refresh', ctrl.refrescar);
  router.post('/logout', ctrl.logout);
  router.post('/cambiar-password', autenticar, validar(cambiarPasswordSchema), ctrl.cambiarPassword);
  router.get('/me', autenticar, ctrl.yo);

  return router;
}
