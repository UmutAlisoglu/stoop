// Dive runs in the game: puts the bird at the start, shows the rings, keeps the best run of every line and flies its ghost.
import * as THREE from 'three';
import { clamp, smooth, lerp } from '../engine/core.js';
import { LINES } from './lines.js';
import { Run, medal } from './run.js';
export { LINES };
const HZ = 20, N = 8, KEY = 'run2.'; // samples a second, numbers per sample: place, attitude, wings
const q = new THREE.Quaternion(), v = new THREE.Vector3(), MED = ['', 'Bronze', 'Silver', 'Gold'];
// a run as text: every column squeezed into 16 bits between its smallest and largest value
const pack = (a) => { const n = a.length / N, lo = [], hi = [], o = new Uint16Array(a.length); for (let c = 0; c < N; c++) { lo[c] = 1e9; hi[c] = -1e9; for (let i = 0; i < n; i++) { lo[c] = Math.min(lo[c], a[i * N + c]); hi[c] = Math.max(hi[c], a[i * N + c]); } for (let i = 0; i < n; i++) o[i * N + c] = Math.round((a[i * N + c] - lo[c]) / (hi[c] - lo[c] || 1) * 65535); } let s = ''; const b = new Uint8Array(o.buffer); for (const x of b) s += String.fromCharCode(x); return { lo: lo.map((x) => +x.toFixed(4)), hi: hi.map((x) => +x.toFixed(4)), d: btoa(s) }; };
const unpack = (o) => { const s = atob(o.d), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); const u = new Uint16Array(b.buffer), a = new Float32Array(u.length); for (let i = 0; i < u.length; i++) { const c = i % N; a[i] = o.lo[c] + u[i] / 65535 * (o.hi[c] - o.lo[c]); } return a; };

