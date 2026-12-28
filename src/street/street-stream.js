import { BLOCK, COL, HALF, EXTENT, halfOf, hash } from './street-grid.js';
import { REC, record, boxIn, eye } from './street-kit.js';
import { rng } from '../engine/core.js';

// Which pieces of street can be seen, and what stands in them.
// The grid is cut into segments (one block of street each). Every sample the visible ones are listed, nearest detail first.
// Furniture is generated per segment from its own seed when the camera comes near and kept in one of a fixed number of slots,
// so flying through the city allocates nothing once the slots have grown to size.
const NK = EXTENT.x * 2 + 1, NJ = EXTENT.j1 - EXTENT.j0 + 1, Z4 = [0, 0, 0, 0];
class Slot { constructor() { this.L = []; this.seg = null; } // L: one growing list of records per kind
  add(kind, x, y, z, ry = 0, I = Z4, T = Z4, sx = 1, sy = sx, sz = sx) { let l = this.L[kind.id]; if (!l) l = this.L[kind.id] = { kind, n: 0, C: null, A: new Float32Array(REC * 16) }; if ((l.n + 1) * REC > l.A.length) { const B = new Float32Array(l.A.length * 2); B.set(l.A); l.A = B; } record(l.A, l.n++ * REC, x, y, z, ry, I, T, sx, sy, sz); }
  clear() { for (let i = 0; i < this.L.length; i++) if (this.L[i]) { this.L[i].n = 0; this.L[i].C = null; } } }

const PT = new Float64Array(2); // the point sees() looks for
export class Streets {
  constructor(solids, { slots = 190, near = 620, far = 3600 } = {}) {
    this.near = near; this.far = far; this.list = []; this.vis = []; this.nv = 0; this.kinds = []; this.gen = []; this.clock = 0; this.map = new Array(NK * NJ * 2).fill(null);
    for (let k = -EXTENT.x; k <= EXTENT.x; k++) for (let j = EXTENT.j0; j <= EXTENT.j1; j++) for (const ax of ['z', 'x']) { if (ax === 'z' ? j === EXTENT.j1 : k === EXTENT.x) continue; const s = { ax, k, j, id: this.list.length, seed: (hash(k, j, ax === 'z' ? 1 : 2) * 4294967296) >>> 0, slot: null, d: 0, open: 0, on: false, x0: 0, x1: 0, z0: 0, z1: 0 }; const h = ax === 'z' ? halfOf(k) : HALF;
      // a z segment owns the junction at its start, so its box begins behind the crossing
      if (ax === 'z') { s.x0 = k * COL - h; s.x1 = k * COL + h; s.z1 = -j * BLOCK + 14; s.z0 = -(j + 1) * BLOCK + 14; } else { s.x0 = k * COL + halfOf(k); s.x1 = (k + 1) * COL - halfOf(k + 1); s.z0 = -j * BLOCK - h; s.z1 = -j * BLOCK + h; }
      this.list.push(s); this.map[this.key(ax, k, j)] = s; this.vis.push(null); }
    this.slots = Array.from({ length: slots }, () => new Slot()); this.free = this.slots.slice(); this.want = []; this.setWalls(solids);
  }
  key(ax, k, j) { return ((k + EXTENT.x) * NJ + (j - EXTENT.j0)) * 2 + (ax === 'x' ? 1 : 0); }
  at(ax, k, j) { return k < -EXTENT.x || k > EXTENT.x || j < EXTENT.j0 || j > EXTENT.j1 ? null : this.map[this.key(ax, k, j)]; }
  use(kind) { if (kind.id === undefined) { kind.id = this.kinds.length; this.kinds.push(kind); } return kind; }

