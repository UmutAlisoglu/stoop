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
//                    z,     half width, top, bottom, axis height. The first station is the edge of the cere, where the plumage starts
export const body = table([[-16.05, .76, .84, .84, .70], [-15.8, .98, 1.08, 1.0, .75], [-15.35, 1.38, 1.50, 1.32, .84], [-14.7, 1.77, 1.88, 1.62, .95], [-14.0, 2.04, 2.10, 1.84, 1.02], [-13.1, 2.22, 2.20, 2.04, 1.04], [-12.2, 2.26, 2.14, 2.20, 1.00], [-11.3, 2.32, 2.02, 2.46, .90], [-10.3, 2.66, 2.06, 2.95, .72], [-9.2, 3.44, 2.40, 3.62, .46], [-8.0, 4.42, 2.88, 4.28, .24], [-6.4, 5.24, 3.38, 4.84, .08], [-4.2, 5.66, 3.66, 5.16, 0], [-1.2, 5.70, 3.72, 5.12, 0], [2, 5.30, 3.52, 4.66, 0], [5, 4.5, 3.08, 3.80, .1], [8, 3.5, 2.55, 2.85, .2], [10.5, 2.7, 1.9, 2.05, .3], [13, 2.0, 1.25, 1.35, .35], [15, 1.2, .7, .8, .35]]);
// envelope the folded wings lie on: a teardrop from the wrists back to the wing tips
export const envT = table([[-10, 3.5, 2.6, 3.7, .6], [-8.6, 4.35, 3.05, 4.3, .3], [-7.2, 5.45, 3.5, 4.9, .12], [-5.4, 6.45, 3.88, 5.3, .02], [-3, 6.75, 4.10, 5.5, 0], [0, 6.4, 4.08, 5.5, 0], [4, 5.55, 3.55, 4.8, 0], [8, 4.35, 2.70, 3.8, .10], [12, 3.30, 1.75, 2.7, .26], [16, 2.60, 1.10, 2.0, .42], [20, 2.10, .78, 1.6, .48], [24, 1.75, .60, 1.3, .50], [30, 1.5, .45, 1.0, .50]]);

export const EYE = { p: [1.42, 1.40, -14.46], r: .57, ax: norm([1, .02, -.58]) };
const g2 = (a, b, s) => Math.exp(-(a * a + b * b) / (s * s));
const T5 = [];
// sculpted head: bony shelf over the eye that runs down towards the bill, socket, hollow lores, full cheeks
function sculpt(p) { if (p[2] > -10) return 0; const z = p[2], y = p[1], ax = Math.abs(p[0]); let d = 0; const ex = z - EYE.p[2], ey = y - EYE.p[1]; const side = smooth(.55, 1.2, ax);
  d -= .16 * g2(ex * .9, ey + .10, .60) * side; const by = EYE.p[1] + .56 + .14 * ex; d += .36 * Math.exp(-(((y - by) / .22) ** 2)) * smooth(-1.45, -.45, ex) * (1 - smooth(.45, 1.7, ex)) * side;
  d -= .27 * g2(ex + .92, (ey + .08) * .75, .50) * smooth(.4, .9, ax); d += .16 * g2((ex - 1.1) * .8, ey + 1.35, 1.0) * side; d += .10 * g2(ex - 2.2, y - 2.9, 1.3); d -= .05 * smooth(.6, .1, ax) * smooth(1.5, 2.3, y) * smooth(-10.5, -12.5, z); return d; }
