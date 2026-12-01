// Logger de la aplicación (winston). En tests se silencia para no ensuciar la salida.
import winston from 'winston';
import { config } from './env.js';

export const logger = winston.createLogger({
  level: config.esTest ? 'error' : 'info',
  silent: config.esTest,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.printf(({ timestamp, level, message, stack }) =>
      `${timestamp} ${level.toUpperCase()} ${stack || message}`),
  ),
  transports: [new winston.transports.Console()],
});
