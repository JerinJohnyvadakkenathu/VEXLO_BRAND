import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': 'https://handsome-motivation-production-736bb1bb.up.railway.app',
      '/uploads': 'https://handsome-motivation-production-736bb1bb.up.railway.app',
    },
  },
});
