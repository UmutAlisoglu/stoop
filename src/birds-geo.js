import * as THREE from 'three';

// Feral pigeon, metres, -Z forward, +Y up. Two poses share one topology: flight (position) and perched (aPp).
// Wing and tail feathers are not posed here: they carry their attachment on the wing skeleton and the vertex shader folds them.
//  aM : material, u, v, side      aW0: root span, root chord, spread angle open, spread angle folded      aW1: along, across, height, bone
export const M = { BODY: 0, HEAD: 1, EYE: 2, BILL: 3, LEG: 4, PRIM: 5, SEC: 6, COV: 7, TAIL: 8, FOLD: 9, GCOV: 10 };

class Mesh {
  constructor() { this.p = []; this.q = []; this.n = []; this.nq = []; this.m = []; this.w0 = []; this.w1 = []; this.i = []; }
  get c() { return this.p.length / 3; }
  // grid of (nu+1)x(nv+1) points. f(u,v) -> [flight xyz], g(u,v) -> [perched xyz]
  grid(nu, nv, f, g, meta, flip = false) {
    const b = this.c, W = nv + 1; const P = [], Q = []; for (let a = 0; a <= nu; a++) for (let c = 0; c <= nv; c++) { const u = a / nu, v = c / nv; P.push(new THREE.Vector3(...f(u, v))); Q.push(new THREE.Vector3(...(g || f)(u, v))); }
    const nrm = (A, a, c, wrap) => { const at = (x, y) => A[Math.min(nu, Math.max(0, x)) * W + (wrap ? (y + nv) % nv : Math.min(nv, Math.max(0, y)))]; const du = at(a + 1, c).clone().sub(at(a - 1, c)), dv = at(a, c + 1).clone().sub(at(a, c - 1)); const n = du.cross(dv); if (flip) n.negate(); return n.lengthSq() > 1e-20 ? n.normalize() : null; };
    const wrap = P[0].distanceTo(P[nv]) < 1e-6 && P[W * (nu >> 1)].distanceTo(P[W * (nu >> 1) + nv]) < 1e-6;
    for (let a = 0; a <= nu; a++) for (let c = 0; c <= nv; c++) { const k = a * W + c; const cx = wrap && c === nv ? 0 : c; const fb = (A) => { const m = new THREE.Vector3(); for (let j = 0; j < nv; j++) m.add(A[Math.min(nu - 1, Math.max(1, a)) * W + j]); m.multiplyScalar(1 / nv); return A[k].clone().sub(m).normalize(); };
      this.p.push(...P[k].toArray()); this.q.push(...Q[k].toArray()); this.n.push(...(nrm(P, a, cx, wrap) || fb(P)).toArray()); this.nq.push(...(nrm(Q, a, cx, wrap) || fb(Q)).toArray()); this.m.push(...meta(a / nu, c / nv)); this.w0.push(0, 0, 0, 0); this.w1.push(0, 0, 0, -1); }
    for (let a = 0; a < nu; a++) for (let c = 0; c < nv; c++) { const k = b + a * W + c; flip ? this.i.push(k, k + 1, k + W + 1, k, k + W + 1, k + W) : this.i.push(k, k + W + 1, k + 1, k, k + W, k + W + 1); } return this; }
  // feather blade. shape(u) = half width along the shaft
  feather(mat, side, root, ang, len, shape, bone, nu, id, h = 0) {
    const b = this.c; for (let a = 0; a <= nu; a++) for (let c = -1; c <= 1; c++) { const u = Math.pow(a / nu, .8); this.p.push(0, 0, 0); this.q.push(0, 0, 0); this.n.push(0, 1, 0); this.nq.push(0, 1, 0); this.m.push(mat + id * .01, u, c, side); this.w0.push(root[0], root[1], ang[0], ang[1]); this.w1.push(u * len, c * shape(u), h, bone); }
    for (let a = 0; a < nu; a++) for (let c = 0; c < 2; c++) { const k = b + a * 3 + c; this.i.push(k, k + 1, k + 4, k, k + 4, k + 3); } return this; }
  build() { const g = new THREE.InstancedBufferGeometry(); const s = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); s('position', this.p, 3); s('aPp', this.q, 3); s('normal', this.n, 3); s('aNp', this.nq, 3); s('aM', this.m, 4); s('aW0', this.w0, 4); s('aW1', this.w1, 4); g.setIndex(this.i); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; }
}

