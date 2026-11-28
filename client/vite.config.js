import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En développement, toutes les requêtes /api passent par l'API Gateway
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: { '/api': { target: process.env.GATEWAY_URL || 'http://localhost:8080', changeOrigin: true } },
  },
});
