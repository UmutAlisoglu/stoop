import * as THREE from 'three';
import { Inst } from './geo.js';
import { COL, BLOCK } from './layout.js';
import { U } from '../engine/core.js';
import { solidMat, glassMat } from './materials.js';
import { facadeMat, coreMat } from './facade.js';
import { KU } from './kitbake.js';
import { hidesBox } from '../engine/cull.js';
import { kitModules, BLANK, ID } from './kit.js';

// Draws the city around the camera. Everything is registered once as plain data:
//   tier(t)            one storey-stack of a building: { x0,x1,y0,y1,z0,z1, seed, layer, tint, glass, sides:[px,nx,pz,nz], base:[..], gh, roof, rear:[r,g,b,layer] }
//   block.put(kind,..) one piece of trim or roof furniture
// and then exists at up to three levels:
//   real bays     instanced from kit.js within about R metres, cut into chunks of 8 x 6 bays that are culled one by one
//   flat walls    facade.js, one draw per group of blocks, for everything else
//   trim, props   per block, each kind with its own range; some kinds have a lighter twin for further away
// Nothing pops: a flat wall gives way bay by bay at a jittered distance where both look the same, trim melts into the wall, twins swap below a pixel.
const CB = 8, CF = 6, CN = CB * CF, KEEP = 60, Q = { F: new Float32Array(20), cx: 0, cy: 0, cz: 0 };
const OFF = [0, 0, 40, 80]; // bay numbers start here on the +x, -x, +z, -z side
const AX = [[0, -1, 1, 0], [0, 1, -1, 0], [1, 0, 0, 1], [-1, 0, 0, -1]]; // along the wall (x, z), outwards (x, z)

class Pool { // one InstancedMesh (or a solid and a glass one that share their instances), refilled by copying
  constructor(name, geos, mats, cap = 256) { this.meshes = geos.map((g, i) => { const m = new THREE.InstancedMesh(g.clone(), mats[i], 1); m.name = name; m.frustumCulled = false; m.userData.dynamic = true; m.matrixAutoUpdate = false; m.count = 0; return m; }); this.tris = geos.reduce((a, g) => a + (g.index ? g.index.count : g.attributes.position.count) / 3, 0); this.n = 0; this.grow(cap); }
  grow(cap) { const o = this.m; this.cap = cap; const at = (k, old) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); a.setUsage(THREE.DynamicDrawUsage); if (old) a.array.set(old.array); return a; }; this.m = at(16, o); this.a = at(4, this.a); this.t = at(4, this.t); for (const q of this.meshes) { q.instanceMatrix = this.m; q.geometry.setAttribute('aI', this.a); q.geometry.setAttribute('aT', this.t); } }
  push(m, a, t, n) { if (this.n + n > this.cap) this.grow(Math.max(this.cap * 2, this.n + n)); this.m.array.set(m, this.n * 16); this.a.array.set(a, this.n * 4); this.t.array.set(t, this.n * 4); this.n += n; }
  end() { const n = this.n; for (const q of this.meshes) { q.count = n; q.visible = n > 0; } if (n) for (const [b, k] of [[this.m, 16], [this.a, 4], [this.t, 4]]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * k); b.needsUpdate = true; } return n * this.tris; }
}
const dBox = (b, x, y, z) => Math.hypot(Math.max(b.x0 - x, x - b.x1, 0), Math.max(b.y0 - y, y - b.y1, 0), Math.max(b.z0 - z, z - b.z1, 0));
// camera frustum against a box, widened by a few degrees because the result is used for some frames
function seen(b, d) { const F = Q.F, m = 2.5 + d * .07; for (let i = 0; i < 20; i += 4) if (F[i] * (F[i] > 0 ? b.x1 : b.x0) + F[i + 1] * (F[i + 1] > 0 ? b.y1 : b.y0) + F[i + 2] * (F[i + 2] > 0 ? b.z1 : b.z0) + F[i + 3] < -m) return false; return true; }

