import * as THREE from 'three';
import { U } from '../engine/core.js';
import { GB } from '../city/geo.js';

// sun visibility for thin things: 16 texels of the static map, bilinearly weighted, so lit edges never break into texel-sized squares
export const SUNSOFT = /* glsl */`
float sunSoft(vec3 p){ vec3 s=(uShadowMat*vec4(p,1.)).xyz; if(any(lessThan(s,vec3(.002)))||any(greaterThan(s,vec3(.998))))return 1.; vec2 q=s.xy*vec2(textureSize(uShadowMap,0))-.5,f=fract(q); ivec2 b=ivec2(floor(q)); float z=s.z-uShadowInfo.z,v=0.; for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){ float w=(x==-1?1.-f.x:x==2?f.x:1.)*(y==-1?1.-f.y:y==2?f.y:1.); v+=w*step(z,texelFetch(uShadowMap,b+ivec2(x,y),0).r); } return v/9.; }
`;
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

// ------------------------------------------------------------------ instanced objects re-culled and re-levelled every rendered sample
const fr = new THREE.Frustum(), sp = new THREE.Sphere();
const put = (A, o, q, x, z) => { const s = q.s; A[o] = q.c * s; A[o + 1] = 0; A[o + 2] = -q.n * s; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = q.sy; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = q.n * s; A[o + 9] = 0; A[o + 10] = q.c * s; A[o + 11] = 0; A[o + 12] = x; A[o + 13] = q.y; A[o + 14] = z; A[o + 15] = 1; };
export class Swarm {
  // levels: [{ geo, mat, to }] nearest first, `to` = switch distance in metres at a 57 degree lens
  constructor(levels, o = {}) { this.levels = levels; this.items = []; this.o = o; }
  // aT = (vx, vz, ...) : world velocity is always the first pair
  add(x, y, z, ry, s, aI, aT, r = 3, wrap = 0) { const q = { x, y, z, c: Math.cos(ry), n: Math.sin(ry), s, sy: s, aI, aT, r, wrap }; this.items.push(q); return q; }
  build(group) {
    const N = Math.max(1, this.items.length);
    this.meshes = this.levels.map((L, i) => { const g = new THREE.BufferGeometry(); for (const k in L.geo.attributes) g.setAttribute(k, L.geo.attributes[k]); g.setIndex(L.geo.index); const cap = Math.min(N, L.cap || N);
      const aI = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), aT = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aI', aI); g.setAttribute('aT', aT);
      const m = new THREE.InstancedMesh(g, L.mat, cap); for (const a of [m.instanceMatrix, aI, aT]) a.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.userData.dynamic = true; m.name = (this.o.name || 'swarm') + i; if (this.o.order) m.renderOrder = this.o.order; m.count = 0; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); group.add(m); return { m, aI, aT, cap, to: L.to ?? 1e9 }; });
    return this;
  }
  // stationary members also throw long shadows into the static sun map
  casters(geo) { const I = this.items.filter((q) => !q.aT[0] && !q.aT[1] && !q.noShadow && !q.path); if (!I.length) return null; const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), I.length); I.forEach((q, i) => put(m.instanceMatrix.array, i * 16, q, q.x, q.z)); m.frustumCulled = false; return m; }
  tick(t, cam, k) {
    const L = this.meshes, nl = L.length; for (const M of L) M.n = 0;
    for (const q of this.items) { let x = q.x, z = q.z; if (!q.path && (q.aT[0] || q.aT[1])) { x += q.aT[0] * t; z += q.aT[1] * t; if (q.wrap) { const R = q.wrap; if (q.aT[0]) x = ((x + R) % (2 * R) + 2 * R) % (2 * R) - R; else { const a = q.z0, s = q.z1 - a; z = a + ((z - a) % s + s) % s; } } }
      const dx = x - cam.x, dy = q.y - cam.y, dz = z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * k; let l = 0; while (l < nl && d > L[l].to) l++; if (l >= nl) continue;
      sp.center.set(x, q.y + 1, z); sp.radius = q.r + 1 + d * .01; if (!fr.intersectsSphere(sp)) continue; while (l < nl && L[l].n >= L[l].cap) l++; if (l >= nl) continue;
      const M = L[l]; put(M.m.instanceMatrix.array, M.n * 16, q, x, z); M.aI.array.set(q.aI, M.n * 4); M.aT.array.set(q.aT, M.n * 4); M.n++; }
    for (const M of L) { M.m.count = M.n; if (M.n) for (const [a, s] of [[M.m.instanceMatrix, 16], [M.aI, 4], [M.aT, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, M.n * s); a.needsUpdate = true; } }
  }
}

// runs before every render of the scene that contains it (three walks updateMatrixWorld first)
export class Ticker extends THREE.Object3D {
  constructor(fn) { super(); this.fn = fn; }
  updateMatrixWorld(f) { super.updateMatrixWorld(f); fr.setFromProjectionMatrix(U.uVP.value); this.fn(); }
}

// parts that carry a per-part "kind" merged into one geometry: aK = (kind, a, u, v)
export class Parts {
  constructor() { this.P = []; this.N = []; this.K = []; this.I = []; }
  raw(p, n, k) { this.P.push(...p); this.N.push(...n); this.K.push(...k); return this.P.length / 3 - 1; }
  gb(kind, fn, a = 0) { const g = new GB(); fn(g); const b = this.P.length / 3; for (let i = 0; i < g.count; i++) { this.P.push(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]); this.N.push(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]); this.K.push(kind, a, g.u[i * 2], g.u[i * 2 + 1]); } for (const i of g.i) this.I.push(b + i); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.K, 4)); g.setIndex(this.I); g.computeBoundingSphere(); return g; }
}

export const canvasTex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = false; Object.assign(t, o); return t; };
