import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': 'https://vexlo-brand-production.up.railway.app',
      '/uploads': 'https://vexlo-brand-production.up.railway.app',
    },
  },
});
