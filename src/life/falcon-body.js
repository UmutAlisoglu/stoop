import { rng, clamp, smooth, lerp } from '../engine/core.js';
// All lengths here are centimetres in the bird's own frame: -Z bill, +Y back, +X right wing.
export const D2R = Math.PI / 180;

// ------------------------------------------------ small vector kit (plain arrays, build time only)
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// smooth interpolation down a table of stations (monotone cubic per column)
export function table(K) {
  const n = K.length, C = K[0].length, M = [];
  for (let c = 1; c < C; c++) { const d = []; for (let i = 0; i < n - 1; i++) d.push((K[i + 1][c] - K[i][c]) / (K[i + 1][0] - K[i][0])); const m = []; for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); M[c] = m; }
  return (z, o = []) => { z = clamp(z, K[0][0], K[n - 1][0]); let i = 0; while (i < n - 2 && z > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = (z - K[i][0]) / h, u2 = u * u, u3 = u2 * u; for (let c = 1; c < C; c++) o[c - 1] = (2 * u3 - 3 * u2 + 1) * K[i][c] + (u3 - 2 * u2 + u) * h * M[c][i] + (-2 * u3 + 3 * u2) * K[i + 1][c] + (u3 - u2) * h * M[c][i + 1]; return o; };
}
//                    z,     half width, top, bottom, axis height
export const body = table([[-16.7, .55, .55, .50, .92], [-16.3, .98, .92, .80, .92], [-15.7, 1.38, 1.36, 1.12, .96], [-14.9, 1.78, 1.80, 1.50, 1.02], [-14.0, 2.10, 2.10, 1.86, 1.06], [-12.8, 2.36, 2.26, 2.20, 1.04], [-11.5, 2.58, 2.30, 2.75, .92], [-10.2, 3.10, 2.52, 3.40, .66], [-8.6, 4.00, 2.95, 4.10, .34], [-6.6, 4.95, 3.40, 4.80, .1], [-4.2, 5.60, 3.66, 5.20, 0], [-1.2, 5.75, 3.72, 5.20, 0], [2, 5.35, 3.52, 4.70, 0], [5, 4.5, 3.08, 3.80, .1], [8, 3.5, 2.55, 2.85, .2], [10.5, 2.7, 1.9, 2.05, .3], [13, 2.0, 1.25, 1.35, .35], [15, 1.2, .7, .8, .35]]);
// envelope the folded wings lie on: a teardrop from the wrists back to the wing tips
export const envT = table([[-10, 3.5, 2.6, 3.7, .6], [-8.6, 4.35, 3.05, 4.3, .3], [-7.2, 5.45, 3.5, 4.9, .12], [-5.4, 6.45, 3.88, 5.3, .02], [-3, 6.75, 4.10, 5.5, 0], [0, 6.4, 4.08, 5.5, 0], [4, 5.55, 3.55, 4.8, 0], [8, 4.35, 2.70, 3.8, .10], [12, 3.30, 1.75, 2.7, .26], [16, 2.60, 1.10, 2.0, .42], [20, 2.10, .78, 1.6, .48], [24, 1.75, .60, 1.3, .50], [30, 1.5, .45, 1.0, .50]]);

export const EYE = { p: [1.50, 1.48, -14.40], r: .60 };
const g2 = (a, b, s) => Math.exp(-(a * a + b * b) / (s * s));
const T5 = [];
// sculpted head: brow ridge over the eye, socket, full cheeks, flat crown
function sculpt(p) { if (p[2] > -10) return 0; const z = p[2], y = p[1], ax = Math.abs(p[0]); let d = 0; const ex = z - EYE.p[2], ey = y - EYE.p[1]; const side = smooth(.6, 1.3, ax);
  d -= .16 * g2(ex, ey, .62) * side; const by = 2.06 - .10 * (ex + .2); d += .17 * Math.exp(-(((y - by) / .27) ** 2)) * smooth(-1.25, -.5, ex) * (1 - smooth(.5, 1.5, ex)) * side;
  d -= .10 * g2(ex + 1.15, y - 1.25, .5) * side; d += .10 * g2(ex - 1.3, y + .05, 1.0) * side; d -= .10 * smooth(.9, .3, ax) * smooth(1.5, 2.3, y) * smooth(-10.5, -12.5, z); return d; }
