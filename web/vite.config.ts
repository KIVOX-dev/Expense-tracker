import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import pkg from './package.json';
export default defineConfig({
  plugins: [react(), tailwind()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) }, // shown in Settings
  server: { port: 3000, proxy: { '/api': process.env.API_PROXY || 'http://localhost:4000' } },
});