const TAU = Math.PI * 2, D = Math.PI / 180;
const catmull = (A, t) => { const n = A.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i; const p = (k) => A[Math.min(n, Math.max(0, k))]; return A[0].map((_, j) => { const a = p(i - 1)[j], b = p(i)[j], c = p(i + 1)[j], d = p(i + 2)[j]; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }); };

export function pigeonGeo(lod = 0) {
  const m = new Mesh(); const far = lod > 0;
  // ------------------------------------------------ body and neck: [z, y, half width, half height]
  const FL = [[-.112, .015, .0135, .0145], [-.100, .011, .0170, .0185], [-.084, .005, .0220, .0245], [-.066, -.002, .0320, .0330], [-.044, -.008, .0430, .0425], [-.016, -.011, .0500, .0480], [.014, -.009, .0490, .0450], [.044, -.004, .0420, .0370], [.072, .002, .0310, .0260], [.096, .006, .0210, .0155], [.116, .007, .0140, .0085], [.128, .007, .0080, .0045]];
  const PE = [[-.066, .118, .0135, .0145], [-.063, .105, .0175, .0185], [-.061, .088, .0225, .0240], [-.058, .067, .0320, .0330], [-.049, .042, .0430, .0435], [-.030, .018, .0500, .0500], [-.004, .000, .0490, .0470], [.026, -.014, .0420, .0380], [.055, -.025, .0310, .0265], [.080, -.034, .0210, .0155], [.100, -.041, .0140, .0085], [.112, -.045, .0080, .0045]];
  const loft = (A) => (u, v) => { const s = catmull(A, u), e = .004, a = catmull(A, Math.max(0, u - e)), b = catmull(A, Math.min(1, u + e)); let ty = b[1] - a[1], tz = b[0] - a[0]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; const th = v * TAU, x = Math.cos(th), y = Math.sin(th); const k = y < 0 ? 1.06 : .95; return [s[2] * x, s[1] + tz * s[3] * y * k, s[0] - ty * s[3] * y * k]; };
  m.grid(far ? 7 : 20, far ? 7 : 16, loft(FL), loft(PE), (u, v) => [M.BODY, u, Math.sin(v * TAU), 0], true);
  // ------------------------------------------------ head, eyes with a dark pupil, bill with the white cere, legs
  const Hf = [0, .0165, -.1225], Hp = [0, .1275, -.0765]; const place = (f) => [(u, v) => { const p = f(u, v); return [p[0], p[1] + Hf[1], p[2] + Hf[2]]; }, (u, v) => { const p = f(u, v); return [p[0], p[1] + Hp[1], p[2] + Hp[2]]; }];
  const ell = (c, r) => (u, v) => { const a = -Math.PI / 2 + Math.PI * u, b = v * TAU; return [c[0] + r[0] * Math.cos(a) * Math.cos(b), c[1] + r[1] * Math.sin(a), c[2] + r[2] * Math.cos(a) * Math.sin(b)]; };
  { const f0 = ell([0, 0, 0], [.0160, .0172, .0205]); const f = (u, v) => { const p = f0(u, v); const k = Math.max(0, -p[2] / .0205); p[1] -= k * k * .0022; p[0] *= 1 - .20 * k * k; return p; }; const [a, b] = place(f); m.grid(far ? 5 : 12, far ? 6 : 14, a, b, (u, v) => [M.HEAD, u, Math.sin(v * TAU), 0]); }
  if (!far) for (const s of [-1, 1]) { const [a, b] = place(ell([s * .0128, .0028, -.0075], [.0030, .0040, .0040])); m.grid(8, 10, a, b, (u, v) => { const y = -Math.cos(Math.PI * u), r = Math.sqrt(1 - y * y); return [M.EYE, y, r * Math.sin(v * TAU), s]; }); }
  { const f = (u, v) => { const w = .0044 * Math.pow(1 - u, .7) + .0004, h = .0040 * Math.pow(1 - u, .55) + .0003, th = v * TAU; return [Math.cos(th) * w, -.0035 - .0045 * u * u + Math.sin(th) * h, -.0165 - .0215 * u]; }; const [a, b] = place(f); m.grid(far ? 2 : 7, far ? 4 : 9, a, b, (u, v) => [M.BILL, u, Math.sin(v * TAU), 0], true); }
  if (!far) for (const s of [-1, 1]) { const seg = (A, B, r0, r1) => (u, v) => { const th = v * TAU; const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], r = r0 + (r1 - r0) * u; const up = Math.abs(d[1]) > Math.abs(d[2]) ? [Math.cos(th) * r, 0, Math.sin(th) * r] : [Math.cos(th) * r, Math.sin(th) * r, 0]; return [A[0] + d[0] * u + up[0], A[1] + d[1] * u + up[1], A[2] + d[2] * u + up[2]]; };
    const add = (A, B, r0, r1, F1, F2) => m.grid(1, 6, seg(F1, F2, r0, r1), seg(A, B, r0, r1), (u) => [M.LEG, u, 0, s], true); const x = s * .020; add([x, -.030, .006], [x * 1.1, -.062, -.006], .0055, .0026, [x, -.040, .040], [x, -.036, .058]); add([x * 1.1, -.062, -.006], [x * 1.1, -.092, -.004], .0026, .0022, [x, -.036, .058], [x, -.026, .086]);
    for (const [dx, dz] of [[-.010, -.026], [.001, -.031], [.012, -.025], [.001, .017]]) add([x * 1.1, -.092, -.004], [x * 1.1 + dx, -.0945, -.004 + dz], .0024, .0013, [x, -.026, .086], [x + dx * .2, -.024, .104]); }
  // ------------------------------------------------ folded wings of a standing bird (collapsed inside the body in flight)
  for (const s of [-1, 1]) { const f = (u, v) => { const L = .205, t = u; const z0 = -.050 + t * L * .93, y0 = .036 - t * L * .43; const hw = .034 * Math.pow(Math.sin(Math.PI * Math.min(1, .10 + t * .90)), .62) * (1 - .55 * t) + .002; const a = (v * 2 - 1); const b = catmull(PE, .30 + .66 * Math.min(1, t * .86)); const bulge = Math.sqrt(Math.max(0, 1 - a * a * .72)); const x = s * ((b[2] * .97 + .0045) * bulge * (1 - .15 * t) + .003 - (t > .8 ? (t - .8) * .055 : 0)); return [x, y0 + a * hw * .9, z0 + a * hw * .42]; };
    m.grid(far ? 4 : 14, far ? 2 : 6, (u, v) => { const p = f(u, v); return [p[0] * .1, 0, 0]; }, f, (u, v) => [M.FOLD, u, v, s], s < 0); }
  // ------------------------------------------------ wings
  for (const s of [-1, 1]) {
    const WR = [.122, .028], NP = far ? 5 : 10, NS = far ? 4 : 11;
    for (let i = 0; i < NP; i++) { const t = i / (NP - 1); const L = (.112 + .062 * Math.pow(t, .75) - .012 * Math.pow(Math.max(0, t - .8) / .2, 2)) * 1.02; const root = [WR[0] + .004 + .044 * t, WR[1] - .010 - .006 * t]; const a = [(70 - 64 * Math.pow(t, .82)) * D, (94 - 10 * t) * D]; const W = (.0118 - .0035 * t) * (far ? 2.1 : 1);
      m.feather(M.PRIM, s, root, a, L, (u) => W * Math.pow(Math.min(1, u * 5 + .25), .6) * (1 - .38 * t * Math.pow(Math.max(0, u - .35) / .65, .8)) * Math.sqrt(Math.max(.06, 1 - Math.pow(Math.max(0, u - .80) / .2, 2.3))), 1, far ? 2 : 7, i, -.0006 * i); }
    for (let i = 0; i < NS; i++) { const t = i / (NS - 1); const L = .092 + .008 * Math.sin(t * 3) - .006 * t; const root = [.122 * (1 - t) + .004, WR[1] * (1 - t) - .010]; const a = [(74 + 24 * t) * D, (92 + 10 * t) * D]; const W = .0100 * (far ? 2.5 : 1);
      m.feather(M.SEC, s, root, a, L, (u) => W * Math.pow(Math.min(1, u * 5 + .3), .5) * Math.sqrt(Math.max(.22, 1 - Math.pow(Math.max(0, u - .86) / .14, 2.6))), 0, far ? 1 : 5, i, .0006 * i); }
    if (!far) for (let i = 0; i < 18; i++) { const t = i / 17, hand = i < 7; const k = hand ? i / 6 : (i - 7) / 10; const root = hand ? [WR[0] + .040 * (1 - k), WR[1] - .006] : [.122 * (1 - k) + .003, WR[1] * (1 - k) - .006]; const a = hand ? [(22 + 46 * k) * D, 92 * D] : [(74 + 24 * k) * D, (92 + 10 * k) * D]; const L = hand ? .046 : .052; m.feather(M.GCOV, s, root, a, L, (u) => .0088 * Math.pow(Math.min(1, u * 4 + .4), .5) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, u - .7) / .3, 2.4))), hand ? 1 : 0, 3, i, .0030 + .0002 * i); }
    // covert shell: rounded leading edge, upper and lower skin
    const NU = far ? 3 : 12, NV = far ? 2 : 6; for (const top of [1, 0]) { const b = m.c; for (let a = 0; a <= NU; a++) for (let c = 0; c <= NV; c++) { const u = a / NU, v = c / NV; const sp = u * .170, hand = sp > .1221; const le = (sp < .122 ? WR[1] * Math.pow(sp / .122, .8) + .012 * Math.sin(Math.PI * Math.min(1, sp / .122)) * .6 : WR[1] - (sp - .122) * .26) + .010; const te = (hand ? WR[1] - .022 : WR[1] * (sp / .122) - .036) - .004; const ch = le + (te - le) * v; const th = (hand ? .0045 * (1 - (sp - .122) / .06) + .0012 : .0085 - .003 * u) * Math.pow(Math.sin(Math.PI * Math.min(1, .06 + v * .80)), .6);
        m.p.push(0, 0, 0); m.q.push(0, 0, 0); m.n.push(0, 1, 0); m.nq.push(0, 1, 0); m.m.push(M.COV + (top ? 0 : .5), u, v, s); m.w0.push(sp, ch, 90 * D, 90 * D); m.w1.push(0, 0, v === 0 ? .0005 : top ? th : -th * .35 - .001, hand ? 1 : 0); }
      for (let a = 0; a < NU; a++) for (let c = 0; c < NV; c++) { const k = b + a * (NV + 1) + c; m.i.push(k, k + 1, k + NV + 2, k, k + NV + 2, k + NV + 1); } }
  }
  // ------------------------------------------------ tail fan, bone 2
  const NT = far ? 4 : 12; for (let i = 0; i < NT; i++) { const t = i / (NT - 1) * 2 - 1; const W = .0125 * (far ? 2.3 : 1); m.feather(M.TAIL, 0, [t * .010, 0], [t, t], .118 - .008 * t * t, (u) => W * Math.pow(Math.min(1, u * 2 + .35), .7) * Math.sqrt(Math.max(.38, 1 - Math.pow(Math.max(0, u - .90) / .10, 3))), 2, far ? 2 : 6, i, .0012 * (1 - Math.abs(t)) * 6 * .5); }
  return m.build();
}

// small curled contour / down feather
export function downGeo() { const p = [], u = [], ix = []; const N = 7; for (let a = 0; a <= N; a++) for (let c = -2; c <= 2; c++) { const t = a / N, v = c / 2; const w = .30 * Math.sin(Math.PI * Math.min(1, .08 + t * .92)) ** .7; p.push(v * w, .30 * t * t - .22 * v * v * w * 2 + .04 * Math.sin(t * 5), t - .5); u.push(t, v); } for (let a = 0; a < N; a++) for (let c = 0; c < 4; c++) { const k = a * 5 + c; ix.push(k, k + 1, k + 6, k, k + 6, k + 5); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; }