export function surfRaw(tab, z, phi) { const b = tab(z, T5); const s = Math.sin(phi), c = Math.cos(phi); return [b[0] * s, b[3] + (c > 0 ? b[1] : b[2]) * c, z]; }
export function surf(z, phi) { const p = surfRaw(body, z, phi); if (z > -10) return p; const d = sculpt(p); if (Math.abs(d) < 1e-4) return p; const n = nrmOf(body, z, phi); return add(p, n, d); }
function nrmOf(tab, z, phi) { const e = .05, a = surfRaw(tab, z - e, phi), b = surfRaw(tab, z + e, phi), c = surfRaw(tab, z, phi - .02), d = surfRaw(tab, z, phi + .02); return norm(cross(sub(d, c), sub(b, a))).map((x) => -x); }
export function nrm(z, phi) { const e = .08, a = surf(z - e, phi), b = surf(z + e, phi), c = surf(z, phi - .03), d = surf(z, phi + .03); return norm(cross(sub(d, c), sub(b, a))).map((x) => -x); }
// the wing shell rises out of the mantle: flush with the plumage at the spine, full thickness by the flank
const envRaw = (z, phi) => { const p = surfRaw(envT, z, phi), k = smooth(6 * D2R, 46 * D2R, Math.abs(phi)), d = 1 - smooth(8, 12, z); if (k * d > .999 || d < .001 || z < -9.5) return p; const b = surfRaw(body, z, phi), n = nrmOf(body, z, phi); return mix3(add(b, n, .06), p, Math.max(k, 1 - d)); };
export const envN = (z, phi) => { const e = .1, a = envRaw(z - e, phi), b = envRaw(z + e, phi), c = envRaw(z, phi - .04), d = envRaw(z, phi + .04); return norm(cross(sub(d, c), sub(b, a))).map((x) => -x); };
export const env = (z, phi, h = 0) => { const p = envRaw(z, phi); return h ? add(p, envN(z, phi), h) : p; };

// ------------------------------------------------ plumage colours (linear)
export const COL = { black: [.0050, .0056, .0080], slateD: [.0150, .0200, .0300], slate: [.0300, .0405, .0590], slateL: [.0500, .0670, .0960], rump: [.056, .068, .086], white: [.80, .765, .70], cream: [.77, .68, .55], bark: [.014, .013, .014], prim: [.0090, .0112, .0170], primIn: [.30, .27, .235], horn: [.10, .12, .15], yellow: [.86, .50, .035] };
// 0 white … 1 hood. Works in the head's side elevation
export function hood(p) { const z = p[2], y = p[1] - .7 * (1 - smooth(-12.5, -8, p[2])); const n = .10 * Math.sin(z * 5.1 + y * 3.3) + .07 * Math.sin(z * 9.7 - y * 7.1);
  // lower edge of the cap: just under the eye, up a touch behind it over the ear, then down the side of the nape
  const cap = z < -13.4 ? lerp(.12, .22, smooth(-15.8, -14.4, z)) : z < -12 ? lerp(.22, .42, smooth(-13.4, -12.5, z)) : lerp(.42, -1.1, smooth(-12, -9.6, z)); let d = smooth(-.13, .13, y - cap + n * .5);
  // malar stripe: a sharp black wedge from under the eye down the jaw
  const mz = lerp(-14.55, -13.35, clamp((.3 - y) / 2.4)), hw = lerp(.62, .34, clamp((.3 - y) / 2.4)) * (1 - smooth(-1.75, -2.2, y) * .0); const m = smooth(hw + .10, hw - .10, Math.abs(z - mz) + n * .5) * smooth(-2.15, -1.8, y); d = Math.max(d, m); return d; }

