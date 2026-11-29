import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Backend to proxy API and WebSocket calls to. Override to run against another instance,
// e.g. BACKEND_URL=http://localhost:8081 npm run dev
const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:8080';

export default defineConfig({
  plugins: [react()],
  define: {
    global: 'window', // Polyfill Node global
  },
  server: {
    proxy: {
      '/api': {
        target: backendUrl,
        changeOrigin: true,
      },
      '/ws': {
        target: backendUrl,
        ws: true,
      },
    },
  },
});
