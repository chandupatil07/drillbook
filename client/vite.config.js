import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Same origin in development as in production, so the session cookie just works.
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4000' } },
});