// ------------------------------------------------ instanced feather records shared by the body and the wings
// 20 floats of curve per pose: P0+halfwidth, P1+camber, P2+roll, N0, N1. Static look: A(layer, kind, seed, mirror) B(colour, bars) C(mark colour, mark) D(flutter, phase, base occlusion, extra)
export class Feathers {
  constructor() { this.curve = []; this.A = []; this.B = []; this.C = []; this.D = []; this.n = 0; }
  push(c, a, b, c2, d) { for (let i = 0; i < 20; i++) this.curve.push(c[i]); this.A.push(...a); this.B.push(...b); this.C.push(...c2); this.D.push(...d); return this.n++; }
}
export const curveOf = (P0, P1, P2, N0, N1, w, camber = .12, roll = 0) => [P0[0], P0[1], P0[2], w, P1[0], P1[1], P1[2], camber, P2[0], P2[1], P2[2], roll, N0[0], N0[1], N0[2], 0, N1[0], N1[1], N1[2], 0];
export const through = (P0, M, P2) => [2 * M[0] - .5 * (P0[0] + P2[0]), 2 * M[1] - .5 * (P0[1] + P2[1]), 2 * M[2] - .5 * (P0[2] + P2[2])];
export const KIND = { back: 0, breast: 1, primary: 2, secondary: 3, tail: 4, head: 5, under: 6 };

// ------------------------------------------------ contour feathers of head, neck and trunk
const grade = table([[-16.5, .36, .105, .115, .17], [-14, .50, .15, .145, .20], [-12, .72, .20, .185, .235], [-10.6, 1.05, .30, .25, .33], [-9, 1.55, .46, .38, .47], [-7, 2.15, .70, .54, .66], [-5, 2.4, .81, .60, .74], [13, 2.5, .84, .60, .74]]); // length, half width, row step, spacing by station
export function layBody() {
  const F = new Feathers(), R = rng(71); const jit = (s) => (R() - .5) * 2 * s;
  let z = -16.15, row = 0;
  while (z < 12.6) {
    const hd = 1 - smooth(-12.2, -7.5, z), front = 1 - smooth(-16, -14, z); const gz = grade(z); const dz = gz[2], sp = gz[3];
    const b = body(z), per = Math.PI * (3 * (b[0] + (b[1] + b[2]) / 2) - Math.sqrt((3 * b[0] + (b[1] + b[2]) / 2) * (b[0] + 3 * (b[1] + b[2]) / 2))); const n = Math.max(8, Math.round(per / sp));
    for (let j = 0; j < n; j++) {
      const phi = ((j + (row & 1) * .5 + jit(.16)) / n) * Math.PI * 2 - Math.PI, zz = z + jit(.16) * dz; const p0 = surf(zz, phi), N0 = nrm(zz, phi); const deg = Math.abs(phi) / D2R;
      if (zz < -13.4 && Math.hypot(p0[2] - EYE.p[2], p0[1] - EYE.p[1]) < .66 && Math.abs(p0[0]) > 1) continue; // eye opening
      if (zz > 8.6 && deg < 70) continue; // tail coverts take over
      const seed = R(), r2 = R(), r3 = R(); const upper = 1 - smooth(86, 104, deg + jit(4) - 14 * smooth(6, 9, z)); // slate above, barred white below
      let L, w, lift, layer, kind, A, C, bars = 1, mark = .6, flut, ao, cam = .16;
      const gs = grade(zz); L = gs[0] * (1 + jit(.13)) * lerp(1.06, 1, upper); w = gs[1] * (1 + jit(.10)) * lerp(1.07, 1, upper); lift = lerp(.03, .12, smooth(-15, -6, zz)); // sizes grow continuously from face to mantle
      if (zz < -10.6) { layer = 8; kind = KIND.head; }
      else { layer = upper > .5 ? (r2 < .3 ? 5 : 4) : (r2 < .4 ? 7 : 6); kind = upper > .5 ? KIND.back : KIND.breast; }
      if (zz > 8) { L *= 1.15; layer = upper > .5 ? 4 : 9; }
      // direction: backwards along the surface, easing outward off the midline on the breast
      const zt = zz + L * .97, side = Math.sign(phi) || 1; const fan = kind === KIND.breast ? .05 : .02; const phiT = phi + side * fan * Math.sin(Math.abs(phi)) * L * .4 + jit(.05) * L / Math.max(b[0], 1.2);
      const pe = surf(Math.min(zt, 15), phiT), pm = surf(Math.min(zz + L * .5, 14.9), (phi + phiT) / 2), Ne = nrm(Math.min(zt, 14.8), phiT), Nm = nrm(Math.min(zz + L * .5, 14.8), (phi + phiT) / 2);
      if (zt > 15) pe[2] = zt; const P2 = add(pe, Ne, lift * (.8 + .5 * r3)), P1 = through(add(p0, N0, -.03), add(pm, Nm, lift * .85), P2);
      const tone = 1 + jit(.10);
      // colour
      const h = zz < -8 ? hood(p0) : 0; let base, dark;
      const under = zz > -7 ? smooth(-6, 5, zz) : 0; // bars strengthen from breast to belly
      if (zz < -10.4) { const nape = smooth(-11.4, -9.6, zz); const capc = mix3(COL.black, COL.slateD, nape * .5 + .08 * r3); const thr = mix3(COL.white, COL.cream, .25 * smooth(-12.5, -10.5, zz)); A = mix3(thr, capc, h); C = mix3(COL.bark, COL.black, h); mark = h > .5 ? .25 : 0; bars = 1; }
      else if (upper > .5) { const t = smooth(-10.4, -6.0, zz), rump = smooth(4.5, 10, zz); A = mix3(mix3(mix3(COL.black, COL.slateD, .5), COL.slate, t), COL.rump, rump * .8); C = mix3(COL.black, COL.slateD, .35 + .2 * rump); mark = .75 * smooth(-10.6, -7.5, zz); bars = zz > 3 ? 3 : 2; const ns = zz < -8 ? smooth(70, 100, deg) * (1 - h) * smooth(-8, -10.2, zz) : 0; if (ns > .4) { A = COL.white; kind = KIND.breast; mark = .1; } }
      else { const t = smooth(-10.4, -5, zz); A = mix3(COL.white, COL.cream, (.35 + .35 * r3) * t * (1 - under * .75)); C = COL.bark; const flank = smooth(125, 98, deg); mark = clamp(lerp(.0, .42, smooth(-8.2, -4.5, zz)) + under * .75 + flank * .45 * smooth(-7, -3, zz)); bars = mark > .5 ? 3 : 1; }
      A = A.map((x) => x * tone); flut = lerp(.010, .055, 1 - hd) * (.6 + .8 * r2); ao = kind === KIND.head ? .62 : .5;
      // feathers under the folded wing are pressed flat
      const und = zz > -8 && zz < 9 ? smooth(24, 42, deg) * (1 - smooth(118, 140, deg)) * smooth(-8, -5.5, zz) * (1 - smooth(6, 9, zz)) : 0;
      F.push(curveOf(add(p0, N0, -.03), P1, P2, N0, Ne, w, cam), [layer, kind, seed, R() < .5 ? 1 : -1], [...A, bars], [...C, mark], [flut, r3, ao, und]);
    }
    z += dz * lerp(1, .93, hd); row++;
  }
  return F;
}

