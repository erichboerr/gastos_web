// Configuración de ESLint del backend (formato "flat config" de ESLint 9).
// Reglas recomendadas de ESLint + entorno Node. No hay formateador: solo se buscan errores reales
// (variables sin usar, referencias inexistentes, código inalcanzable...).
import js from '@eslint/js';
import globals from 'globals';

export default [
  // Carpetas que no se revisan
  { ignores: ['node_modules/**', 'backups/**', 'coverage/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module', // ES Modules (import/export)
      globals: globals.node,
    },
    rules: {
      // Se permite no usar un parámetro o variable si empieza con guion bajo (ej.: `_req`) y omitir campos al
      // desestructurar (`const { refreshRow, ...publica } = sesion`: sirve justamente para quitar `refreshRow`);
      // los argumentos anteriores a uno usado tampoco molestan (típico de los middlewares de Express)
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
];