export class Runs {
  constructor({ F, marks, hud, snd, store, save }) { Object.assign(this, { F, marks, hud, snd, save }); this.best = LINES.map((L) => { try { const o = JSON.parse(store(KEY + L.id, 'null')); return o && o.p > 0 ? { p: o.p, path: o.g ? unpack(o.g) : null } : null; } catch { return null; } }); this.i = 0; this.on = false; this.list = []; this.rec = []; }
  get name() { return LINES[this.i].name; }
  results() { return LINES.map((L, i) => ({ L, p: this.best[i]?.p || 0, m: this.best[i] ? medal(L, this.best[i].p) : 0 })); }
  // what the next medal needs, or the own best once gold is reached
  goal() { const L = LINES[this.i], b = this.best[this.i]?.p || 0, m = medal(L, b); return m < 3 ? `${MED[m + 1]} from ${L.medals[m].toLocaleString('en-US')}` : `Your best: ${b.toLocaleString('en-US')}`; }
  start(i = this.i) { this.i = (i + LINES.length) % LINES.length; this.run = new Run(LINES[this.i]); const s = this.run.start; this.F.launch(s.p, s.d, s.v); this.on = true; this.over = 0; this.rec.length = 0; this.next = 0; this.far = 1e9; this.list = this.run.rings.map((r) => ({ p: r.p, n: r.n, r: r.r, k: 0, grow: 0, miss: false })); this.hud?.card(null); this.hud?.say(this.name, 2.6); this.shown = -1; this.path = this.best[this.i]?.path || null; }
  stop() { this.on = false; this.marks?.clear(); this.hud?.board(null); this.hud?.card(null); }
  // where the best run was at time t
  ghost(t, x, y, z, out) { const a = this.path, n = a.length / N, u = clamp(t * HZ, 0, n - 1.001), i = Math.floor(u), k = u - i, o = i * N, g = (c) => a[o + c] + (a[o + N + c] - a[o + c]) * k; q.set(g(3), g(4), g(5), g(6)).normalize(); const w = g(7); v.set(x * lerp(.52, .19, w), y * (1 - .7 * w), z + Math.abs(x) * .3 * w).applyQuaternion(q); out[0] = g(0) + v.x; out[1] = g(1) + v.y; out[2] = g(2) + v.z; }
  step(dt) {
    const R = this.run, F = this.F, S = F.S, H = this.hud; if (!R.done && !F.down) { while (R.t >= this.next / HZ) { this.rec.push(S.p.x, S.p.y, S.p.z, S.q.x, S.q.y, S.q.z, S.q.w, S.tuck); const m = this.rec, o = m.length - N; if (o >= N && m[o + 3] * m[o - 5] + m[o + 4] * m[o - 4] + m[o + 5] * m[o - 3] + m[o + 6] * m[o - 2] < 0) for (let c = 3; c < 7; c++) m[o + c] *= -1; this.next++; } R.step(dt, F, (what, x) => this.tell(what, x)); }
    // rings: the next one bright, the one after it dimmer, a hint of the third
    for (let k = 0; k < this.list.length; k++) { const l = this.list[k], r = R.rings[k]; if (r.got) { l.grow = clamp((R.t + this.over - r.at) / .5); l.miss = r.got < 0; l.k = (1 - l.grow) ** 2 * (l.miss ? .5 : 1.5); } else { const d = k - R.i, want = R.done || d > 2 ? 0 : [1, .42, .16][d] * smooth(1.2, 5, S.p.distanceTo(r.p)) ; l.k += (want - l.k) * (1 - Math.exp(-6 * dt)); } } this.marks?.show(this.list);
    if (this.marks) { if (this.path) { const t = R.t + this.over, end = this.path.length / N / HZ; let near = 9; const b = this.gp || (this.gp = [0, 0, 0]); this.ghost(t, 0, 0, 0, b); near = Math.hypot(b[0] - S.p.x, b[1] - S.p.y, b[2] - S.p.z); /* it steps aside when it would fill the view */ this.marks.fly((age, x, y, z, out) => this.ghost(t - age, x, y, z, out), dt, smooth(.6, 2.6, near) * smooth(end + .6, end, t)); } else this.marks.ghost.visible = false; }
    if (R.done) this.over += dt; if (H && !R.done) H.board({ big: `${R.i}/${R.rings.length}`, unit: 'rings', points: R.points, text: this.goal() });
    if (H && R.t > .9 && R.i === 0 && !this.taught) H.tip('<kbd>Space</kbd> dives, <kbd>S</kbd> brakes. <kbd>R</kbd> starts again'); else if (H && R.i > 0 && !this.taught) { this.taught = true; H.tip(''); } }
  // the next ring, for an arrow at the edge when it is out of sight
  aims(put) { const R = this.run; if (R.done) return; const r = R.rings[R.i]; put('ring', r.p.x, r.p.y, r.p.z, 0); }
  tell(what, x) { const H = this.hud, s = this.snd; if (what === 'ring') s?.chime(x); else if (what === 'miss') { H?.say('Missed', 1); s?.dull(); } else if (what === 'pull') H?.say(`Out at ${Math.max(1, Math.round(x))} m`, 1.3); else if (what === 'lost') { this.fail('Off the line'); } else if (what === 'done') this.finish(); }
  fail(title) { if (this.run) this.run.done = 'lost'; this.hud?.board(null); this.hud?.card({ title, lead: 'This one does not count.', keys: [['R', 'again'], ['N', 'next run'], ['Esc', 'menu']] }); }
  finish() { const R = this.run, L = LINES[this.i], p = R.points, m = medal(L, p), old = this.best[this.i]?.p || 0, better = p > old; if (better) { const path = Float32Array.from(this.rec); this.best[this.i] = { p, path }; this.save(KEY + L.id, JSON.stringify({ p, g: pack(path) })); } this.snd?.fanfare(m); this.hud?.board(null); const f = (x) => x.toLocaleString('en-US');
    this.hud?.card({ title: m ? MED[m] : 'No medal yet', medal: m, points: f(p), lead: better ? (old ? `New best, ${f(p - old)} more than before.` : m < 3 ? `${MED[m + 1]} from ${f(L.medals[m])}.` : 'The best there is.') : `Your best is ${f(old)}.`, rows: [[`Rings, ${R.got} of ${R.rings.length}`, f(R.ringPts)], [`Top speed, ${Math.round(R.top * 3.6)} km/h`, f(R.speedPts)], ['Close to the walls', f(R.wallPts)], [R.pull ? `Pull-out at ${Math.max(1, Math.round(R.pullAt))} m` : 'Pull-out', f(R.pullPts)]], keys: [['R', 'again'], ['N', 'next run'], ['Esc', 'menu']] }); this.hud?.runs(this.results()); }
}
