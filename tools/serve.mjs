// Shared by play.mjs and capture.mjs: use the dev server if it is running, otherwise start one. Returns a function that stops what was started.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const url = 'http://127.0.0.1:5173/';
const up = async () => { try { return (await (await fetch(url)).text()).includes('<title>Stoop'); } catch { return false; } };
export async function serve() {
  if (await up()) return () => {};
  const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--port', '5173', '--strictPort'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const stop = () => { try { server.kill(); } catch {} }; process.on('exit', stop);
  for (let i = 0; i < 100; i++) { if (await up()) return stop; if (server.exitCode !== null) break; await new Promise((r) => setTimeout(r, 100)); }
  stop(); console.error('The dev server could not start. Is port 5173 in use by something else? Has "npm install" been run?'); process.exit(1);
}
