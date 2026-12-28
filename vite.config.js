import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/'); // ignore other copies below this one, but never this copy itself, or edits would be served stale
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', hmr: false, watch: { ignored: [here + '.wt/**', here + 'renders/**'] }, fs: { strict: false } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