// ------------------------------------------------ solid parts: skin, bill, eyes, feet
// vertex: position, normal, colour, (material id, skin weight mode, foot index, morph pair)
export class Solid {
  constructor() { this.p = []; this.n = []; this.p2 = []; this.n2 = []; this.c = []; this.m = []; this.i = []; }
  get nv() { return this.p.length / 3; }
  // ring grid: rows[r][k] = position; closed around k
  grid(rows, col, mtl, part = 0, rows2 = null, flip = false) { const R = rows.length, K = rows[0].length, b = this.nv; const nr = (G) => { const N = []; for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) { const a = G[Math.max(r - 1, 0)][k], c = G[Math.min(r + 1, R - 1)][k], d = G[r][(k + K - 1) % K], e = G[r][(k + 1) % K]; let n = cross(sub(e, d), sub(c, a)); if (len(n) < 1e-9) n = sub(G[r][k], G[r === 0 ? 1 : r - 1][k]); n = norm(n); N.push(flip ? n.map((x) => -x) : n); } return N; };
    const N1 = nr(rows), G2 = rows2 || rows, N2 = rows2 ? nr(rows2) : N1;
    for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) { const cc = typeof col === 'function' ? col(rows[r][k], r / (R - 1), k / K) : col, mt = typeof mtl === 'function' ? mtl(rows[r][k], r / (R - 1)) : mtl; this.p.push(...rows[r][k]); this.p2.push(...G2[r][k]); this.n.push(...N1[r * K + k]); this.n2.push(...N2[r * K + k]); this.c.push(...cc); this.m.push(mt, part); }
    for (let r = 0; r < R - 1; r++) for (let k = 0; k < K; k++) { const a = b + r * K + k, c = b + r * K + (k + 1) % K; this.i.push(a, a + K, c, c, a + K, c + K); } }
}
export function laySolids() {
  const S = new Solid();
  { // underlying skin, always a feather's depth below the plumage
    const rows = []; for (let z = -16.5; z <= 14.6; z += z < -9 ? .25 : .6) { const r = []; for (let k = 0; k < 40; k++) { const phi = k / 40 * Math.PI * 2 - Math.PI; r.push(add(surf(z, phi), nrm(z, phi), -.07)); } rows.push(r); }
    S.grid(rows, (p, a, k) => { const deg = Math.abs(k * 360 - 180); const h = p[2] < -8 ? hood(p) : 0; const up = p[2] < -10 ? h : 1 - smooth(88, 100, deg); return mix3([.42, .39, .35], [.03, .036, .048], up); }, 0); }
  // bill: [top z, top y, bottom z, bottom y, half width]
  const loft = (K, n, seg, col, mtl) => { const t = table(K.map((k, i) => [i / (K.length - 1), ...k])); const rows = []; for (let r = 0; r <= n; r++) { const q = t(r / n), ring = []; for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); const v = .5 + .5 * c; const wd = q[4] * Math.sign(s) * Math.pow(Math.abs(s), .85) * lerp(1.06, .9, v); ring.push([wd, lerp(q[3], q[1], v) + .7, lerp(q[2], q[0], v)]); } rows.push(ring); } S.grid(rows, col, mtl, 0, null, true); };
  const cere = (p) => smooth(-16.55, -16.42, p[2] + .12 * Math.cos(p[1] * 2.4));
  loft([[-15.6, 1.12, -15.6, -.50, .86], [-16.2, 1.08, -16.2, -.52, .76], [-16.72, .92, -16.65, -.50, .63], [-17.2, .64, -17.0, -.52, .48], [-17.55, .26, -17.25, -.70, .35], [-17.78, -.18, -17.46, -.55, .23], [-17.86, -.62, -17.68, -.76, .12], [-17.84, -.98, -17.80, -1.0, .015]], 30, 18, (p) => mix3(mix3(COL.horn, COL.black, smooth(.8, 0, p[1]) * .9 + .1), COL.yellow, cere(p)), (p) => (cere(p) > .5 ? 2 : 1));
  loft([[-15.6, -.35, -15.6, -1.12, .70], [-16.3, -.42, -16.25, -1.06, .55], [-16.8, -.50, -16.75, -.96, .38], [-17.1, -.60, -17.08, -.84, .20], [-17.2, -.70, -17.2, -.74, .03]], 14, 14, (p) => mix3(COL.horn, COL.yellow, smooth(-16.6, -16.3, p[2])), (p) => (p[2] > -16.45 ? 2 : 1));
  for (const sd of [1, -1]) {
    // nostril: a dark pit with its bony tubercle
    { const c = [sd * .60, 1.20, -16.32], rows = []; for (let r = 0; r <= 4; r++) { const a = r / 4 * 1.5, ring = []; for (let k = 0; k < 10; k++) { const t = k / 10 * 6.2832 * sd; ring.push([c[0] + sd * (.115 * Math.cos(a) - .02), c[1] + .115 * Math.sin(a) * Math.cos(t), c[2] + .14 * Math.sin(a) * Math.sin(t)]); } rows.push(ring); } S.grid(rows, [.02, .012, .006], 2, 0, null, false); }
    // eyeball
    { const c = [sd * EYE.p[0], EYE.p[1], EYE.p[2]], ax = norm([sd, .10, -.22]), u = norm(cross([0, 1, 0], ax)), v = cross(ax, u), rows = []; for (let r = 0; r <= 10; r++) { const a = r / 10 * 1.45, ring = []; for (let k = 0; k < 24; k++) { const t = k / 24 * 6.2832; const q = add(add(add(c, ax, EYE.r * Math.cos(a) * (1.0 + .03 * Math.exp(-a * a * 3))), u, EYE.r * Math.sin(a) * Math.cos(t)), v, EYE.r * Math.sin(a) * Math.sin(t)); ring.push(q); } rows.push(ring); } S.grid(rows, (p, a) => mix3(mix3([.004, .003, .003], [.030, .013, .006], smooth(.42, .5, a)), [.006, .004, .004], smooth(.72, .82, a)), 4, 0, null, false);
      // bare yellow orbital ring
      const tor = []; for (let k = 0; k <= 32; k++) { const t = k / 32 * 6.2832, ring = []; const e = 1 + .10 * Math.cos(t * 2); for (let j = 0; j < 8; j++) { const b = j / 8 * 6.2832, rr = .565 * e + .066 * Math.cos(b); ring.push(add(add(add(c, ax, .315 + .075 * Math.sin(b)), u, rr * Math.cos(t)), v, rr * Math.sin(t) * .97)); } tor.push(ring); } S.grid(tor, [.80, .50, .05], 2, 0, null, false); }
    layFoot(S, sd);
  }
  return S;
}
// one foot in its own frame: ankle at the origin, tarsus down -Y, toes forward -Z. Morph: clenched to grasping
function layFoot(S, sd) {
  const part = sd > 0 ? 1 : 2; const sweep = (path, rad, seg) => { const rows = []; let u = null; for (let i = 0; i < path.length; i++) { const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])); if (!u) u = norm(cross(Math.abs(t[0]) > .8 ? [0, 0, 1] : [1, 0, 0], t)); else u = norm(sub(u, t.map((x) => x * dot(u, t)))); const v = cross(t, u), ring = []; for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832; ring.push(add(add(path[i], u, rad[i] * Math.cos(a)), v, rad[i] * Math.sin(a))); } rows.push(ring); } return rows; };
  const Y = COL.yellow, tn = 9; { const P = [], r = []; for (let i = 0; i <= tn; i++) { const t = i / tn; P.push([0, .6 - 4.7 * t, .10 * Math.sin(t * 3)]); r.push(lerp(.46, .34, smooth(0, .4, t)) + .10 * smooth(.8, 1, t)); } S.grid(sweep(P, r, 10), Y, 2, part, null, false); }
  const toes = [[0, 4.5, 1.6, 4], [27, 3.5, 1.25, 4], [-34, 3.1, 1.8, 3], [184, 2.2, 1.9, 2]];
  for (const [az, L, tal, nj] of toes) { const build = (curl) => { const a = az * D2R * sd, h = [Math.sin(a), 0, -Math.cos(a)]; let ang = lerp(-.10, .25, curl), p = add([0, -3.95, 0], h, .1); const P = [p], r = [.36], steps = nj * 4; for (let i = 0; i < steps; i++) { if (i % 4 === 0 && i > 0) ang += lerp(.16, 1.02, curl) * .55; ang += lerp(.16, 1.02, curl) * .45 / 4; const d = [h[0] * Math.cos(ang), -Math.sin(ang), h[2] * Math.cos(ang)]; p = add(p, d, L / steps); P.push(p); const f = (i % 4 + 1) / 4; r.push(lerp(.35, .22, (i + 1) / steps) * (1 + .16 * Math.sin(f * Math.PI))); }
      const T = [p], tr = [.17]; for (let i = 1; i <= 8; i++) { ang += lerp(.13, .17, curl); const d = [h[0] * Math.cos(ang), -Math.sin(ang), h[2] * Math.cos(ang)]; p = add(p, d, tal / 8); T.push(p); tr.push(.165 * Math.pow(1 - i / 8, .8) + .004); } return [sweep(P, r, 10), sweep(T, tr, 8)]; };
    const A = build(1), B = build(0); S.grid(A[0], (p, t) => mix3(Y, [.62, .30, .02], .3 * Math.sin(t * 40) ** 2), 2, part, B[0], false); S.grid(A[1], [.012, .012, .014], 3, part, B[1], false); }
}
