// What you can hit. Built from city.solids (axis-aligned boxes, one per building tier) with a coarse grid on top.
import * as THREE from 'three';
const CELL = 32;
export class World {
  // props: roof furniture. The list grows while blocks are dressed near the player, sync() takes in what is new
  constructor(solids, props) { this.set(solids); this.props = props; this.taken = 0; this.sync(); }
  sync() { const P = this.props; if (!P || this.taken === P.length) return; for (; this.taken < P.length; this.taken++) this.enter(P[this.taken], this.b.push(P[this.taken]) - 1); if (this.b.length > this.stamp.length) { const s = new Uint32Array(this.b.length + 20000); s.set(this.stamp); this.stamp = s; } }
  enter(b, i) { for (let x = Math.floor(b.min[0] / CELL); x <= Math.floor(b.max[0] / CELL); x++) for (let z = Math.floor(b.min[2] / CELL); z <= Math.floor(b.max[2] / CELL); z++) { const k = x * 4096 + z; let a = this.g.get(k); if (!a) this.g.set(k, a = []); a.push(i); } }
  // a tier with b.rim has a parapet of that height around its roof: four thin walls you can hit, and sit on
  set(list) { const solids = list.slice(), w = .38; for (const b of list) if (b.rim > 0) { const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max, y = y1 + b.rim, add = (a, c, d, e) => solids.push({ min: [a, y1, c], max: [d, y, e], style: b.style, seed: b.seed, thin: true }); add(x0, z0, x1, z0 + w); add(x0, z1 - w, x1, z1); add(x0, z0 + w, x0 + w, z1 - w); add(x1 - w, z0 + w, x1, z1 - w); } this.b = solids; this.g = new Map(); solids.forEach((b, i) => this.enter(b, i)); this.stamp = new Uint32Array(solids.length); this.tick = 0; }
  // every solid whose footprint comes within r of (x, z)
  near(x, z, r, out = []) { out.length = 0; const s = ++this.tick; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let k = Math.floor((z - r) / CELL); k <= Math.floor((z + r) / CELL); k++) { const a = this.g.get(i * 4096 + k); if (a) for (const q of a) if (this.stamp[q] !== s) { this.stamp[q] = s; out.push(this.b[q]); } } return out; }
  // distance from p to the nearest wall, roof or the ground, capped at r. n receives the direction away from it. Negative inside.
  dist(p, r = 30, n) { let best = Math.min(r, p.y); if (n) n.set(0, 1, 0); for (const b of this.near(p.x, p.z, r, tmp)) {
    const dx = Math.max(b.min[0] - p.x, p.x - b.max[0]), dy = Math.max(b.min[1] - p.y, p.y - b.max[1]), dz = Math.max(b.min[2] - p.z, p.z - b.max[2]);
    const ax = Math.max(dx, 0), ay = Math.max(dy, 0), az = Math.max(dz, 0), o = Math.hypot(ax, ay, az), d = o > 0 ? o : Math.max(dx, dy, dz); if (d < best) { best = d; if (n) { const sx = p.x < b.min[0] + (b.max[0] - b.min[0]) / 2 ? -1 : 1, sy = p.y < (b.min[1] + b.max[1]) / 2 ? -1 : 1, sz = p.z < (b.min[2] + b.max[2]) / 2 ? -1 : 1; if (o > 0) n.set(sx * ax, sy * ay, sz * az).divideScalar(o); else if (dx >= dy && dx >= dz) n.set(sx, 0, 0); else if (dy >= dz) n.set(0, sy, 0); else n.set(0, 0, sz); } } } return best; }
  // first hit along a ray: distance or Infinity; n receives the face normal
  ray(o, d, max = 400, n) { let best = max, hit = false; if (d.y < -1e-6) { const t = -o.y / d.y; if (t >= 0 && t < best) { best = t; hit = true; if (n) n.set(0, 1, 0); } } const s = ++this.tick, ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9);
    let cx = Math.floor(o.x / CELL), cz = Math.floor(o.z / CELL); const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1; let tx = ((cx + (sx > 0 ? 1 : 0)) * CELL - o.x) * ix, tz = ((cz + (sz > 0 ? 1 : 0)) * CELL - o.z) * iz; const ddx = CELL * Math.abs(ix), ddz = CELL * Math.abs(iz);
    for (let t = 0; t < best;) { const a = this.g.get(cx * 4096 + cz); if (a) for (const q of a) if (this.stamp[q] !== s) { this.stamp[q] = s; const b = this.b[q]; const x0 = (b.min[0] - o.x) * ix, x1 = (b.max[0] - o.x) * ix, y0 = (b.min[1] - o.y) * iy, y1 = (b.max[1] - o.y) * iy, z0 = (b.min[2] - o.z) * iz, z1 = (b.max[2] - o.z) * iz; const ex = Math.min(x0, x1), ey = Math.min(y0, y1), ez = Math.min(z0, z1), e = Math.max(ex, ey, ez), f = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (e < f && f > 0 && e < best && e > -.5) { best = Math.max(e, 0); hit = true; if (n) { if (e === ex) n.set(-sx, 0, 0); else if (e === ey) n.set(0, d.y > 0 ? -1 : 1, 0); else n.set(0, 0, -sz); } } } if (tx < tz) { t = tx; tx += ddx; cx += sx; } else { t = tz; tz += ddz; cz += sz; } } return hit ? best : Infinity; }
  // highest solid under (x, z) that is below y (the street is 0)
  floor(x, z, y = 1e9) { let h = 0; for (const b of this.near(x, z, 0, tmp)) if (x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2] && b.max[1] <= y + .01 && b.max[1] > h) h = b.max[1]; return h; }
}
const tmp = [];