export class Block { constructor(i, j) { this.i = i; this.j = j; this.x0 = this.y0 = this.z0 = 1e9; this.x1 = this.y1 = this.z1 = -1e9; this.tiers = []; this.lists = new Map(); /* placed for good */ this.temp = null; /* being made by make() */ this.make = null; this.jobs = []; this.k = 0; this.ready = false; this.d = 1e9; }
  fit(b) { this.x0 = Math.min(this.x0, b.x0); this.x1 = Math.max(this.x1, b.x1); this.y0 = Math.min(this.y0, b.y0); this.y1 = Math.max(this.y1, b.y1); this.z0 = Math.min(this.z0, b.z0); this.z1 = Math.max(this.z1, b.z1); }
  put(kind, M, a, t) { const m = this.temp || this.lists; let l = m.get(kind); if (!l) m.set(kind, l = new Inst()); l.add(M, a, t); return this; } }

export class CityStream {
  constructor(group) {
    this.group = group; this.solid = solidMat(); this.glass = glassMat(); this.facade = facadeMat(); this.core = coreMat(); this.blocks = new Map(); this.kinds = new Map(); this.tops = new Map(); this.nReady = 0; this.tiers = []; this.max = 240; this.R = 240; this.RG = 390; this.force = -1; /* set by tests: fixed range */ this.budget = .64e6; this.stat = { bays: 0, near: 0, trim: 0, blocks: 0, ms: 0, max: 0 };
    this.kit = kitModules(); this.pools = this.kit.map((k) => { const p = new Pool('bay-' + k.name, k.pg ? [k.geo, k.pg] : [k.geo], [this.solid, this.glass], 512); p.meshes.forEach((m, i) => { m.renderOrder = i ? .5 : -1; group.add(m); }); return p; });
    this.free = []; this.near = []; this.nearN = 0; this.at = new THREE.Vector3(1e9, 0, 0); this.asked = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.far = new THREE.Vector3(1e9, 0, 0); this.fdir = new THREE.Vector3(); this.list = new THREE.Vector3(1e9, 0, 0); this.casters = []; this.vis = []; this.want = []; KU.uKit.value.set(0, 0, 1800, 0);
  }
  static key(x, z) { return (Math.floor(x / COL) + 64) * 256 + Math.floor(-z / BLOCK) + 64; }
  block(x, z) { const k = CityStream.key(x, z); let b = this.blocks.get(k); if (!b) this.blocks.set(k, b = new Block(Math.floor(x / COL), Math.floor(-z / BLOCK))); return b; }
  // a kind of trim or furniture. near: distance up to which geo is drawn; lite: its twin from there up to far
  kind(name, geo, { near = 400, lite = null, far = near, mat = this.solid, order = -1 } = {}) { const mk = (g, s) => { const p = new Pool(name + s, [g], [mat], 64); p.meshes[0].renderOrder = order; this.group.add(p.meshes[0]); return p; }; this.kinds.set(name, { name, a: mk(geo, ''), b: lite ? mk(lite, '-lite') : null, near, far: lite ? far : near }); }
  // tops that make the skyline: always there, one draw per kind
  sky(name, M, a, t) { let l = this.tops.get(name); if (!l) this.tops.set(name, l = new Inst()); l.add(M, a, t); }
  tier(t) { const b = this.block((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2); t.chunks = null; b.tiers.push(t); b.fit(t); this.tiers.push(t); return t; }

  // ---------------------------------------------------------------- flat walls: one box per tier, grouped 9 x 8 blocks
  build(shapes) {
    for (const [n, l] of this.tops) shapes[n].forEach((g, i) => { const m = l.mesh(g, i ? this.glass : this.solid, (i ? 'glass-' : '') + n); m.renderOrder = i ? .5 : -1; this.group.add(m); });
    const groups = new Map(); for (const t of this.tiers) { const k = Math.floor((t.x0 + t.x1) / 2 / (COL * 9)) * 1000 + Math.floor((t.z0 + t.z1) / 2 / (BLOCK * 8)); let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(t); }
    const cube = new THREE.BoxGeometry(1, 1, 1); cube.setIndex([...cube.index.array].filter((_, i) => i < 18 || i > 23)); /* nobody sees the underside */ this.walls = []; const m4 = new THREE.Matrix4();
    for (const G of groups.values()) { const n = G.length, geo = cube.clone(), at = (k) => new Float32Array(n * k), aI = at(4), aT = at(4), aS = at(4), aG = at(4), aR = at(4), box = { x0: 1e9, y0: 0, z0: 1e9, x1: -1e9, y1: 0, z1: -1e9 }, big = new THREE.InstancedMesh(geo, this.facade, n), solidN = G.filter((t) => t.y1 - t.y0 > 5.5).length, core = new THREE.InstancedMesh(cube, this.core, Math.max(solidN, 1)); let nc = 0;
      G.sort((a, b) => b.y1 - a.y1).forEach((t, i) => { const w = t.x1 - t.x0, h = t.y1 - t.y0, d = t.z1 - t.z0, x = (t.x0 + t.x1) / 2, y = (t.y0 + t.y1) / 2, z = (t.z0 + t.z1) / 2; big.setMatrixAt(i, m4.makeScale(w, h, d).setPosition(x, y, z)); if (h > 5.5) core.setMatrixAt(nc++, m4.makeScale(Math.max(w - 1.1, w * .3), Math.max(h - .6, h * .3), Math.max(d - 1.1, d * .3)).setPosition(x, y - Math.min(.3, h * .35), z));
        aI.set([t.seed, t.layer, t.roof, t.gh], i * 4); aT.set([...t.tint, t.glass], i * 4); aS.set(t.sides, i * 4); aG.set(t.base, i * 4); aR.set(t.rear, i * 4); box.x0 = Math.min(box.x0, t.x0); box.x1 = Math.max(box.x1, t.x1); box.z0 = Math.min(box.z0, t.z0); box.z1 = Math.max(box.z1, t.z1); box.y1 = Math.max(box.y1, t.y1); });
      for (const [k, v] of Object.entries({ aI, aT, aS, aG, aR })) geo.setAttribute(k, new THREE.InstancedBufferAttribute(v, 4));
      big.computeBoundingSphere(); core.computeBoundingSphere(); big.name = 'walls'; core.name = 'core'; big.userData.noShadow = true; core.renderOrder = -3; big.renderOrder = 1; this.group.add(core, big); this.walls.push({ big, core, box }); }
  }

  // ---------------------------------------------------------------- real bays
  chunksOf(t) { const out = []; for (let s = 0; s < 4; s++) { const w = s < 2 ? t.z1 - t.z0 : t.x1 - t.x0; const sect = (id, ya, yb) => { if (id < 0 || id >= BLANK) return; const k = this.kit[id], n = Math.max(1, Math.round(w / k.W)), sx = w / (n * k.W), nf = k.base ? 1 : Math.max(1, Math.round((yb - ya) / k.H)), sy = (yb - ya) / (nf * k.H), f0 = Math.round(ya / k.H), T = AX[s], ox = s === 0 || s === 3 ? t.x1 : t.x0, oz = s === 0 || s === 2 ? t.z1 : t.z0;
        for (let b = 0; b < n; b += CB) for (let f = 0; f < nf; f += CF) { const e = Math.min(n, b + CB), g = Math.min(nf, f + CF), xa = ox + T[0] * b * k.W * sx, xb = ox + T[0] * e * k.W * sx, za = oz + T[1] * b * k.W * sx, zb = oz + T[1] * e * k.W * sx; out.push({ t, s, id, b, e, f, g, n: (e - b) * (g - f), sx, sy, ya, f0, ox, oz, x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb), y0: ya + f * k.H * sy, y1: ya + g * k.H * sy, A: null }); } };
      if (t.gh > 0) sect(t.base[s], t.y0, t.y0 + t.gh); const id = t.sides[s]; if (id < 0 || id >= BLANK) continue; const step = this.kit[id].H * 24; let y = t.y0 + t.gh; while (y < t.y1 - .1) { const e = t.y1 - y < step * 1.4 ? t.y1 : y + step; sect(id, y, e); y = e; } } return out; }
  fill(c) { const A = c.A = this.free.pop() || new Float32Array(CN * 24), { t, s, sx, sy, ox, oz } = c, k = this.kit[c.id], T = AX[s], rear = c.id === ID.rear, tint = rear ? t.rear : t.tint, w = k.glass ? 1 : -(rear ? t.rear[3] : t.layer), W = t.hero ? k.W : -k.W; let i = 0;
    for (let f = c.f; f < c.g; f++) for (let b = c.b; b < c.e; b++, i++) { const o = i * 16, a = CN * 16 + i * 4, q = CN * 20 + i * 4, x = b * k.W * sx; A[o] = T[0] * sx; A[o + 1] = 0; A[o + 2] = T[1] * sx; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = sy; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = T[2]; A[o + 9] = 0; A[o + 10] = T[3]; A[o + 11] = 0; A[o + 12] = ox + T[0] * x; A[o + 13] = c.ya + f * k.H * sy; A[o + 14] = oz + T[1] * x; A[o + 15] = 1;
      A[a] = b + OFF[s]; A[a + 1] = f + c.f0; A[a + 2] = t.seed; A[a + 3] = W; A[q] = tint[0]; A[q + 1] = tint[1]; A[q + 2] = tint[2]; A[q + 3] = w; }
    c.m = A.subarray(0, c.n * 16); c.a = A.subarray(CN * 16, CN * 16 + c.n * 4); c.u = A.subarray(CN * 20, CN * 20 + c.n * 4); }
  // which chunks could be needed soon
  relist(p) { for (let i = 0; i < this.nearN; i++) this.near[i].on = false; let n = 0; const R = Math.max(this.R, this.RG) + 26; for (const b of this.blocks.values()) { if (dBox(b, p.x, p.y, p.z) > R) continue; for (const t of b.tiers) { if (dBox(t, p.x, p.y, p.z) > R) continue; for (const c of t.chunks || (t.chunks = this.chunksOf(t))) if (dBox(c, p.x, p.y, p.z) < (this.kit[c.id].base ? this.RG : this.R) + 26) { c.on = true; this.want[n++] = c; } } }
    for (let i = 0; i < this.nearN; i++) { const c = this.near[i]; if (!c.on && c.A) { this.free.push(c.A); c.A = c.m = c.a = c.u = null; } } const o = this.near; this.near = this.want; this.want = o; this.nearN = n; this.list.copy(p); }
  bays(p) { const { x, y, z } = p; this.asked.copy(p); for (const q of this.pools) q.n = 0; let bays = 0; for (let i = 0; i < this.nearN; i++) { const c = this.near[i], T = AX[c.s], out = (x - c.ox) * T[2] + (z - c.oz) * T[3]; if (out < -.6) continue; const d = dBox(c, x, y, z); if (d > (this.kit[c.id].base ? this.RG : this.R) + 1.6 || d * d * this.fine > out * this.kit[c.id].gap || !seen(c, d) || hidesBox(c.x0, c.y0, c.z0, c.x1, c.y1, c.z1)) continue; if (!c.A) this.fill(c); this.pools[c.id].push(c.m, c.a, c.u, c.n); bays += c.n; } let tris = 0; for (const q of this.pools) tris += q.end(); this.stat.bays = bays; this.stat.near = tris; return tris; }

