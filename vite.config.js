import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', hmr: false, watch: { ignored: ['**/.wt/**', '**/renders/**'] }, fs: { strict: false } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