  // ---- hidden streets. Blocks are nearly solid, so what a block hides is found by walking the line of sight over a height per block:
  // the lowest roof that covers it, taken from the collision solids. Streets themselves never hide anything.
  setWalls(solids) { const nx = 6, nz = 6, WX = this.WX = NK + 1, W = this.wall = new Float32Array(WX * (NJ + 1)), H = new Float32Array(W.length * nx * nz);
    for (const b of solids || []) { const k0 = Math.floor(b.min[0] / COL), k1 = Math.floor(b.max[0] / COL), j0 = Math.floor(-b.max[2] / BLOCK), j1 = Math.floor(-b.min[2] / BLOCK); for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { const a = k + EXTENT.x, c = j - EXTENT.j0; if (a < 0 || c < 0 || a >= NK || c >= NJ) continue; const hl = halfOf(k), w = COL - hl - halfOf(k + 1), i = (c * WX + a) * nx * nz;
      for (let p = 0; p < nx; p++) { const x = k * COL + hl + w * (p + .5) / nx; if (x < b.min[0] - 2.2 || x > b.max[0] + 2.2) continue; for (let q = 0; q < nz; q++) { const z = -j * BLOCK - 14 - 92 * (q + .5) / nz; if (z > b.min[2] - 1.2 && z < b.max[2] + 1.2 && b.max[1] > H[i + p * nz + q]) H[i + p * nz + q] = b.max[1]; } } } }
    for (let i = 0; i < W.length; i++) { let m = 1e9; for (let q = 0; q < nx * nz; q++) m = Math.min(m, H[i * nx * nz + q]); W[i] = m; } }
  // is (x, y, z) in the open as seen from the camera?
  sees() { const x = PT[0], y = 5, z = PT[1], ox = eye.x, oz = eye.z, oy = eye.y, dx = x - ox, dz = z - oz, dy = y - oy; if (Math.abs(dx) + Math.abs(dz) < 30) return true; const t = oy > 400 ? (oy - 400) / (oy - y) : 0;
    let k = Math.floor((ox + dx * t) / COL), j = Math.floor(-(oz + dz * t) / BLOCK); const sk = dx > 0 ? 1 : -1, sj = dz < 0 ? 1 : -1, ix = 1 / (Math.abs(dx) < 1e-6 ? 1e-6 : dx), iz = 1 / (Math.abs(dz) < 1e-6 ? 1e-6 : dz);
    for (let g = 0; g < 90; g++) { const tx = ((k + (sk > 0 ? 1 : 0)) * COL - ox) * ix, tz = (-(j + (sj > 0 ? 1 : 0)) * BLOCK - oz) * iz, a = k + EXTENT.x, c = j - EXTENT.j0;
      if (a >= 0 && c >= 0 && a < NK - 1 && c < NJ - 1) { const h = this.wall[c * this.WX + a]; if (h > 2) { let p = (k * COL + halfOf(k) + .5 - ox) * ix, q = ((k + 1) * COL - halfOf(k + 1) - .5 - ox) * ix, r = (-(j + 1) * BLOCK + HALF + .8 - oz) * iz, s = (-j * BLOCK - HALF - .8 - oz) * iz; const p0 = Math.max(Math.min(p, q), Math.min(r, s), 0), p1 = Math.min(Math.max(p, q), Math.max(r, s), 1); if (p0 < p1 && Math.min(oy + dy * p0, oy + dy * p1) < h) return false; } }
      if (Math.min(tx, tz) >= 1) return true; if (tx < tz) k += sk; else j += sj; } return true; }
  // any point of a segment in the open? sampled along both kerbs and the middle, a different third every time
  test(s, n) { const lng = s.ax === 'z', f = this.clock % 3, m = n > 3 ? 3 : 1; for (let i = 0; i < n; i++) { const u = (i + (f + .5) / 3) / n; for (let e = 0; e < m; e++) { const v = m === 1 ? .5 : .04 + .46 * e; PT[0] = s.x0 + (s.x1 - s.x0) * (lng ? v : u); PT[1] = s.z0 + (s.z1 - s.z0) * (lng ? u : v); if (this.sees()) return true; } } return false; }
  dist(s, c) { const x = Math.max(s.x0 - c.x, c.x - s.x1, 0), z = Math.max(s.z0 - c.z, c.z - s.z1, 0); return Math.sqrt(x * x + z * z + c.y * c.y); }

