import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://wan21-video-worker.chandruchandru9045.workers.dev',
        changeOrigin: true,
        secure: true,
      },
    },
  },
});