export function surfRaw(tab, z, phi) { const b = tab(z, T5); const s = Math.sin(phi), c = Math.cos(phi); return [b[0] * s, b[3] + (c > 0 ? b[1] : b[2]) * c, z]; }
// the trunk is no plain ellipse: flat crown and full cheeks on the head, breast muscles that fall in towards the keel
function trunk(z, phi) { const b = body(z, T5), s = Math.sin(phi), c = Math.cos(phi), h = smooth(-10.4, -12.8, z) * smooth(-16.1, -14.8, z), k = 1 - h * (c > 0 ? .20 : .08); const x = h > 0 ? Math.sign(s) * Math.pow(Math.abs(s), k) : s, y = h > 0 ? Math.sign(c) * Math.pow(Math.abs(c), k) : c; const kl = c < 0 ? smooth(-9.4, -6, z) * (1 - smooth(5, 10, z)) : 0; const gr = kl * smooth(3, -1, z) * Math.exp(-((Math.abs(Math.abs(phi) - Math.PI) / .20) ** 2)); return [b[0] * x * (1 - .12 * kl * c * c), b[3] + (c > 0 ? b[1] : b[2] - .09 * gr) * y, z]; }
export function surf(z, phi) { const p = trunk(z, phi); if (z > -10) return p; const d = sculpt(p); if (Math.abs(d) < 1e-4) return p; const e = .05, a = trunk(z - e, phi), b = trunk(z + e, phi), c = trunk(z, phi - .02), q = trunk(z, phi + .02), n = norm(cross(sub(q, c), sub(b, a))); return add(p, n, -d); }
export function nrm(z, phi) { const e = .08, a = surf(z - e, phi), b = surf(z + e, phi), c = surf(z, phi - .03), d = surf(z, phi + .03); return norm(cross(sub(d, c), sub(b, a))).map((x) => -x); }
// the wing shell rises out of the mantle: flush with the plumage at the spine, full thickness by the flank
const envRaw = (z, phi) => { const p = surfRaw(envT, z, phi), k = smooth(6 * D2R, 46 * D2R, Math.abs(phi)), d = 1 - smooth(8, 12, z); if (k * d > .999 || d < .001 || z < -9.5) return p; const b = surf(z, phi), n = nrm(z, phi); return mix3(add(b, n, .06), p, Math.max(k, 1 - d)); };
export const envN = (z, phi) => { const e = .1, a = envRaw(z - e, phi), b = envRaw(z + e, phi), c = envRaw(z, phi - .04), d = envRaw(z, phi + .04); return norm(cross(sub(d, c), sub(b, a))).map((x) => -x); };
export const env = (z, phi, h = 0) => { const p = envRaw(z, phi); return h ? add(p, envN(z, phi), h) : p; };

