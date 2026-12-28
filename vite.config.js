import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
// leave out the other copies of the repo and the renders inside this one. Relative to this folder: a plain '**/.wt/**' also matches a copy that itself lives in .wt, and then the server keeps handing out old code
const root = fileURLToPath(new URL('.', import.meta.url)), skip = (p) => /^[\\/]?(\.wt|renders)([\\/]|$)/.test(p.slice(root.length));
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', hmr: false, watch: { ignored: [skip] }, fs: { strict: false } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
