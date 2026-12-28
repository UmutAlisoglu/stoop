// A small queue for the graphics card: at most two captures render at once, and a timing run (--solo) waits until it is alone.
import { openSync, closeSync, writeSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const file = (i) => join(tmpdir(), `stoop-gpu-${i}.lock`), held = new Set();
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const grab = (i) => { try { const f = openSync(file(i), 'wx'); writeSync(f, String(process.pid)); closeSync(f); held.add(i); return true; } catch { try { const p = +readFileSync(file(i), 'utf8'); if (p && !alive(p)) rmSync(file(i), { force: true }); } catch {} return false; } };
export const free = () => { for (const i of held) rmSync(file(i), { force: true }); held.clear(); };
process.on('exit', free);
export async function gpu(solo) {
  const t0 = Date.now(); for (;;) { if (solo) { if ((held.has(0) || grab(0)) && (held.has(1) || grab(1))) break; } else if (grab(0) || grab(1)) break; await new Promise((r) => setTimeout(r, 150 + Math.random() * 200)); }
  if (Date.now() - t0 > 3000) console.log(`waited ${((Date.now() - t0) / 1000).toFixed(0)}s for the graphics card`);
  return held.has(0) ? 0 : 1;
}
