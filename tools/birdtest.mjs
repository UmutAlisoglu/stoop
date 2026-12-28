// Animation test of the live falcon. Plays a scripted flight (src/life/birdtest.js) and writes contact sheets to renders/birds.
//   node tools/birdtest.mjs                      every scene, chase / side / front / top
//   node tools/birdtest.mjs flap,roll            only these
//   node tools/birdtest.mjs flap --views close --n 12 --tile 960x540 --sub 8
//   node tools/birdtest.mjs --at 0,150,60 --ev 1 another place in the city, another exposure     --set '{"tuck":0.5}' holds values of S
//   node tools/birdtest.mjs --check              no graphics: same pose at 30, 60, 144 steps per second, no jumps, no NaN, milliseconds per step
import { spawnSync } from 'node:child_process'; import { mkdirSync, renameSync } from 'node:fs'; import { join } from 'node:path'; import { root } from './serve.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
if (a.includes('--check')) { const { check } = await import('../src/life/birdcheck.js'); process.exit(check() ? 0 : 1); }
const { SCENES } = await import('../src/life/birdtest.js'); const names = (a[0] && !a[0].startsWith('--') ? a[0].split(',') : Object.keys(SCENES)), n = +opt('n', 8), [w, h] = opt('tile', '400x260').split('x').map(Number), views = opt('views', 'chase,side,front,top').split(','), out = join(root, 'renders/birds'); mkdirSync(out, { recursive: true });
const from = opt('from'), jobs = names.map((name) => { const [p, q] = from ? [+from, +opt('to', from)] : SCENES[name] || [0, 0]; return { name, views, tweak: JSON.parse(opt('set', 'null')), times: Array.from({ length: n }, (_, i) => +(p + (q - p) * i / Math.max(1, n - 1)).toFixed(4)) }; }), cfg = { jobs, w, h, sub: +opt('sub', 4), at: opt('at', '0,150,60').split(',').map(Number), ev: +opt('ev', 1.1), level: a.includes('--level') };
const r = spawnSync(process.execPath, [join(root, 'tools/capture.mjs'), '--size', `${w}x${h}`, '--query', 'game=1&skip=birds,steam', '--eval', `import('/src/life/birdtest.js').then((m)=>m.sheets(${JSON.stringify(cfg)}))`, '--t', jobs.map((_, i) => i).join(','), '--sub', String(cfg.sub), '--out', out, '--jpg'], { cwd: root, encoding: 'utf8' }), txt = r.stdout + r.stderr;
if (r.status || /exception|page error|failed/.test(txt)) console.log(txt.slice(0, 3000)); jobs.forEach((j, i) => { try { renameSync(join(out, `f_${i.toFixed(3).padStart(6, '0')}.jpg`), join(out, j.name + '.jpg')); } catch {} }); console.log('wrote', names.join(', '), 'to', out);
