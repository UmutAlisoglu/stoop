// Deterministic frame capture. Drives an installed Chrome over the DevTools protocol, no extra packages.
//   node tools/capture.mjs --t 1,4.5,12 --size 2560x1440 --sub 16 --out renders/check
//   node tools/capture.mjs --video --fps 60 --size 2560x1440 --sub 8
//   --solo waits for an idle graphics card (for timing), --query game=1 opens the game instead of the shot, --eval runs code in the page first
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { serve, port, url as local } from './serve.mjs';
import { gpu, free } from './gpu.mjs';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) {
    const v = process.argv[i + 1];
    if (v === undefined || v.startsWith('--')) args[a.slice(2)] = true;
    else { args[a.slice(2)] = v; i++; }
  }
}
const [W, H] = (args.size || '1920x1080').split('x').map(Number);
const sub = Number(args.sub || 8);
const out = resolve(args.out || 'renders/check');
const url = args.url || local; if (!args.url) await serve(); const lane = await gpu(args.solo);
const query = args.query ? '&' + args.query : '';
mkdirSync(out, { recursive: true });

const chromePaths = [process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean);
const chrome = chromePaths.find(existsSync);
if (!chrome) throw new Error('Chrome not found, set CHROME_PATH');

const profile = join(tmpdir(), 'stoop-capture-slot' + (args.slot || port + '-' + lane));
// Chrome picks a free port and writes it into its own profile, so parallel captures can never talk to each other's browser
const portFile = join(profile, 'DevToolsActivePort'); rmSync(portFile, { force: true });
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--force_high_performance_gpu', '--ignore-gpu-blocklist',
  '--enable-gpu-rasterization', '--disable-background-timer-throttling', '--disable-gpu-watchdog', '--hide-scrollbars', '--force-device-scale-factor=1',
  `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });

let done = false;
const cleanup = () => { if (!done) { done = true; try { proc.kill(); } catch {} } };
process.on('exit', () => { try { proc.kill(); } catch {} free(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 100 && !target; i++) {
  await sleep(100);
  try { const port = readFileSync(portFile, 'utf8').split('\n')[0].trim(); target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
}
if (!target) throw new Error('Chrome did not start');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
let errors = 0, broken = '';
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); }
  else if (d.method === 'Runtime.consoleAPICalled' && (['error', 'warning'].includes(d.params.type) || args.verbose)) {
    if (errors++ < 14) console.log('[page ' + d.params.type + ']', d.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 2600));
  } else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && /status of (500|404)/.test(d.params.entry.text) && !/favicon/.test(d.params.entry.url || '')) { broken = d.params.entry.url; console.log('[load error]', broken); }
  else if (d.method === 'Runtime.exceptionThrown') console.log('[exception]', (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 1500));
};
const send = (method, params = {}) => new Promise((res, rej) => { pending.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const t0 = Date.now();
await send('Page.navigate', { url: `${url}?capture=1&w=${W}&h=${H}${query}` });
let ok = false;
for (let i = 0; i < 900 && !broken; i++) {
  await sleep(100);
  const s = await evaluate('window.__fail ? "fail:"+window.__fail : (window.__ready ? "ready" : "")').catch(() => '');
  if (s === 'ready') { ok = true; break; }
  if (s && s.startsWith('fail')) { console.log(s); break; }
}
if (!ok) { console.log('page not ready'); cleanup(); await sleep(300); process.exit(1); }
console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s`, args.verbose ? await evaluate('window.__info || ""') : '', await evaluate('(window.__times||[]).join(" | ")'));
if (args.eval) console.log('eval:', JSON.stringify(await evaluate(args.eval)));

const save = async (t, file, type, q) => {
  const b64 = await evaluate(`window.__shot.${args.live ? `live(${t}, '${type}', ${q})` : `frame(${t}, ${sub}, '${type}', ${q})`}`);
  writeFileSync(file, Buffer.from(b64.slice(b64.indexOf(',') + 1), 'base64'));
};

if (args.video) {
  const fps = Number(args.fps || 60);
  const from = Number(args.from || 0), to = Number(args.to || 16);
  const file = resolve(args.file || 'renders/peregrine-stoop.mp4');
  mkdirSync(resolve(file, '..'), { recursive: true });
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(args.crf || 15), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const a = Math.round(from * fps), b = Math.round(to * fps), s0 = Date.now();
  for (let i = a; i < b; i++) {
    const b64 = await evaluate(`window.__shot.frame(${i / fps}, ${sub}, 'image/jpeg', 0.97)`);
    const buf = Buffer.from(b64.slice(b64.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if ((i - a) % 60 === 0) console.log(`frame ${i - a}/${b - a}  ${((Date.now() - s0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('wrote', file);
} else if (args.t) {
  let list = String(args.t).split(',').map(Number);
  if (String(args.t).includes(':')) { const [a, b, s] = args.t.split(':').map(Number); list = []; for (let t = a; t <= b + 1e-6; t += s) list.push(+t.toFixed(4)); }
  const jpg = !!args.jpg;
  for (const t of list) await save(t, join(out, `${args.prefix || 'f'}_${t.toFixed(3).padStart(6, '0')}.${jpg ? 'jpg' : 'png'}`), jpg ? 'image/jpeg' : 'image/png', 0.93);
  console.log('saved', list.length, 'frames to', out);
}
if (args.after) console.log('after:', JSON.stringify(await evaluate(args.after)));
await send('Browser.close').catch(() => {}); await sleep(600); cleanup(); process.exit(0);
