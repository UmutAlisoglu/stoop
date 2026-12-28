import { BLOCK, COL, WALK, HALF, halfOf, walkOf } from './street-grid.js';
import { REC } from './street-kit.js';

// Room to walk: what stands on the pavement of each piece of street, so that people go around it.
// Found once when a segment is furnished. A segment keeps the boxes that reach into its walking lanes:
// place along the street, distance from its middle (signed), half length and half width with half a person added.
const NAMES = new Set(['lamp', 'mast', 'post', 'hydrant', 'bin', 'news', 'bollard', 'bike', 'cart', 'bags', 'board', 'planter', 'meter', 'sign', 'rail', 'mailbox', 'crate', 'tree0', 'tree1', 'tree2']);
const BODY = .24, foot = new Map(), none = new Float32Array(0);
// what of a thing is between knee and head height: middle and half size on the ground
const footprint = (K) => { if (foot.has(K)) return foot.get(K); let f = null; if (NAMES.has(K.name) && K.geo) { const p = K.geo.attributes.position; let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < .28 || y > 1.7) continue; const x = p.getX(i), z = p.getZ(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } if (x1 >= x0) f = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2]; } foot.set(K, f); return f; };

export class Room {
  // fixed: what the shot placed by hand along the main street, as swarms of kinds and as boxes [x, z, half x, half z]
  constructor(streets, stand, swarms, boxes) { this.streets = streets; this.stand = stand; this.fixed = new Map(); this.B = [];
    const own = (b) => { const j = Math.floor((14 - b[1]) / BLOCK), s = streets.at('z', 0, j); if (s) (this.fixed.get(s) || this.fixed.set(s, []).get(s)).push(b); };
    for (const w of swarms) { const f = footprint(w.kind); if (f) for (const q of w.items) own(this.box(f, q.x, q.z, q.c, q.n, q.sx, q.sz)); } boxes.forEach(own); }
  box(f, x, z, c, n, sx, sz) { const lx = f[0] * sx, lz = f[1] * sz, hx = f[2] * Math.abs(sx), hz = f[3] * Math.abs(sz), C = Math.abs(c), N = Math.abs(n); return [x + lx * c + lz * n, z - lx * n + lz * c, C * hx + N * hz, N * hx + C * hz]; }
  // after everything else of a segment is in its slot: people who stand in the way of a thing step aside, then the lanes are listed
  settle(slot, s) { const B = this.B, lng = s.ax === 'z', W = lng ? walkOf(s.k) : WALK, H = lng ? halfOf(s.k) : HALF, mid = lng ? s.k * COL : -s.j * BLOCK; B.length = 0; const st = slot.L[this.stand.id];
    for (const l of slot.L) { if (!l || !l.n || l === st) continue; const f = footprint(l.kind); if (f) for (let i = 0, A = l.A; i < l.n; i++) { const o = i * REC; if (A[o + 1] < .5) B.push(this.box(f, A[o], A[o + 2], A[o + 3], A[o + 4], A[o + 5], A[o + 7])); } }
    const fx = this.fixed.get(s); if (fx) for (const b of fx) B.push(b);
    if (st) { const A = st.A, clear = (x, z, me) => { for (let i = 0; i < B.length; i++) { const b = B[i]; const dx = Math.abs(x - b[0]), dz = Math.abs(z - b[1]), al = lng ? dz - b[3] : dx - b[2], la = lng ? dx - b[2] : dz - b[3]; if (al < .24 && la < .24 || al < .7 && la < 1.15 && la > -.1) return false; } /* a metre must stay free to walk through */ for (let i = 0; i < st.n; i++) { if (i === me) continue; const dx = A[i * REC] - x, dz = A[i * REC + 2] - z; if (dx * dx + dz * dz < .3) return false; } return true; };
      for (let i = 0; i < st.n; i++) { const o = i * REC, x = A[o], z = A[o + 2]; if (clear(x, z, i)) continue; let ok = false; for (let q = 1; q < 13 && !ok; q++) { const d = (q + 1 >> 1) * .45 * (q & 1 ? 1 : -1), u = lng ? x : x + d, v = lng ? z + d : z; if (clear(u, v, i)) { A[o] = u; A[o + 2] = v; ok = true; } } if (!ok) { st.n--; A.copyWithin(o, st.n * REC, (st.n + 1) * REC); i--; } }
      for (let i = 0; i < st.n; i++) B.push([A[i * REC], A[i * REC + 2], .17, .17]); }
    const L = [], lo = W + .45, hi = H - .6; for (const b of B) { const v = (lng ? b[0] : b[1]) - mid, a = lng ? b[1] : b[0], rv = (lng ? b[2] : b[3]) + BODY, ra = (lng ? b[3] : b[2]) + BODY, w = Math.abs(v); if (w + rv > lo && w - rv < hi) L.push(a, v, ra, rv); } s.room = L.length ? new Float32Array(L) : none; s.lim = [W + .34, H - .34]; }
}
// where somebody walks who keeps to the line f of segment s: v is the distance from its middle, a the place along it
// Everybody within reach of a thing moves over, those next to it most, so nobody changes places and nobody lands on the same line
const SIDE = .35;
export function around(s, a, v, f) { const L = s.room; if (!L) return v; const lo = s.lim[0], hi = s.lim[1]; for (let i = 0; i < L.length; i += 4) { const ra = L[i + 2], d = Math.abs(a - L[i]); if (d > ra + 1.5) continue; const c = L[i + 1], r = L[i + 3], R = r + SIDE, e = v - c; if (e >= R || e <= -R) continue; const side = f >= c ? 1 : -1, z = Math.max(0, e * side) / R; let to = c + side * (r + SIDE * z); const w = Math.abs(c + side * r); if (w < lo || w > hi) { if (z * R > r) continue; const q = Math.abs(c - side * r); if (q >= lo && q <= hi) to = c - side * (r + SIDE * .7 * (1 - z)); } const m = Math.abs(to); if (m > hi) to *= hi / m; else if (m < lo) to *= lo / m; const u = d <= ra ? 1 : 1 - (d - ra) / 1.5; v += (to - v) * u * u * (3 - 2 * u); }
  // in a narrow place the things themselves have the last word
  for (let i = 0; i < L.length; i += 4) { const ra = L[i + 2], d = Math.abs(a - L[i]); if (d > ra + .5) continue; const c = L[i + 1], r = L[i + 3], e = v - c; if (e >= r || e <= -r) continue; let to = c + (f >= c ? r : -r); const w = Math.abs(to); if (w < lo || w > hi) to = 2 * c - to; v += (to - v) * (d <= ra ? 1 : 1 - (d - ra) * 2); } return v; }