  // ---------------------------------------------------------------- trim and roof furniture, block by block
  trim(p) { const { x, y, z } = p; for (const k of this.kinds.values()) { k.a.n = 0; if (k.b) k.b.n = 0; } let nb = 0; const V = this.vis; let n = 0; for (const b of this.blocks.values()) { b.d = dBox(b, x, y, z); if (b.d < this.reach && seen(b, b.d)) V[n++] = b; } 
    for (let i = 0; i < n; i++) { const b = V[i]; if (!b.ready) { if (b.d > 420 && !this.cut) continue; this.finish(b); } nb++; for (const [name, l] of b.packed) { const k = this.kinds.get(name); if (b.d < k.near) k.a.push(l.m, l.a, l.t, l.n); else if (k.b && b.d < k.far) k.b.push(l.m, l.a, l.t, l.n); } }
    let tris = 0; for (const k of this.kinds.values()) { tris += k.a.end(); if (k.b) tris += k.b.end(); } this.stat.trim = tris; this.stat.blocks = nb; }
  // dresses the houses of a block, one after the other until the time is up. True when the block is complete
  finish(b, ms = 1e9) { const t0 = performance.now(); if (!b.temp) { b.temp = new Map(); b.k = 0; } while (b.k < b.jobs.length) { b.make(b, b.jobs[b.k++]); if (performance.now() - t0 > ms) return false; } b.packed = []; for (const q of [b.lists, b.temp]) for (const [name, l] of q) b.packed.push([name, { m: new Float32Array(l.m), a: new Float32Array(l.a), t: new Float32Array(l.t), n: l.n }]); b.temp = null; b.ready = true; this.nReady++; return true; }
  // everything at once, behind the loading bar: dresses every block and cuts every wall into its chunks, so nothing is left to build in flight.
  // About a second and 340 MB. tick(share) may return a promise, it is asked every 40 ms so the bar can move
  async loadAll(tick) { const B = [...this.blocks.values()]; let t0 = performance.now(), i = 0; for (const b of B) { if (!b.ready) this.finish(b); for (const t of b.tiers) if (!t.chunks) t.chunks = this.chunksOf(t); b.lists.clear(); b.jobs = []; b.make = null; i++; if (tick && performance.now() - t0 > 40) { await tick(i / B.length); t0 = performance.now(); } } while (this.free.length < 6000) this.free.push(new Float32Array(CN * 24)); this.all = true; }
  drop(b) { b.packed = null; b.ready = false; this.nReady--; }

