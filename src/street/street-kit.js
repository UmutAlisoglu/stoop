import * as THREE from 'three';
import { U } from '../engine/core.js';
import { GB } from '../city/geo.js';

export const SUNSOFT = ''; // sunSoft(p), sun visibility for thin things, is part of the light library now (engine/shadow.js)
// The lattice of vn2() in core.js as a 1024 x 1024 texture: same pattern, one fetch instead of four hashes. Noise was the largest
// part of the compile time of every street shader (about 1 s each for road and cars on D3D11). noisy() rewires a shader to it.
const lattice = () => { const N = 1024, D = new Uint8Array(N * N), F = Math.fround, X = new Float32Array(N), fr = (v) => v - Math.floor(v); for (let i = 0; i < N; i++) X[i] = fr(F((i < N / 2 ? i : i - N) * F(.1031)));
  for (let j = 0, k = 0; j < N; j++) { const y = X[j]; for (let i = 0; i < N; i++, k++) { const x = X[i], d = F(x * F(y + 33.33) + y * F(x + 33.33) + x * F(x + 33.33)), v = F(F(x + y + 2 * d) * F(x + d)); D[k] = Math.round((v - Math.floor(v)) * 255); } }
  const t = new THREE.DataTexture(D, N, N, THREE.RedFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export const uNz = { value: lattice() };
const NOISE = /* glsl */`uniform sampler2D uNz;
float nz(vec2 p){vec2 i=floor(p),f=p-i;return textureLod(uNz,(i+f*f*(3.-2.*f)+.5)/1024.,0.).r;}
float fz(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*nz(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
`;
export const noisy = (s) => NOISE + s.replace(/\bvn2\(/g, 'nz(').replace(/\bfbm2\(/g, 'fz(');
// shadeSolid() without the window-shaped light patches: those start 6 m up, so for anything on the street they are dead code
export const low = (shade) => shade.replace('glassCaustics(p,n)', 'vec3(0)');
// Reflections on the street: what is mirrored in a mirrored building is followed only on surfaces smooth enough to show it (puddles, glass, chrome).
// On damp asphalt and drops it was a fifth of the whole road
export const calm = (m) => { const f = m.fragmentShader, s = f.replace('if(st<.5&&uBounces>1)', 'if(st<.5&&uBounces>1&&rough<.10)'); if (s === f) console.warn('street: traceRefl has changed, calm() does nothing'); m.fragmentShader = s; return m; };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;

// smooth monotone curve through control points, tabulated for speed
export function curve(P) {
  const K = P.slice().sort((a, b) => a[0] - b[0]), n = K.length, N = 900, T = new Float32Array(N + 1); const x0 = K[0][0], x1 = K[n - 1][0];
  const m = K.map((_, j) => { if (j === 0 || j === n - 1) { const a = K[Math.max(0, j - 1)], b = K[Math.min(n - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); } const d0 = (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]), d1 = (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); });
  let i = 0; for (let k = 0; k <= N; k++) { const x = x0 + (x1 - x0) * k / N; while (i < n - 2 && x > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = (x - K[i][0]) / h, u2 = u * u, u3 = u2 * u; T[k] = (2 * u3 - 3 * u2 + 1) * K[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * K[i + 1][1] + (u3 - u2) * h * m[i + 1]; }
  return (x) => { const u = clamp((x - x0) / (x1 - x0)) * N, k = Math.min(N - 1, u | 0); return T[k] + (T[k + 1] - T[k]) * (u - k); };
}

// box with softly rounded edges, appended to a GB with the current material
export function rbox(g, x0, y0, z0, x1, y1, z1, r = .02, faces = 'xXyYzZ', seg = 1) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], q = Math.min(r, (x1 - x0) * .49, (y1 - y0) * .49, (z1 - z0) * .49);
  const C = [0, 1, 2].map((a) => { const o = []; for (let i = 0; i <= seg; i++) o.push(lo[a] + q * i / seg); for (let i = seg; i >= 0; i--) o.push(hi[a] - q * i / seg); return o; });
  const face = (a, s) => { const u = (a + 1) % 3, v = (a + 2) % 3, A = C[u], B = C[v], base = g.count, w = A.length;
    for (const b of B) for (const c of A) { const p = [0, 0, 0]; p[a] = s > 0 ? hi[a] : lo[a]; p[u] = c; p[v] = b; const e = p.map((x, k) => clamp(x, lo[k] + q, hi[k] - q)), n = p.map((x, k) => x - e[k]), l = Math.hypot(...n) || 1, nn = n.map((x) => x / l); g.v(e.map((x, k) => x + nn[k] * q), nn, a === 0 ? [p[2], p[1]] : a === 1 ? [p[0], p[2]] : [p[0], p[1]]); }
    for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < w - 1; i++) { const k = base + j * w + i; s > 0 ? g.i.push(k, k + 1, k + w + 1, k, k + w + 1, k + w) : g.i.push(k, k + w + 1, k + 1, k, k + w, k + w + 1); } };
  const F = { x: [0, -1], X: [0, 1], y: [1, -1], Y: [1, 1], z: [2, -1], Z: [2, 1] }; for (const f of faces) face(...F[f]); return g;
}

// ------------------------------------------------------------------ instanced objects, re-culled and re-levelled every rendered sample
// One Pool is one draw call: a geometry with a material and a list of instances that is rewritten for every sample.
// A Kind is a thing in several levels of detail, each in its own pool. Whoever has something to show (streamed street
// furniture, the traffic simulation, the actors of the shot) writes it into the same kinds, so nothing is drawn twice.
// record: x y z cos sin sx sy sz | aI | aT        aT starts with the world velocity (vx, vz)
export const REC = 16;
const P6 = new Float32Array(24), E = { x: 0, y: 0, z: 0, k2: 1 }, mf = new THREE.Frustum(), pools = [];
const ONE = [1, 1, 1];
export const eye = E;
export function sphereIn(x, y, z, r) { for (let i = 0; i < 24; i += 4) if (P6[i] * x + P6[i + 1] * y + P6[i + 2] * z + P6[i + 3] < -r) return false; return true; }
// axis-aligned box against the frustum, y from 0 to h
export function boxIn(x0, z0, x1, z1, h) { for (let i = 0; i < 24; i += 4) { const a = P6[i], b = P6[i + 1], c = P6[i + 2]; if (a * (a > 0 ? x1 : x0) + (b > 0 ? b * h : 0) + c * (c > 0 ? z1 : z0) + P6[i + 3] < 0) return false; } return true; }
const keep = () => {};
export class Pool {
  constructor(group, geo, mat, cap, name, order = 0) { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); this.cap = cap; this.n = 0;
    this.I = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.T = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aI', this.I); g.setAttribute('aT', this.T);
    const m = this.m = new THREE.InstancedMesh(g, mat, cap); this.M = m.instanceMatrix; for (const a of [this.M, this.I, this.T]) { a.setUsage(THREE.DynamicDrawUsage); a.updateRanges = [{ start: 0, count: 0 }]; a.clearUpdateRanges = keep; } m.frustumCulled = false; m.userData.dynamic = true; m.name = name; m.renderOrder = order; m.count = 0; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); group.add(m); pools.push(this); }
  put(A, o, S) { const q = this.n++, M = this.M.array, c = A[o + 3], n = A[o + 4], sx = A[o + 5] * S[0], sz = A[o + 7] * S[2]; let k = q * 16; M[k] = c * sx; M[k + 1] = 0; M[k + 2] = -n * sx; M[k + 3] = 0; M[k + 4] = 0; M[k + 5] = A[o + 6] * S[1]; M[k + 6] = 0; M[k + 7] = 0; M[k + 8] = n * sz; M[k + 9] = 0; M[k + 10] = c * sz; M[k + 11] = 0; M[k + 12] = A[o]; M[k + 13] = A[o + 1]; M[k + 14] = A[o + 2]; M[k + 15] = 1;
    k = q * 4; const I = this.I.array, T = this.T.array; I[k] = A[o + 8]; I[k + 1] = A[o + 9]; I[k + 2] = A[o + 10]; I[k + 3] = A[o + 11]; T[k] = A[o + 12]; T[k + 1] = A[o + 13]; T[k + 2] = A[o + 14]; T[k + 3] = A[o + 15]; }
  // finished instances, made by the same put()
  bake(A, n) { const q = Object.create(Object.getPrototypeOf(this)); q.n = 0; q.M = { array: new Float32Array(n * 16) }; q.I = { array: new Float32Array(n * 4) }; q.T = { array: new Float32Array(n * 4) }; for (let i = 0; i < n; i++) q.put(A, i * REC, ONE); return q; }
  copy(c) { const n = this.n; this.M.array.set(c.M, n * 16); this.I.array.set(c.I, n * 4); this.T.array.set(c.T, n * 4); this.n = n + c.n; }
  end() { const n = this.n; this.m.count = n; if (!n) return; this.up(this.M, n * 16); this.up(this.I, n * 4); this.up(this.T, n * 4); }
  up(a, c) { const r = a.updateRanges[0]; r.start = 0; r.count = c; a.needsUpdate = true; } // one range for good: three would make a new list every frame
}
export class Kind {
  // levels: [{ geo, mat, to, cap } or { pool, to, scale }] nearest first, `to` = switch distance in metres at a 57 degree lens. r cull radius, h height of its centre
  constructor(group, name, levels, r = 3, h = 1, order = 0) { this.name = name; this.r = r; this.h = h; this.L = levels.map((l, i) => ({ p: l.pool || new Pool(group, l.geo, l.mat, l.cap || 256, name + i, order), t2: (l.to ?? 1e9) ** 2, s: l.scale || ONE })); this.far = levels[levels.length - 1].to ?? 1e9; }
  put(A, o) { const x = A[o], y = A[o + 1], z = A[o + 2], dx = x - E.x, dy = y - E.y, dz = z - E.z, d2 = (dx * dx + dy * dy + dz * dz) * E.k2, L = this.L, nl = L.length; let l = 0; while (l < nl && d2 > L[l].t2) l++; if (l === nl) return -1; if (!sphereIn(x, y + this.h, z, this.r + Math.sqrt(d2) * .01)) return -1; while (l < nl && L[l].p.n >= L[l].p.cap) l++; if (l === nl) return -1; L[l].p.put(A, o, L[l].s); return l; }
  // Things that never move are kept in groups of neighbours. A group that is wholly in the picture and wholly within one level of detail
  // is copied into the pool as it is, one that is out of sight is passed over. Only what lies on a border is looked at one by one
  many(l) { const C = l.C || group(l, this.L[0].p), k = Math.sqrt(E.k2), L = this.L, nl = L.length, r1 = this.r; for (let i = 0; i < C.length; i++) { const c = C[i], dx = c.x - E.x, dy = c.y - E.y, dz = c.z - E.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), a = (d - c.r) * k, b = (d + c.r) * k; let e = 0; if (a > 0) while (e < nl && a * a > L[e].t2) e++; if (e === nl) continue;
      const w = where(c.x, c.y + this.h, c.z, c.r + r1 + d * .01); if (w < 0) continue; const p = L[e].p; if (w > 0 && b * b <= L[e].t2 && p.n + c.n <= p.cap) { p.copy(c); continue; } for (let o = c.o, m = o + c.n * REC; o < m; o += REC) this.put(l.A, o); } }
}
// -1 a ball is outside the picture, 1 inside, 0 on its edge
const where = (x, y, z, r) => { let e = 1; for (let i = 0; i < 24; i += 4) { const d = P6[i] * x + P6[i + 1] * y + P6[i + 2] * z + P6[i + 3]; if (d < -r) return -1; if (d < r) e = 0; } return e; };
function group(l, pool) { const A = l.A, n = l.n, C = l.C = []; if (!n) return C; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const x = A[i * REC], z = A[i * REC + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const u = x1 - x0 > z1 - z0 ? 0 : 2, len = Math.max(x1 - x0, z1 - z0), m = n < 5 || len < 30 ? 1 : 4, lo = u ? z0 : x0, bin = (i) => Math.min(m - 1, Math.floor((A[i * REC + u] - lo) / (len + .01) * m)); if (m > 1) { const id = Array.from({ length: n }, (_, i) => i).sort((a, b) => bin(a) - bin(b) || a - b), B = A.slice(0, n * REC); id.forEach((q, i) => A.set(B.subarray(q * REC, q * REC + REC), i * REC)); }
  const F = pool.bake(A, n); for (let i = 0; i < n;) { let j = i; const b = bin(i); let ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9, az = 1e9, bz = -1e9; while (j < n && bin(j) === b) { const o = j * REC, x = A[o], y = A[o + 1], z = A[o + 2]; ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); az = Math.min(az, z); bz = Math.max(bz, z); j++; } C.push({ o: i * REC, n: j - i, x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, r: Math.hypot(bx - ax, by - ay, bz - az) / 2, M: F.M.array.subarray(i * 16, j * 16), I: F.I.array.subarray(i * 4, j * 4), T: F.T.array.subarray(i * 4, j * 4) }); i = j; } return C; }