// ------------------------------------------------ plumage colours (linear)
export const COL = { black: [.0050, .0056, .0080], slateD: [.0150, .0200, .0300], slate: [.0300, .0405, .0590], slateL: [.0500, .0670, .0960], rump: [.056, .068, .086], white: [.61, .588, .545], cream: [.57, .51, .43], bark: [.014, .013, .014], prim: [.0090, .0112, .0170], primIn: [.30, .27, .235], horn: [.145, .16, .18], yellow: [.70, .45, .045] };
// lower edge of everything dark, in degrees off the dorsal midline: at the gape, under the eye, up behind it over the white cheek, down the side of the neck, and up again to the shoulder, where the wing takes over
const EDGE = table([[-16.1, 108], [-15.2, 107], [-14.5, 100], [-13.7, 90], [-13.0, 82], [-12.2, 74], [-11.4, 71], [-10.6, 69], [-9.8, 66], [-9.0, 63], [-8.0, 61], [-7.0, 60], [-5.8, 60], [-3, 63], [5, 68], [8, 80], [11, 92], [15, 95]]), E1 = [];
export const edge = (z) => EDGE(z, E1)[0];
// 0 white … 1 dark, by station and angle. The moustache is a blunt wedge from under the eye, down and a little back, that stops well before the midline: left and right stay apart, the throat between them is white
export function hood(z, deg, soft = 5) { let d = 1 - smooth(-soft, soft, deg - edge(z)); const u = (deg - 90) / 60; if (u > -.1 && u < 1) { const k = clamp(u), zc = lerp(-14.55, -13.35, Math.pow(k, 1.2)), hw = lerp(.70, .50, k) * Math.sqrt(clamp((1 - u) / .25)); d = Math.max(d, 1 - smooth(hw - .08, hw + .08, Math.abs(z - zc))); } return d; }
// soft random relief of the coat: neighbouring feathers lie the same way, so the surface breaks into tufts instead of being a ball
const vh = (i, j, k) => { const x = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); }; const tuft = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(vh(i, j, k), vh(i + 1, j, k), u), lerp(vh(i, j + 1, k), vh(i + 1, j + 1, k), u), v) * 2 - 1; };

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
const grade = table([[-16.5, .26, .085, .095, .15], [-15.2, .36, .115, .115, .17], [-14, .48, .15, .145, .20], [-12, .72, .20, .185, .235], [-10.6, 1.05, .30, .25, .33], [-9, 1.40, .42, .33, .42], [-7, 1.80, .60, .44, .56], [-5, 2.1, .74, .52, .66], [-1, 2.35, .82, .58, .72], [13, 2.5, .84, .60, .74]]); // length, half width, row step, spacing by station
const slope = (z) => { const a = body(z - .1, []), b = body(z + .1, []); return (b[0] + (b[1] + b[2]) / 2 - a[0] - (a[1] + a[2]) / 2) / .4; }; // how blunt the bird is here: rows are spaced along the surface, not along the axis
export function layBody() {
  const F = new Feathers(), R = rng(71); const jit = (s) => (R() - .5) * 2 * s; const inEye = (p, r) => p[2] < -13.4 && Math.hypot(p[2] - EYE.p[2], (p[1] - EYE.p[1]) * 1.04) < r && Math.abs(p[0]) > 1;
  let z = -15.98, row = 0;
  while (z < 12.6) {
    const hd = 1 - smooth(-12.2, -7.5, z); const gz = grade(z), flat = 1 / Math.hypot(1, slope(z)); const dz = gz[2] * flat, sp = gz[3];
    const b = body(z, []), per = Math.PI * (3 * (b[0] + (b[1] + b[2]) / 2) - Math.sqrt((3 * b[0] + (b[1] + b[2]) / 2) * (b[0] + 3 * (b[1] + b[2]) / 2))); const n = Math.max(8, Math.round(per / sp));
    for (let j = 0; j < n; j++) {
      const phi = ((j + (row & 1) * .5 + jit(.16)) / n) * Math.PI * 2 - Math.PI, zz = z + jit(.16) * dz; const p0 = surf(zz, phi); let N0 = nrm(zz, phi); const deg = Math.abs(phi) / D2R;
      if (inEye(p0, .57)) continue; // eye opening
      if (zz > 8.6 && deg < 70) continue; // tail coverts take over
      const seed = R(), r2 = R(), r3 = R(), head = zz < -9.3 + jit(.5); const eg = edge(zz), upper = 1 - smooth(eg - 9, eg + 9, deg + jit(7) - 14 * smooth(6, 9, z)); // slate above, barred white below
      let L, w, lift, layer, kind, A, C, bars = 1, mark = .6, flut, ao, cam = .16;
      const gs = grade(zz); L = gs[0] * (1 + jit(.13)) * lerp(1.06, 1, upper); w = gs[1] * (1 + jit(.10)) * lerp(head ? 1.05 : 1.22, 1, upper); lift = lerp(.03, .12, smooth(-15, -6, zz)); // sizes grow continuously from face to mantle
      const rim = !head && zz < 6 && Math.abs(deg - eg) < 15 + jit(5); if (head || rim) { layer = head ? 8 : 6; kind = KIND.head; }
      else { layer = upper > .5 ? (r2 < .3 ? 5 : 4) : (r2 < .4 ? 7 : 6); kind = upper > .5 ? KIND.back : KIND.breast; }
      if (zz > 8) { L *= 1.15; layer = upper > .5 ? 4 : 9; }
      // direction: backwards along the surface, easing outward off the midline on the breast
      const side = Math.sign(phi) || 1, fan = kind === KIND.breast ? .05 : .02; let zt, phiT, pe, st = flat; const lay = () => { zt = zz + L * .97 * st; phiT = phi + side * fan * Math.sin(Math.abs(phi)) * L * .4 + jit(.05) * L / Math.max(b[0], 1.2); pe = surf(Math.min(zt, 15), phiT); }; lay(); for (let k = 0; k < 4 && inEye(pe, .55); k++) { L *= .72; lay(); } // nothing hangs into the eye
      let Ne = nrm(Math.min(zt, 14.8), phiT); const pm = surf(Math.min(zz + L * .5 * st, 14.9), (phi + phiT) / 2), Nm = nrm(Math.min(zz + L * .5 * st, 14.8), (phi + phiT) / 2);
      // relief of the coat
      const rl = kind === KIND.breast || rim ? .75 : head ? .45 : .30, ar = phi * Math.max(b[0], 1.6), cs = lerp(.62, .30, 1 - hd), t1 = tuft(zz * cs, ar * cs, 1) + .5 * tuft(zz * cs * 2.3, ar * cs * 2.3, 2), t2 = tuft(zz * cs + 9, ar * cs, 3) + .6 * jit(1), up = lift * rl * (.7 * t1 + .4 * jit(1)) + (kind === KIND.breast || rim ? .16 * tuft(zz * .42, ar * .42, 5) : 0); const lat = norm(cross(Ne, sub(pe, p0)));
      Ne = norm(add(add(Ne, lat, .17 * rl * t2), norm(sub(pe, p0)), .10 * rl * t1)); N0 = norm(add(N0, lat, .10 * rl * t2));
      if (zt > 15) pe[2] = zt; const P2 = add(pe, Ne, lift * (.8 + .5 * r3) + up), P1 = through(add(p0, N0, -.03), add(pm, Nm, lift * .85 + up * .5), P2);
      const tone = 1 + jit(.10);
      // colour. Head feathers carry two: where they start and where they end, so edges of the pattern dissolve feather by feather
      const zj = zz + jit(.07), dj = deg + jit(3.5); 
      const under = zz > -7 ? smooth(-5.5, 5, zz) : 0; // bars strengthen from breast to belly
      if (head) { const nape = smooth(-12, -9.2, zz), capc = mix3(COL.black, COL.slateD, nape * .7 + .10 * r3), thr = mix3(COL.white, COL.cream, .15 + .55 * smooth(-13, -9.5, zz) + .15 * r3), h0 = hood(zj, dj, 6), h1 = hood(zj + L * .8 * st, dj, 6); A = mix3(thr, capc, h0); C = mix3(thr, capc.map((x) => x * 1.25 + .0015), h1); mark = 0; bars = 1; }
      else if (rim) { const t = smooth(-10.4, -6.0, zz), sl = mix3(mix3(COL.black, COL.slateD, .6), COL.slate, t * .9), cr = mix3(COL.white, COL.cream, .4 + .4 * r3), k = clamp(.5 - (deg - eg + jit(9)) / 22), k1 = clamp(k + jit(.35)); A = mix3(mix3(cr, [.20, .20, .205], .55), sl, smooth(.15, .85, k)); C = mix3(cr, sl.map((x) => x * 1.5 + .004), smooth(.1, .9, k1)); mark = 0; }
      else if (upper > .5) { const t = smooth(-10.4, -6.0, zz), rump = smooth(4.5, 10, zz), ed = smooth(eg - 22, eg + 4, deg) * (1 - smooth(5, 9, zz)); A = mix3(mix3(mix3(COL.black, COL.slateD, .5), COL.slate, t), COL.rump, rump * .8); C = mix3(COL.black, COL.slateD, .35 + .2 * rump); mark = .75 * smooth(-10.6, -7.5, zz); bars = zz > 3 ? 3 : 2; A = mix3(A, [.105, .112, .122], ed * .7 * r3); }
      else { const t = smooth(-10.4, -5, zz), grey = 1 - smooth(eg - 4, eg + 24, deg + jit(8)); A = mix3(COL.white, COL.cream, (.55 + .40 * r3) * lerp(.7, 1, t) * (1 - under * .65)); A = mix3(A, [.24, .235, .235], grey * .62); C = COL.bark; const flank = smooth(128, 92, deg); mark = clamp(lerp(.0, .42, smooth(-9.2, -3.0, zz)) + under * .75 + flank * .55 * smooth(-7, -3, zz)); bars = mark > .52 + jit(.05) && zz > -1.2 + jit(1) ? 3 : 1; }
      A = A.map((x) => x * tone); flut = lerp(.010, .055, 1 - hd) * (.6 + .8 * r2); ao = clamp(1 - gs[2] / L + (kind === KIND.back ? -.10 : .04), .5, .86); // where the feathers ahead end and this one comes to light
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
  grid(rows, col, mtl, part = 0, rows2 = null) { const R = rows.length, K = rows[0].length, b = this.nv; const nr = (G) => { const N = []; for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) { const a = G[Math.max(r - 1, 0)][k], c = G[Math.min(r + 1, R - 1)][k], d = G[r][(k + K - 1) % K], e = G[r][(k + 1) % K]; let n = cross(sub(e, d), sub(c, a)); if (len(n) < 1e-9) n = sub(G[r][k], G[r === 0 ? 1 : r - 1][k]); N.push(norm(n)); } let out = 0; for (let r = 0; r < R; r++) { const m = [0, 0, 0]; for (const p of G[r]) for (let i = 0; i < 3; i++) m[i] += p[i] / K; for (let k = 0; k < K; k++) out += dot(N[r * K + k], sub(G[r][k], m)); } return out < 0 ? N.map((n) => n.map((x) => -x)) : N; }; // normals always point away from the middle of the ring
    const N1 = nr(rows), G2 = rows2 || rows, N2 = rows2 ? nr(rows2) : N1;
    for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) { const cc = typeof col === 'function' ? col(rows[r][k], r / (R - 1), k / K) : col, mt = typeof mtl === 'function' ? mtl(rows[r][k], r / (R - 1)) : mtl; this.p.push(...rows[r][k]); this.p2.push(...G2[r][k]); this.n.push(...N1[r * K + k]); this.n2.push(...N2[r * K + k]); this.c.push(...cc); this.m.push(mt, part); }
    for (let r = 0; r < R - 1; r++) for (let k = 0; k < K; k++) { const a = b + r * K + k, c = b + r * K + (k + 1) % K; this.i.push(a, a + K, c, c, a + K, c + K); } }
}
export function laySolids() {
  const S = new Solid();
  { // underlying skin, always a feather's depth below the plumage
    const rows = []; for (let z = -16.04; z <= 14.6; z += z < -14.5 ? .12 : z < -9 ? .25 : .6) { const r = []; for (let k = 0; k < 48; k++) { const phi = k / 48 * Math.PI * 2 - Math.PI; r.push(add(surf(z, phi), nrm(z, phi), z < -15.8 ? -.02 : -.07)); } rows.push(r); }
    S.grid(rows, (p, a, k) => { const deg = Math.abs(k * 360 - 180); return mix3([.40, .37, .33], [.016, .019, .025], hood(p[2], deg, 3)); }, 0); }
  // bill: [top z, top y, bottom z, bottom y, half width], y from the middle of the gape. The cere is the swollen saddle at its root
  const GY = .62, ringPt = (q, a) => { const c = Math.cos(a), s = Math.sin(a), v = .5 + .5 * c; return [q[4] * Math.sign(s) * Math.pow(Math.abs(s), .85) * lerp(1.10, .56, v * v), lerp(q[3], q[1], v) + GY, lerp(q[2], q[0], v)]; };
  const loft = (K, n, seg, col, mtl) => { const t = table(K.map((k, i) => [i / (K.length - 1), ...k])); const rows = []; for (let r = 0; r <= n; r++) { const q = t(r / n), ring = []; for (let k = 0; k < seg; k++) ring.push(ringPt(q, k / seg * Math.PI * 2)); rows.push(ring); } S.grid(rows, col, mtl); return t; };
  const cere = (p) => smooth(-16.50, -16.43, p[2] + .09 * Math.cos((p[1] - .85) * 2.8));
  const bill = (p) => { const tip = smooth(-16.6, -17.3, p[2]), k = smooth(.9, .1, p[1]) * .35; return mix3(COL.horn, [.0065, .0070, .0085], clamp(Math.max(tip, k * smooth(-16.5, -17.0, p[2])))); };
  loft([[-15.5, .84, -15.5, -.36, .76], [-15.95, .90, -15.95, -.40, .76], [-16.28, .84, -16.22, -.43, .70], [-16.50, .73, -16.42, -.45, .635], [-16.84, .54, -16.72, -.48, .525], [-17.16, .23, -16.97, -.63, .395], [-17.42, -.15, -17.20, -.43, .26], [-17.58, -.53, -17.40, -.57, .15], [-17.57, -.92, -17.54, -.98, .025]], 44, 28, (p) => mix3(bill(p), mix3(COL.yellow, [.55, .42, .10], .35 * smooth(-15.9, -16.4, p[2])), cere(p) * smooth(.18, .62, p[1] + .5 * smooth(-16.3, -16.0, p[2]))), (p) => (cere(p) * smooth(.18, .62, p[1] + .5 * smooth(-16.3, -16.0, p[2])) > .5 ? 2 : 1));
  loft([[-15.5, -.28, -15.5, -.88, .56], [-16.05, -.36, -16.0, -.86, .46], [-16.45, -.42, -16.41, -.78, .33], [-16.74, -.48, -16.72, -.70, .19], [-16.88, -.57, -16.88, -.62, .04]], 18, 18, (p) => mix3(mix3(COL.horn, [.02, .022, .026], smooth(-16.35, -16.8, p[2])), COL.yellow, smooth(-16.12, -15.95, p[2]) * .7), (p) => (p[2] > -16.04 ? 2 : 1));
  for (const sd of [1, -1]) {
    // corner of the mouth: a yellow seam that runs back under the eye
    { const rows = []; for (let i = 0; i <= 8; i++) { const t = i / 8, z = lerp(-15.98, -15.0, t), ph = sd * lerp(111, 117, t) * D2R, c = add(surf(z, ph), nrm(z, ph), .02), r = lerp(.055, .008, t), ring = []; const n = nrm(z, ph), u = norm(cross(n, [0, 0, 1])); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; ring.push(add(add(c, n, r * Math.cos(a)), u, r * Math.sin(a) * sd)); } rows.push(ring); } S.grid(rows, (p, t) => mix3([.42, .27, .05], [.05, .035, .02], smooth(0, .8, t)), 2); }
    // nostril: a round pit with its bony peg
    { const c = [sd * .555, .98, -16.17], rows = []; for (let r = 0; r <= 4; r++) { const a = r / 4 * 1.5, ring = []; for (let k = 0; k < 12; k++) { const t = k / 12 * 6.2832 * sd; ring.push([c[0] + sd * (.085 * Math.cos(a) - .02), c[1] + .095 * Math.sin(a) * Math.cos(t), c[2] + .105 * Math.sin(a) * Math.sin(t)]); } rows.push(ring); } S.grid(rows, (p, a) => mix3([.05, .03, .012], [.006, .004, .003], smooth(.12, .3, a)), 5); }
    // eyeball: iris so dark a brown that it melts into the pupil
    { const c = [sd * EYE.p[0], EYE.p[1], EYE.p[2]], ax = [sd * EYE.ax[0], EYE.ax[1], EYE.ax[2]], u = norm(cross([0, 1, 0], ax)), v = cross(ax, u), rows = []; for (let r = 0; r <= 14; r++) { const a = r / 14 * 1.45, ring = []; for (let k = 0; k < 32; k++) { const t = k / 32 * 6.2832; const q = add(add(add(c, ax, EYE.r * Math.cos(a) * (1.0 + .05 * Math.exp(-a * a * 4))), u, EYE.r * Math.sin(a) * Math.cos(t)), v, EYE.r * Math.sin(a) * Math.sin(t)); ring.push(q); } rows.push(ring); } S.grid(rows, (p, a) => mix3(mix3([.0012, .0010, .0010], [.017, .0100, .0065], smooth(.36, .48, a)), [.0025, .0018, .0016], smooth(.60, .78, a)), 4);
      // bare yellow skin around it: a thin lid, wider towards the bill, tucked under the brow
      const tor = []; for (let k = 0; k <= 40; k++) { const t = k / 40 * 6.2832, ring = [], front = Math.max(0, Math.cos(t) * sd), top = Math.max(0, Math.sin(t)), wd = .052 + .032 * front ** 2 - .016 * top; for (let j = 0; j < 8; j++) { const b = j / 8 * 6.2832, rr = .535 + .05 * front ** 3 + wd * Math.cos(b); ring.push(add(add(add(c, ax, .205 + .045 * Math.sin(b) - .06 * front - .05 * top), u, rr * Math.cos(t)), v, rr * Math.sin(t) * .97)); } tor.push(ring); } S.grid(tor, (p) => mix3([.72, .47, .06], [.13, .085, .02], smooth(EYE.p[1] + .30, EYE.p[1] + .50, p[1])), 2); }
    layFoot(S, sd);
  }
  return S;
}
// one foot in its own frame: ankle at the origin, tarsus down -Y, toes forward -Z. Morph: clenched to grasping
function layFoot(S, sd) {
  const part = sd > 0 ? 1 : 2; const sweep = (path, rad, seg) => { const rows = []; let u = null; for (let i = 0; i < path.length; i++) { const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])); if (!u) u = norm(cross(Math.abs(t[0]) > .8 ? [0, 0, 1] : [1, 0, 0], t)); else u = norm(sub(u, t.map((x) => x * dot(u, t)))); const v = cross(t, u), ring = []; for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832; ring.push(add(add(path[i], u, rad[i] * Math.cos(a)), v, rad[i] * Math.sin(a))); } rows.push(ring); } return rows; };
  const Y = COL.yellow, tn = 9; { const P = [], r = []; for (let i = 0; i <= tn; i++) { const t = i / tn; P.push([0, .6 - 4.7 * t, .10 * Math.sin(t * 3)]); r.push(lerp(.46, .34, smooth(0, .4, t)) + .10 * smooth(.8, 1, t)); } S.grid(sweep(P, r, 10), Y, 2, part); }
  const toes = [[0, 4.5, 1.6, 4], [27, 3.5, 1.25, 4], [-34, 3.1, 1.8, 3], [184, 2.2, 1.9, 2]];
  for (const [az, L, tal, nj] of toes) { const build = (curl) => { const a = az * D2R * sd, h = [Math.sin(a), 0, -Math.cos(a)]; let ang = lerp(-.10, .25, curl), p = add([0, -3.95, 0], h, .1); const P = [p], r = [.36], steps = nj * 4; for (let i = 0; i < steps; i++) { if (i % 4 === 0 && i > 0) ang += lerp(.16, 1.02, curl) * .55; ang += lerp(.16, 1.02, curl) * .45 / 4; const d = [h[0] * Math.cos(ang), -Math.sin(ang), h[2] * Math.cos(ang)]; p = add(p, d, L / steps); P.push(p); const f = (i % 4 + 1) / 4; r.push(lerp(.35, .22, (i + 1) / steps) * (1 + .16 * Math.sin(f * Math.PI))); }
      const T = [p], tr = [.17]; for (let i = 1; i <= 8; i++) { ang += lerp(.13, .17, curl); const d = [h[0] * Math.cos(ang), -Math.sin(ang), h[2] * Math.cos(ang)]; p = add(p, d, tal / 8); T.push(p); tr.push(.165 * Math.pow(1 - i / 8, .8) + .004); } return [sweep(P, r, 10), sweep(T, tr, 8)]; };
    const A = build(1), B = build(0); S.grid(A[0], (p, t) => mix3(Y, [.62, .30, .02], .3 * Math.sin(t * 40) ** 2), 2, part, B[0]); S.grid(A[1], [.012, .012, .014], 3, part, B[1]); }
}
