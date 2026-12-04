// Configuración de Vite (compilador del frontend) y de Vitest (tests).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Acepta conexiones de la red local para probar desde el celular (http://IP-de-la-PC:5173)
    host: true,
    port: 5173,
    // El navegador habla SIEMPRE con el mismo origen: Vite reenvía /api al backend.
    // Así la cookie del refresh token (SameSite=Strict) viaja sin configurar CORS.
    proxy: {
      '/api': { target: process.env.VITE_API_DESTINO || 'http://localhost:3000', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    globals: false,
  },
});
