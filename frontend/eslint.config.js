// Configuración de ESLint del frontend (formato "flat config" de ESLint 9).
// Reglas recomendadas de ESLint + React + reglas de hooks (detectan dependencias olvidadas en useEffect, etc.).
// No hay formateador: solo se buscan errores reales.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  // Carpetas que no se revisan
  { ignores: ['node_modules/**', 'dist/**', 'coverage/**'] },
  js.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'], // React 19: no hace falta importar React para usar JSX
  reactHooks.configs.flat.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      // Los componentes no declaran propTypes (el proyecto no usa TypeScript ni prop-types)
      'react/prop-types': 'off',
      // Desactivada a propósito: marca el patrón «cargar datos al abrir la pantalla» (useEffect → función async que
      // hace setState), que usan las 11 pantallas con datos. Ese patrón es válido (las respuestas viejas se descartan
      // con una bandera `vigente`, ver CLAUDE.md) y reescribirlo exigiría una librería de datos o Suspense.
      // El resto de las reglas de hooks (dependencias del efecto, orden de hooks) sigue activo.
      'react-hooks/set-state-in-effect': 'off',
      // Igual que en el backend: guion bajo y omitir campos al desestructurar son usos válidos
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
  // Los tests corren en Vitest (jsdom): `vi`, `describe`, etc. se importan, pero hay globales de Node/navegador
  {
    files: ['tests/**/*.{js,jsx}', '*.config.js'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
];
