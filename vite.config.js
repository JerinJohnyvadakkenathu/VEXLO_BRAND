import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/VEXLO_BRAND/',
  server: {
    proxy: {
      '/api': 'https://vexlo-brand-production.up.railway.app',
      '/uploads': 'https://vexlo-brand-production.up.railway.app',
    },
  },
});
