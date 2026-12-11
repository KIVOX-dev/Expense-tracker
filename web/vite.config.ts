import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import pkg from './package.json';

// Unique per build: the commit on Vercel/CI, otherwise a timestamp. The running app compares it with
// /version.json to know when a newer build is live.
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || Date.now().toString(36)).slice(0, 12);

/** Writes dist/version.json, which the app polls to offer updates. */
const versionFile = (): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, build: BUILD_ID }) });
  },
});

export default defineConfig({
  plugins: [react(), tailwind(), versionFile()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: { port: 3000, proxy: { '/api': process.env.API_PROXY || 'http://localhost:4000' } },
});