export const record = (A, o, x, y, z, ry, I, T, sx = 1, sy = sx, sz = sx) => { A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = Math.cos(ry); A[o + 4] = Math.sin(ry); A[o + 5] = sx; A[o + 6] = sy; A[o + 7] = sz; A[o + 8] = I[0]; A[o + 9] = I[1]; A[o + 10] = I[2]; A[o + 11] = I[3]; A[o + 12] = T[0]; A[o + 13] = T[1]; A[o + 14] = T[2]; A[o + 15] = T[3]; };

// a fixed cast: everything the shot placed by hand along the main street
export class Swarm {
  constructor(kind, still = false, far = 1e9) { this.kind = kind; this.items = []; this.still = still; this.far2 = far * far; } // still: nothing here moves and aT is a tint
  add(x, y, z, ry, s, aI, aT, r = 3, wrap = 0) { const q = { x, y, z, c: Math.cos(ry), n: Math.sin(ry), sx: s, sy: s, sz: s, aI, aT, r, wrap }; this.items.push(q); return q; }
  // stationary members also throw long shadows into the static sun map
  casters(geo) { const I = this.items.filter((q) => (this.still || !q.aT[0] && !q.aT[1]) && !q.noShadow && !q.path); if (!I.length) return null; const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), I.length), A = m.instanceMatrix.array; I.forEach((q, i) => { A.set([q.c * q.sx, 0, -q.n * q.sx, 0, 0, q.sy, 0, 0, q.n * q.sz, 0, q.c * q.sz, 0, q.x, q.y, q.z, 1], i * 16); }); m.frustumCulled = false; return m; }
  tick(t) { const R = tmpR, K = this.kind, r0 = K.r, F2 = this.far2 / E.k2; for (let i = 0; i < this.items.length; i++) { const q = this.items[i]; if (q.hide) continue; let x = q.x, z = q.z; const I = q.aI, T = q.aT; if (!this.still && !q.path && (T[0] || T[1])) { x += T[0] * t; z += T[1] * t; if (q.wrap && T[0]) { const W = q.wrap; x = ((x + W) % (2 * W) + 2 * W) % (2 * W) - W; } if (q.lim && Math.abs(x) > q.lim) continue; }
    if ((x - E.x) * (x - E.x) + (z - E.z) * (z - E.z) > F2) continue; K.r = q.r; R[0] = x; R[1] = q.y; R[2] = z; R[3] = q.c; R[4] = q.n; R[5] = q.sx; R[6] = q.sy; R[7] = q.sz; R[8] = I[0]; R[9] = I[1]; R[10] = I[2]; R[11] = I[3]; R[12] = T[0]; R[13] = T[1]; R[14] = T[2]; R[15] = T[3]; K.put(R, 0); } K.r = r0; }
}
const tmpR = new Float32Array(REC);