  // once per rendered sample. Walls sort themselves front to back; real bays and trim are refilled when the camera has moved or turned enough
  update(p, cam) {
    this.fine = (KU.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / U.uRes.value.y) * 3.4; /* see REAL in kitbake.js */
    const t0 = performance.now(), e = cam.matrixWorld.elements, dx = -e[8], dy = -e[9], dz = -e[10]; if (this.casters.length) { for (const m of this.casters) { m.visible = false; } this.casters.length = 0; }
    { const M = T4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; let o = 0; for (const [r, s] of PL) { let l = 0; for (let i = 0; i < 4; i++) { Q.F[o + i] = M[3 + i * 4] + s * M[r + i * 4]; if (i < 3) l += Q.F[o + i] ** 2; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) Q.F[o + i] *= l; o += 4; } }
    const cut = this.cut = this.at.distanceToSquared(p) > 2500; if (cut || this.list.distanceToSquared(p) > 300) this.relist(p);
    let busy = false; // one job per frame: refill the bays, or refill the trim, or prepare what comes next
    if (cut || this.at.distanceToSquared(p) > 1.4 || this.dir.x * dx + this.dir.y * dy + this.dir.z * dz < .9988) { busy = true; for (let k = 0; k < (cut ? 5 : 1); k++) { const tris = this.bays(p), f = Math.sqrt(this.budget / Math.max(tris, 1)), R = this.force >= 0 ? this.force : Math.min(this.max, Math.max(80, this.R * (f < 1 ? Math.max(f, cut ? .6 : .97) : Math.min(f, cut ? 1.3 : 1.01)))); const same = Math.abs(R - this.R) < .5; this.R = R; this.RG = this.force >= 0 ? R : R * 1.62; if (cut) this.relist(p); if (same) break; } if (cut) this.bays(p); this.at.copy(p); this.dir.set(dx, dy, dz); KU.uKit.value.x = this.R; KU.uKit.value.y = this.RG; }
    else if (this.asked.distanceToSquared(p) > .02) this.bays(p); // what buildings hide has to be asked again after 14 cm
    const tm = this.far.distanceToSquared(p), td = this.fdir.x * dx + this.fdir.y * dy + this.fdir.z * dz; if (cut || ((tm > 36 || td < .9988) && !busy) || tm > 80 || td < .9978) { busy = true; this.trim(p); this.far.copy(p); this.fdir.set(dx, dy, dz); for (const w of this.walls) w.d = dBox(w.box, p.x, p.y, p.z); this.walls.sort(byD); for (let i = 0; i < this.walls.length; i++) { const w = this.walls[i]; w.big.renderOrder = 1 + i * .01; w.core.renderOrder = -3 + i * .01; w.core.visible = w.d < 1200; } }
    if (!busy) { let n = 0; for (let i = 0; i < this.nearN && n < 24; i++) if (!this.near[i].A) { this.fill(this.near[i]); n++; }
      if (!this.all) { let best = null, bd = this.reach + 120, old = null, od = this.reach + 400; for (const b of this.blocks.values()) if (b.ready) { if (b.d > od) { od = b.d; old = b; } } else if (b.d < bd) { bd = b.d; best = b; } if (best) this.finish(best, .5); else if (old && this.nReady > 420) this.drop(old); } }
    const ms = performance.now() - t0; this.stat.ms = ms; if (!cut) this.stat.max = Math.max(this.stat.max * .995, ms);
  }
  get reach() { return 1000; }
}
const byD = (a, b) => a.d - b.d, T4 = new THREE.Matrix4(), PL = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]];
