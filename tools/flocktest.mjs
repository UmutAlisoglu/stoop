// Tests the free flocks of the game (src/life/flocks.js).
//   node tools/flocktest.mjs --check             no graphics: walls, jumps, sight, evasion, landing, milliseconds
//   node tools/flocktest.mjs                     pictures of every behaviour in renders/flocks: sit, street, burst, fly, land, split, strike
//   node tools/flocktest.mjs burst,land --tile 960x540 --cols 2 --dist 4 --at 0,40,-300 --ev 1 --sub 8 --speed 60
import { spawnSync } from 'node:child_process'; import { mkdirSync, renameSync } from 'node:fs'; import { join } from 'node:path'; import { root } from './serve.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
if (a.includes('--check')) { const { World } = await import('../src/game/world.js'), { check } = await import('../src/life/flockcheck.js'); process.exit(check(World) ? 0 : 1); }
const { STAGE } = await import('../src/life/flockcheck.js'), names = a[0] && !a[0].startsWith('--') ? a[0].split(',') : Object.keys(STAGE), [w, h] = opt('tile', '960x540').split('x').map(Number), out = join(root, 'renders/flocks'); mkdirSync(out, { recursive: true });
const cfg = { jobs: names.map((name) => ({ name, times: opt('times') ? opt('times').split(',').map(Number) : STAGE[name] })), w, h, sub: +opt('sub', 8), cols: +opt('cols', 2), at: opt('at', '0,40,-300').split(',').map(Number), ev: +opt('ev', 1), dist: +opt('dist', 0), speed: +opt('speed', 0) };
const r = spawnSync(process.execPath, [join(root, 'tools/capture.mjs'), '--size', `${w}x${h}`, '--query', 'game=1&skip=steam', '--eval', `import('/src/life/flockcheck.js').then((m)=>m.stage(${JSON.stringify(cfg)}))`, '--t', names.map((_, i) => i).join(','), '--sub', String(cfg.sub), '--out', out, '--jpg'], { cwd: root, encoding: 'utf8' }), txt = r.stdout + r.stderr;
if (r.status || /exception|page error|failed|rror:/.test(txt)) console.log(txt.slice(0, 3000)); names.forEach((n, i) => { try { renameSync(join(out, `f_${i.toFixed(3).padStart(6, '0')}.jpg`), join(out, n + '.jpg')); } catch {} }); console.log('wrote', names.join(', '), 'to', out);