// runs before every render of the scene that contains it (three walks updateMatrixWorld first)
export class Ticker extends THREE.Object3D {
  constructor(fn, before) { super(); this.fn = fn; this.before = before; }
  updateMatrixWorld(f) { super.updateMatrixWorld(f); const e = U.uVP.value.elements, c = U.uCam.value, k = 1.84 / Math.max(.2, Math.sqrt(e[1] * e[1] + e[5] * e[5] + e[9] * e[9])); mf.setFromProjectionMatrix(U.uVP.value); for (let i = 0; i < 6; i++) { const p = mf.planes[i], o = i * 4; P6[o] = p.normal.x; P6[o + 1] = p.normal.y; P6[o + 2] = p.normal.z; P6[o + 3] = p.constant; } E.x = c.x; E.y = c.y; E.z = c.z; E.k2 = k * k; // k: how much longer than the reference lens the current one is, so detail follows magnification
    this.before(); reachPieces(); for (let i = 0; i < pools.length; i++) pools[i].n = 0; if (U.uShadowMap.value) this.fn(U.uTime.value, c); for (let i = 0; i < pools.length; i++) pools[i].end(); }
}

// a long static mesh in pieces along z, so that what lies behind the camera or out of reach costs nothing. Attributes stay shared
const pieces = [];
export function chunks(group, mesh, size, reach) { const g = mesh.geometry, ix = g.index.array, P = g.attributes.position.array, B = new Map(); for (let i = 0; i < ix.length; i += 3) { const k = Math.floor((P[ix[i] * 3 + 2] + P[ix[i + 1] * 3 + 2] + P[ix[i + 2] * 3 + 2]) / 3 / size); (B.get(k) || B.set(k, []).get(k)).push(ix[i], ix[i + 1], ix[i + 2]); }
  for (const [k, I] of B) { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(I); let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const i of I) { x0 = Math.min(x0, P[i * 3]); x1 = Math.max(x1, P[i * 3]); y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); } q.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); q.boundingSphere = q.boundingBox.getBoundingSphere(new THREE.Sphere());
    let m; if (mesh.isInstancedMesh) { m = new THREE.InstancedMesh(q, mesh.material, 1); m.instanceMatrix = mesh.instanceMatrix; m.boundingSphere = q.boundingSphere; } else m = new THREE.Mesh(q, mesh.material); m.name = mesh.name; m.renderOrder = mesh.renderOrder; m.castShadow = mesh.castShadow; group.add(m); pieces.push({ m, x0, x1, y1, z0, z1, r2: reach * reach }); } }
