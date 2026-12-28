// Shared by play.mjs and capture.mjs: use the dev server if it is running, otherwise start one. Returns a function that stops what was started.
// A copy of the repo under .wt/<name> gets its own port, so several people (or agents) can work side by side.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wt = root.match(/[\\/]\.wt[\\/]([\w-]+)/)?.[1]; let h = 0; for (const c of wt || '') h = (h * 31 + c.charCodeAt(0)) % 200;
export const port = +process.env.STOOP_PORT || (wt ? 5200 + h : 5173), url = `http://127.0.0.1:${port}/`;
const up = async () => { try { return (await (await fetch(url)).text()).includes('<title>Stoop'); } catch { return false; } };
export async function serve() {
  if (await up()) return () => {};
  const vite = join(dirname(createRequire(join(root, 'package.json')).resolve('vite/package.json')), 'bin/vite.js');
  const server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const stop = () => { try { server.kill(); } catch {} }; process.on('exit', stop);
  for (let i = 0; i < 150; i++) { if (await up()) return stop; if (server.exitCode !== null) break; await new Promise((r) => setTimeout(r, 100)); }
  stop(); console.error(`The dev server could not start. Is port ${port} in use by something else? Has "npm install" been run?`); process.exit(1);
}
