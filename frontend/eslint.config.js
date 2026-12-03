// Configuración de ESLint del frontend (formato "flat config", ESLint 10).
// Base: reglas recomendadas de ESLint + @eslint-react (incluye rules-of-hooks y exhaustive-deps).
// No hay formateador: solo se buscan errores reales.
import js from '@eslint/js';
import globals from 'globals';
import eslintReact from '@eslint-react/eslint-plugin';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  // Carpetas que no se revisan (el build y las dependencias no son código propio)
  { ignores: ['node_modules/**', 'dist/**', 'coverage/**'] },

  // Código de la aplicación: entorno navegador
  {
    files: ['**/*.{js,jsx}'],
    plugins: { js },
    extends: ['js/recommended'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      // Se permite no usar variables con `_` y omitir campos al desestructurar
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },

  // Reglas de React y de hooks
  eslintReact.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    rules: {
      // Cargar datos al abrir la pantalla (setState dentro de useEffect, con el flag `vigente` para descartar
      // respuestas viejas) es el patrón de toda la app: la regla lo marca aunque sea correcto
      '@eslint-react/set-state-in-effect': 'off',
      // Reglas de estilo/nomenclatura: no aportan errores reales y marcan nombres de refs e ids ya usados
      '@eslint-react/naming-convention-ref-name': 'off',
      '@eslint-react/naming-convention-id-name': 'off',
      '@eslint-react/naming-convention-context-name': 'off',
    },
  },

  // Tests y archivos de configuración: también corren en Node (process, global, etc.)
  {
    files: ['tests/**', 'src/**/*.test.{js,jsx}', '*.config.js'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // Los tests envuelven componentes con `Context.Provider` y leen contextos directamente
      '@eslint-react/no-context-provider': 'off',
      '@eslint-react/no-use-context': 'off',
    },
  },
]);