const reachPieces = () => { const sun = !U.uShadowMap.value; /* all of them throw shadows into the sun map */ for (let i = 0; i < pieces.length; i++) { const p = pieces[i], dx = Math.max(p.x0 - E.x, E.x - p.x1, 0), dy = Math.max(E.y - p.y1, 0), dz = Math.max(p.z0 - E.z, E.z - p.z1, 0); p.m.visible = sun || (dx * dx + dy * dy + dz * dz) * E.k2 < p.r2; } };

// parts that carry a per-part "kind" merged into one geometry: aK = (kind, a, u, v)
export class Parts {
  constructor() { this.P = []; this.N = []; this.K = []; this.I = []; }
  raw(p, n, k) { this.P.push(...p); this.N.push(...n); this.K.push(...k); return this.P.length / 3 - 1; }
  gb(kind, fn, a = 0) { const g = new GB(); fn(g); const b = this.P.length / 3; for (let i = 0; i < g.count; i++) { this.P.push(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]); this.N.push(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]); this.K.push(kind, a, g.u[i * 2], g.u[i * 2 + 1]); } for (const i of g.i) this.I.push(b + i); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.K, 4)); g.setIndex(this.I); g.computeBoundingSphere(); return g; }
}

export const canvasTex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = false; Object.assign(t, o); return t; };