  // list what can be seen, load what is near. `cut`: the camera jumped, so everything needed is loaded at once
  update(cam, cut, all) {
    this.clock++; const kc = Math.round(cam.x / COL), jc = Math.round(-cam.z / BLOCK), R = this.far, rk = Math.ceil(R / COL), rj = Math.ceil(R / BLOCK), want = this.want; let nv = 0, nw = 0;
    const k0 = Math.max(-EXTENT.x, kc - rk), k1 = Math.min(EXTENT.x, kc + rk), j0 = Math.max(EXTENT.j0, jc - rj), j1 = Math.min(EXTENT.j1, jc + rj);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let a = 0; a < 2; a++) { const s = this.map[((k + EXTENT.x) * NJ + (j - EXTENT.j0)) * 2 + a]; if (!s) continue; const dx = Math.max(s.x0 - cam.x, cam.x - s.x1, 0), dz = Math.max(s.z0 - cam.z, cam.z - s.z1, 0), d = s.d = Math.sqrt(dx * dx + dz * dz + cam.y * cam.y); if (d > R) continue;
      if (!s.slot && d < this.near - 40) want[nw++] = s; if (!boxIn(s.x0 - 3, s.z0 - 3, s.x1 + 3, s.z1 + 3, 14)) { s.on = false; continue; }
      // sight lines are tested in turns and remembered for a moment, so nothing flickers at corners
      if (d < 40) s.open = 45; else if (cut) { s.open = 0; for (let q = 0; q < 3 && !s.open; q++) { if (this.test(s, 7)) s.open = 45; this.clock++; } this.clock -= 3; } else { const nr = d < this.near, e = nr ? 3 : 12; if (!s.on || (this.clock + s.id) % e === 0) { if (this.test(s, nr ? 7 : 3)) s.open = 45; else if (s.open > 0) s.open -= nr ? 3 : 12; } }
      s.on = true; if (s.open > 0) this.vis[nv++] = s; }
    this.nv = nv;
    if (nw) { let n = cut || all ? 1e3 : 2; if (cut || all) { want.length = nw; want.sort((a, b) => b.d - a.d); } while (n-- > 0 && nw) { let b = nw - 1; if (!cut && !all) for (let i = 0; i < nw; i++) if (want[i].d - want[i].open * 4 < want[b].d - want[b].open * 4) b = i; const s = want[b]; want[b] = want[--nw]; if (!this.load(s, cam)) break; } } }
  // furnishes every street of the city behind the loading bar. Afterwards each segment has a slot of its own and nothing is loaded in flight
  async loadAll(tick) { let t0 = performance.now(), i = 0; while (this.slots.length < this.list.length) { const q = new Slot(); this.slots.push(q); this.free.push(q); } const c = { x: 0, y: 0, z: 0 }; for (const s of this.list) { if (!s.slot) this.load(s, c); i++; if (tick && performance.now() - t0 > 40) { await tick(i / this.list.length); t0 = performance.now(); } } for (const q of this.slots) for (const l of q.L) if (l && l.A.length > l.n * REC) l.A = l.A.slice(0, Math.max(1, l.n) * REC); this.all = true; }
  load(s, cam) { let slot = this.free.pop(); if (!slot) { let w = null, wd = -1; for (const q of this.slots) { const d = this.dist(q.seg, cam); if (d > wd) { wd = d; w = q; } } if (wd <= s.d + 20) return false; w.seg.slot = null; slot = w; } slot.clear(); slot.seg = s; s.slot = slot; const R = rng(s.seed); for (const g of this.gen) g(slot, s, R); return true; }
  // write the furniture of every visible segment into the pools
  draw() { const k = Math.sqrt(eye.k2); for (let i = 0; i < this.nv; i++) { const s = this.vis[i], q = s.slot; if (!q) continue; const d = s.d * k; for (let e = 0; e < q.L.length; e++) { const l = q.L[e]; if (!l || !l.n || d > l.kind.far) continue; const K = l.kind, A = l.A; if (K.many) { K.many(l); continue; } for (let o = 0, m = l.n * REC; o < m; o += REC) K.put(A, o); } } }
}
