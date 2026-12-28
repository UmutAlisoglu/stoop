import { rng, clamp, smooth, lerp } from '../engine/core.js';
import { D2R, COL, KIND, Feathers, curveOf, through, env, envN, surf, nrm, add, norm, mix3, sub } from './falcon-body.js';
// Flight feathers, coverts, scapulars and tail. Everything is solved in right-wing space (cm) and mirrored for the left.

// ------------------------------------------------ the 28 remiges of one wing: tertials 0-3, S14…S1 4-17, P1…P10 18-27
export const NQ = 28; const PRI = [14.2, 15.0, 16.1, 17.5, 19.4, 21.7, 24.2, 26.4, 27.6, 25.6];
const LQ = [8.6, 10.2, 11.4, 12.0, ...Array.from({ length: 14 }, (_, i) => lerp(12.4, 13.4, i / 13)), ...PRI];
const WQ = [1.55, 1.65, 1.75, 1.8, ...Array.from({ length: 14 }, (_, i) => lerp(1.8, 1.75, i / 13)), 1.75, 1.75, 1.75, 1.75, 1.74, 1.72, 1.68, 1.62, 1.50, 1.18];
const isP = (q) => q >= 17.5;
// folded placement on the teardrop envelope (degrees off the dorsal midline, z, height)
const lin = (a, i) => { i = clamp(i, 0, a.length - 1); const k = Math.min(Math.floor(i), a.length - 2); return lerp(a[k], a[k + 1], i - k); };
const FR = [], FT = []; for (let q = 0; q < NQ; q++) {
  if (q < 4) { const t = q / 3; FR.push([lerp(28, 40, t), lerp(-2.2, .8, t), lerp(.10, .02, t)]); FT.push([lerp(8, 13, t), FR[q][1] + LQ[q] * .985, lerp(.16, .12, t)]); }
  else if (q < 18) { const t = (q - 4) / 13; FR.push([lerp(44, 78, t), lerp(1.4, -5.8, t), lerp(0, -.18, t)]); FT.push([lerp(11, 36, Math.pow(t, .9)), FR[q][1] + LQ[q] * .985, lerp(.12, .0, t)]); }
  else { const t = (q - 18) / 9; FR.push([lerp(80, 94, t), lerp(-5.8, -1.2, t), lerp(-.20, -.45, t)]); FT.push([lerp(9, 30, t), FR[q][1] + LQ[q] * .985, lerp(.14, .06, t)]); } }
// leading edge when folded: over the shoulder to the wrist, then along the hand
const FL = []; for (let q = 0; q < NQ; q++) FL.push(q < 18 ? [lerp(24, 86, q / 17.5), lerp(-6.6, -8.1, Math.sin(q / 17.5 * 1.57)), 0] : [lerp(88, 106, (q - 18) / 9), lerp(-7.9, -1.6, (q - 18) / 9), -.2]);
const at3 = (A, q) => { q = clamp(q, 0, NQ - 1); const i = Math.min(Math.floor(q), NQ - 2); return mix3(A[i], A[i + 1], q - i); };
const foldPt = (a) => env(a[1], a[0] * D2R, a[2]);
function foldCurve(a, b, w, cam, roll, out = 0) { const P0 = foldPt(a), P2 = foldPt(b), M = foldPt([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + out]); return curveOf(P0, through(P0, M, P2), P2, envN(a[1], a[0] * D2R), envN(Math.min(b[1], 26), b[0] * D2R), w, cam, roll); }

// ------------------------------------------------ skeletal key poses: bone directions, feather directions at elbow / wrist / hand tip, wing-surface normals there
const K = (...v) => { const o = new Float64Array(27); v.forEach((x, i) => { const n = norm(x); o[i * 3] = n[0]; o[i * 3 + 1] = n[1]; o[i * 3 + 2] = n[2]; }); return o; };
export const POSE = {
  fold: K([.24, -.16, .95], [.10, -.02, -.99], [.02, -.10, .99], [-.14, .02, .98], [-.06, -.02, .99], [-.03, -.04, .99], [.55, .83, 0], [.92, .38, 0], [.99, .1, 0]),
  half: K([.60, .16, .78], [.60, .16, -.78], [.56, -.02, .83], [-.02, -.08, 1], [.16, -.04, .98], [.50, -.06, .86], [-.22, .97, .06], [-.10, .98, .06], [.12, .98, .02]),
  // tipping over into the stoop: arms drooped, wrists forward, hands already trailing along the body
  tip: K([.58, -.24, .78], [.52, -.14, -.84], [.34, -.06, .94], [-.03, -.03, 1], [.07, -.03, 1], [.26, -.06, .96], [.30, .95, .05], [.36, .93, .05], [.46, .89, .04]),
  full: K([.76, .46, .46], [.84, .34, -.42], [.90, .36, -.25], [.04, -.24, .97], [.36, -.10, .93], [.93, .26, -.26], [-.42, .88, .23], [-.36, .92, .16], [-.34, .92, .18]),
  glide: K([.86, .20, .47], [.90, .09, -.42], [.97, .0, .22], [.02, -.11, .99], [.27, -.05, .96], [.90, .02, .43], [-.18, .98, .10], [-.10, .99, .06], [-.02, 1, .02]),
};
const nl = (o, a, b, t) => { for (let i = 0; i < 27; i += 3) { const x = lerp(a[i], b[i], t), y = lerp(a[i + 1], b[i + 1], t), z = lerp(a[i + 2], b[i + 2], t), l = 1 / Math.hypot(x, y, z); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; } return o; };
const rotZ = (o, i, b) => { const c = Math.cos(b), s = Math.sin(b), x = o[i], y = o[i + 1]; o[i] = x * c - y * s; o[i + 1] = x * s + y * c; };
const V = new Float64Array(27), V2 = new Float64Array(27);
const QS = 17, QF = new Float64Array(NQ * QS); // root3 dir3 nrm3 lead3 thickness bend sweep …
const slerpTo = (o, k, a, i, j, t) => { const ax = a[i], ay = a[i + 1], az = a[i + 2], bx = a[j], by = a[j + 1], bz = a[j + 2]; const d = clamp(ax * bx + ay * by + az * bz, -1, 1), th = Math.acos(d); let u = 1 - t, v = t; if (th > 1e-3) { const s = Math.sin(th); u = Math.sin((1 - t) * th) / s; v = Math.sin(t * th) / s; } o[k] = ax * u + bx * v; o[k + 1] = ay * u + by * v; o[k + 2] = az * u + bz * v; };
const S0 = [4.2, 1.9, -5.0], BONE = [7.4, 9.0, 6.8];
export const tailPivot = [0, .42, 9.4];

// the shot's controls for one wing, turned into 9 directions. c: { o: opening 0..1, g: glide blend, b1,b2,b3: stroke angles, fold2 }
export function wingV(c, V) {
  if (c.o < .45 || c.tip) nl(V, POSE.fold, c.tip ? POSE.tip : POSE.half, clamp(c.o / .45)); else nl(V, POSE.half, POSE.full, (c.o - .45) / .55); if (c.g > 0) { nl(V2, V, POSE.glide, c.g); V.set(V2); }
  if (c.fold2) { nl(V2, V, POSE.half, c.fold2); V.set(V2); }
  for (const i of [0, 9, 18]) rotZ(V, i, c.b1); for (const i of [3, 12, 21]) rotZ(V, i, c.b2); for (const i of [6, 15, 24]) rotZ(V, i, c.b3); return V;
}
// place the 28 quills. The live bird brings its own directions in c.V, plus load and alula
const E = [0, 0, 0], W = [0, 0, 0], H = [0, 0, 0];
function solve(c) {
  if (c.V) V.set(c.V); else wingV(c, V);
  const S = S0; for (let i = 0; i < 3; i++) { E[i] = S[i] + V[i] * BONE[0]; W[i] = E[i] + V[3 + i] * BONE[1]; H[i] = W[i] + V[6 + i] * BONE[2]; }
  c.S = S; c.E = E; c.W = W; c.H = H;
  for (let q = 0; q < NQ; q++) { const k = q * QS; let A, B, f, L; // f along bone, L along leading edge
    if (q < 4) { A = S; B = E; f = .40 + .165 * q; slerpTo(QF, k + 3, V, 9, 12, q * .012); slerpTo(QF, k + 6, V, 18, 21, 0); }
    else if (q < 18) { A = E; B = W; f = .02 + .94 * (q - 4) / 13; const t = (q - 3.3) / 14.4; slerpTo(QF, k + 3, V, 9, 12, Math.pow(t, 1.25)); slerpTo(QF, k + 6, V, 18, 21, t); }
    else { A = W; B = H; f = .04 + .96 * (q - 18) / 9; const t = (q - 17.7) / 9.3; slerpTo(QF, k + 3, V, 12, 15, Math.pow(t, .92)); slerpTo(QF, k + 6, V, 21, 24, t); }
    const ax = QF[k + 3], ay = QF[k + 4], az = QF[k + 5], nx = QF[k + 6], ny = QF[k + 7], nz = QF[k + 8]; const off = q < 18 ? .5 : .25; // quills leave the trailing side of the bone
    QF[k] = lerp(A[0], B[0], f) + ax * off - nx * .25; QF[k + 1] = lerp(A[1], B[1], f) + ay * off - ny * .25; QF[k + 2] = lerp(A[2], B[2], f) + az * off - nz * .25;
    if (q < 18) { const u = q / 17.5, bow = Math.sin(u * 3.1416) * .35; QF[k + 9] = lerp(S[0] - .5, W[0] + V[3] * .5, u); QF[k + 10] = lerp(S[1] + .1, W[1] + V[4] * .5, u); QF[k + 11] = lerp(S[2] - 1.9, W[2] - .7, u) - bow; }
    else { const u = (q - 17.5) / 9.5, w = .75 * (1 - u * .8); const cx = ny * V[8] - nz * V[7], cy = nz * V[6] - nx * V[8], cz = nx * V[7] - ny * V[6]; /* n x d3: forward */ const s = cz > 0 ? -1 : 1; QF[k + 9] = lerp(W[0] + V[3] * .5, H[0] + V[6] * .6, u) + s * cx * w; QF[k + 10] = lerp(W[1] + V[4] * .5, H[1] + V[7] * .6, u) + s * cy * w; QF[k + 11] = lerp(W[2] - .3, H[2] + V[8] * .6, u) + s * cz * w; }
    QF[k + 12] = q < 18 ? lerp(1.05, .75, q / 18) : lerp(.72, .22, (q - 18) / 9);
    const i = q < 18 ? 0 : (q - 17) / 10, inn = q < 18 ? q / 18 : 1; QF[k + 13] = -.055 + c.load * (.05 * inn + .24 * i * i); QF[k + 14] = .015 + .05 * i;
  }
}
const G = new Float64Array(QS); const fetchQ = (q) => { const i = Math.min(Math.floor(q), NQ - 2), f = q - i, a = i * QS, b = a + QS; for (let k = 0; k < QS; k++) G[k] = QF[a + k] * (1 - f) + QF[b + k] * f; };

// ------------------------------------------------ build the feather list: static look + folded curve + how to pose it when open
export function layWings() {
  const F = new Feathers(), R = rng(913), J = (s) => (R() - .5) * 2 * s, REC = []; const tint = (c, s = .11) => { const k = 1 + J(s), b = J(.03); return [c[0] * k * (1 + b), c[1] * k, c[2] * k * (1 - b)]; };
  const put = (rec, fold, a, b, c, d) => { for (const sd of [1, -1]) { const f = fold.slice(); if (sd < 0) for (const i of [0, 4, 8, 12, 16]) f[i] = -f[i]; const cr = rec.t === 'q' ? sd * .07 : 0; const id = F.push(f, [a[0], a[1], R(), rec.under ? sd : -sd], [...tint(b), b[3]], c, [d[0] * (.8 + .4 * R()), R(), d[2], d[3]]); REC.push({ ...rec, sd, id, fold: Float64Array.from(fold, (x, i) => (i === 9 ? x + cr : i === 5 ? x + cr * .5 : x)), h: [R(), R(), R()] }); } };
  // remiges
  for (let q = 0; q < NQ; q++) { const p = q - 18; const pr = p >= 0; const layer = pr ? (p >= 6 ? 0 : 1) : q < 4 ? 10 : 2; const fold = foldCurve(FR[q], FT[q], WQ[q], pr ? .10 : .13, pr ? .10 : .06);
    put({ t: 'q', q, L: LQ[q], w: WQ[q] }, fold, [layer, pr ? KIND.primary : KIND.secondary], [...(pr ? mix3(COL.slateD, COL.prim, .5 + .5 * p / 9) : mix3(COL.slate, COL.slateD, q / 17 * .75)), pr ? 11 : 6], [...(pr ? COL.primIn : COL.black), pr ? .55 : .7], [pr ? .10 + .02 * p : .07, 0, .55, pr ? .85 : .6]); }
  // covert rows. x: 0 leading edge … 1 quills
  const covert = (q, x, L, w, up, lift, look, extra = {}) => { const r = at3(FR, q), e = at3(FT, q), l = at3(FL, q); const z0 = lerp(l[1], r[1], x), p0 = lerp(l[0], r[0], x); const sl = lerp((r[0] - l[0]) / Math.max(1.2, r[1] - l[1]) * .6, (e[0] - r[0]) / (e[1] - r[1]), smooth(.2, 1, x)); const L2 = L * .97, p1 = p0 + sl * L2; const hb = lerp(l[2], r[2], x) + .22 + (up ? 0 : -.9); const fold = foldCurve([p0, z0, hb], [p1, z0 + L2, hb + (up ? lift : .05)], w, look.cam ?? .16, 0, .05); put({ t: 'c', q, x, L, w, up: up ? 1 : -1, lift, under: !up, ...extra }, fold, [look.layer, look.kind], look.col, look.mark, [look.fl ?? .035, 0, look.ao ?? .48, .25]); };
  const slate = (k) => mix3(COL.slateD, COL.slateL, k);
  for (let q = 0; q < NQ; q++) { const pr = q > 17; // greater coverts, one to each remex
    covert(q, .97, pr ? LQ[q] * .33 : LQ[q] * .42, pr ? .82 : 1.12, true, pr ? .10 : .16, { layer: R() < .4 ? 5 : 4, kind: KIND.back, col: [...slate(pr ? .12 : .36 + J(.06)), pr ? 3 : 4], mark: [...COL.black, .7], fl: .045 });
    covert(q, .95, pr ? LQ[q] * .30 : LQ[q] * .42, pr ? .85 : 1.15, false, .05, { layer: 6, kind: KIND.under, col: [...mix3(COL.primIn, COL.white, pr ? .05 : .2), 5], mark: [...COL.prim, .85], fl: .05 }); }
  for (let q = .2; q < 26; q += .82) covert(q + J(.12), .74 + J(.03), q > 17 ? 3.4 : 3.7, .92, true, .34, { layer: R() < .3 ? 5 : 4, kind: KIND.back, col: [...slate(q > 17 ? .2 : .34 + J(.08)), 3], mark: [...COL.black, .65] });
  for (let q = .2; q < 26; q += .9) covert(q + J(.1), .74, 3.6, .92, false, .05, { layer: 6, kind: KIND.under, col: [...mix3(mix3(COL.white, COL.primIn, .35), [.165, .150, .132], smooth(13, 18, q)), 3], mark: [...COL.bark, .9] });
  const rows = [.0, .055, .125, .205, .30, .40, .51, .625]; rows.forEach((x, r) => { const st = lerp(.44, .72, clamp(r / 6)); let nth = 0; for (let q = (r & 1) * st * .5; q < 27; q += st * (q > 17.5 ? 1.05 : 1)) { nth++; if (q > 18 && r % 2 && q > 22) continue; const L = lerp(1.15, 2.7, clamp(r / 6)) * (1 + J(.08)), w = lerp(.38, .74, clamp(r / 6)); covert(clamp(q + J(.12), 0, 27), Math.max(0, x + J(.02)), L, w, true, lerp(.03, .24, clamp((r - 1) / 5)), { layer: R() < .3 ? 5 : 4, kind: KIND.back, col: [...slate(.16 + .12 * R() + .06 * r / 7), 2], mark: [...COL.black, .6], cam: .2 }, { thin: r < 6 && nth % 2 === 0 }); } });
  [.01, .10, .22, .36, .50, .62].forEach((x, r) => { for (let q = (r & 1) * .4; q < 26.5; q += .82) covert(clamp(q + J(.12), 0, 27), x + J(.012), 2.5, lerp(.74, .56, smooth(14, 18, q)), false, .05, { layer: R() < .5 ? 6 : 7, kind: KIND.under, col: [...mix3(mix3(COL.white, COL.primIn, .30), [.165, .150, .132], smooth(13, 18, q)), lerp(2, 3.4, smooth(14, 18, q))], mark: [...COL.bark, .8], cam: .2 }); });
  // feathered shank: barred white 'trousers' running from the flank to the ankle
  for (let i = 0; i < 78; i++) { const s = Math.pow((i + .5) / 78, .85), th = i * 2.39996; put({ t: 'l', s, th, L: lerp(2.7, 1.25, s) * (1 + J(.12)), w: lerp(.86, .40, s), under: true }, new Array(20).fill(0), [i % 2 ? 6 : 7, KIND.breast], [...mix3(COL.white, COL.cream, .5 * R()), 3], [...COL.bark, .60 + J(.12)], [.05, 0, .74, .2]); }
  // alula: four stiff quills on the thumb
  for (let i = 0; i < 4; i++) { const L = [6.0, 5.1, 4.2, 3.2][i]; const fold = foldCurve([90 - i * 2.2, -7.6 - i * .1, .12 + i * .05], [92 - i * 3.0, -7.6 + L, .30 + i * .05], .62, .12, .1); put({ t: 'a', i, L, w: .62 }, fold, [1, KIND.primary], [...COL.slateD, 6], [...COL.primIn, .4], [.05, 0, .7, .6]); }
  // scapulars: three ranks drape from the shoulder over the wing root
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const t = (i + (r & 1) * .5) / 9; const ph = lerp(13, 45, r / 3) + J(2), z0 = lerp(-7.0, lerp(2.6, 1.8, r / 3), t) + J(.35), L = lerp(2.6, lerp(4.6, 6.8, r / 3), Math.sin(t * 1.9 + .2)) * (1 + J(.09)), w = lerp(.80, 1.2, t); const h = lerp(.05, .16, r / 3); const fold = foldCurve([ph, z0, h], [ph - L * lerp(.5, 1.9, r / 3), z0 + L * .98, h + .10], w, .2, 0, .03);
    put({ t: 's', r, z0, tt: t, L, w, ph }, fold, [i % 3 ? 10 : 4, KIND.back], [...slate(.26 + .10 * R()), 4], [...COL.black, .72], [.05, 0, .42, .2]); }
  // axillaries: long barred feathers filling the armpit
  for (let i = 0; i < 7; i++) { const z0 = -3.2 + i * .85; put({ t: 'x', z0, L: 6.2 - i * .3, w: 1.0, under: true }, foldCurve([100, z0, -1.2], [98, z0 + 4, -1.2], 1.0, .15, 0), [6, KIND.under], [...COL.white, 5], [...COL.bark, .95], [.05, 0, .5, .3]); }
  // tail: six pairs, central pair on top. Coverts above and below
  for (let i = 0; i < 6; i++) { const L = 17.3 - i * .16 - (i === 5 ? .3 : 0); const d = (sd) => 0; put({ t: 't', i, L, w: 1.42 - i * .03 }, new Array(20).fill(0), [3, KIND.tail], [.064, .078, .098, 9], [...COL.black, .9], [.07, 0, .6, .8]); }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const u = (i + .5 * (r & 1) + .25) / 5.6; const L = [4.0, 4.6, 5.2, 5.8][r]; put({ t: 'u', u, z0: [5.0, 6.6, 8.0, 9.2][r] + J(.3), L: L * (1 + J(.12)) * (1.22 - .34 * u), w: 1.0, up: 1, r }, new Array(20).fill(0), [4, KIND.back], [...COL.rump, 5], [...mix3(COL.black, COL.slateD, .3), .8], [.05, 0, .5, .2]); put({ t: 'u', u, z0: [6.2, 7.6, 8.8, 9.8][r], L: L * 1.12 * (1 + J(.08)), w: 1.1, up: -1, r, under: true }, new Array(20).fill(0), [6, KIND.under], [...COL.white, 4], [...COL.bark, .85], [.05, 0, .5, .3]); }
  return { F, REC };
}

// ------------------------------------------------ pose every record at one instant. ctl: { R, L: wing controls, tail:{pitch,twist,spread,bend}, tips:{…}, k }
const c0 = new Float64Array(20);
export function poseWings(REC, ctl, out, off, stride) {
  const put = (id, c, sd) => { const o = id * stride + off; for (let i = 0; i < 20; i++) out[o + i] = c[i]; if (sd < 0) { out[o] = -out[o]; out[o + 4] = -out[o + 4]; out[o + 8] = -out[o + 8]; out[o + 12] = -out[o + 12]; out[o + 16] = -out[o + 16]; } };
  for (const sd of [1, -1]) {
    const c = sd > 0 ? ctl.R : ctl.L, k = c.k, k1 = 1 - k; solve(c);
    for (const r of REC) { if (r.sd !== sd) continue; const f = r.fold; let px, py, pz, qx, qy, qz, tx, ty, tz, n0x, n0y, n0z, n1x, n1y, n1z, w = r.thin ? r.w * Math.min(1, k * 2) : r.w, cam = f[7], roll = f[11];
      if (r.t === 'q') { const a = r.q * QS, L = r.L; px = QF[a]; py = QF[a + 1]; pz = QF[a + 2]; const ax = QF[a + 3], ay = QF[a + 4], az = QF[a + 5], nx = QF[a + 6], ny = QF[a + 7], nz = QF[a + 8], bd = QF[a + 13] * L, sw = QF[a + 14] * L; const cx = ay * nz - az * ny, cy = az * nx - ax * nz, cz = ax * ny - ay * nx; const st = .006 * (NQ - r.q);
        px += nx * st; py += ny * st; pz += nz * st; qx = px + ax * L * .5; qy = py + ay * L * .5; qz = pz + az * L * .5; tx = px + ax * L + nx * bd + cx * sw; ty = py + ay * L + ny * bd + cy * sw; tz = pz + az * L + nz * bd + cz * sw; n0x = nx; n0y = ny; n0z = nz; const bb = 2 * bd / L; n1x = nx - ax * bb; n1y = ny - ay * bb; n1z = nz - az * bb; roll = f[11] * (1 + k); }
      else if (r.t === 'c') { fetchQ(r.q); const L = r.L, s = r.up, x = r.x; const Cx = G[0] - G[9], Cy = G[1] - G[10], Cz = G[2] - G[11], cl = Math.hypot(Cx, Cy, Cz) || 1; let nx = G[6], ny = G[7], nz = G[8]; const xs = Math.max(x, .03), rt = Math.sqrt(xs); const th = G[12] * (s > 0 ? 1 : .45), b = th * 2.6 * rt * (1 - x), db = th * 2.6 * (.5 / rt * (1 - x) - rt) / cl;
        const m = smooth(.15, .95, x); let dx = lerp(Cx / cl, G[3], m), dy = lerp(Cy / cl, G[4], m), dz = lerp(Cz / cl, G[5], m); const dl = 1 / Math.hypot(dx, dy, dz); dx *= dl; dy *= dl; dz *= dl; const h0 = .06 + (x > .9 ? .12 : 0) * (s > 0 ? 1 : 1);
        px = G[9] + Cx * x + nx * s * (b + h0); py = G[10] + Cy * x + ny * s * (b + h0); pz = G[11] + Cz * x + nz * s * (b + h0);
        // the feather lies along the falling surface behind its root
        const sl = clamp(db, -.75, 1.1) * .55; const x2 = Math.min(1, x + L / cl * m * .0 + L / cl), b2 = th * 2.6 * Math.sqrt(Math.max(x2, .03)) * (1 - x2); const rise = (b2 - b) + r.lift + G[13] * L * L * .02; 
        qx = px + dx * L * .5 + nx * s * (rise * .5 + Math.abs(sl) * L * .10); qy = py + dy * L * .5 + ny * s * (rise * .5 + Math.abs(sl) * L * .10); qz = pz + dz * L * .5 + nz * s * (rise * .5 + Math.abs(sl) * L * .10); tx = px + dx * L + nx * s * rise; ty = py + dy * L + ny * s * rise; tz = pz + dz * L + nz * s * rise;
        n0x = nx * s - dx * sl; n0y = ny * s - dy * sl; n0z = nz * s - dz * sl; n1x = nx * s - dx * rise / L; n1y = ny * s - dy * rise / L; n1z = nz * s - dz * rise / L; }
      else if (r.t === 'a') { const L = r.L, up = c.alula, u = r.i; const a = 18 * QS; const nx = QF[a + 6], ny = QF[a + 7], nz = QF[a + 8]; let dx = lerp(V[15], V[6], .55) , dy = lerp(V[16], V[7], .55), dz = lerp(V[17], V[8], .55) - up * (.10 + .05 * u) + .12 * (1 - up); dx += nx * up * .16; dy += ny * up * .16; dz += nz * up * .16; const l = 1 / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l; px = c.W[0] + V[6] * .5 + nx * (.16 + .07 * u); py = c.W[1] + V[7] * .5 + ny * (.16 + .07 * u); pz = c.W[2] + V[8] * .5 - .50 + u * .10 + nz * .16; qx = px + dx * L * .5; qy = py + dy * L * .5; qz = pz + dz * L * .5; tx = px + dx * L - nx * L * .03 * up; ty = py + dy * L - ny * L * .03 * up; tz = pz + dz * L; n0x = n1x = nx; n0y = n1y = ny; n0z = n1z = nz; }
      else if (r.t === 's') { const L = r.L, ph = (30 + r.r * 9.5) * D2R, B = r.B || (r.B = surf(r.z0, ph)), BN = r.BN || (r.BN = nrm(r.z0, ph)); const e = r.r / 3, reach = e * (1.2 + 2.2 * r.tt); px = B[0] + BN[0] * .35 + V[0] * reach; py = B[1] + BN[1] * .35 + V[1] * reach + .15; pz = B[2] + V[2] * reach * .6; let dx = lerp(.03, V[9] + .10, e), dy = lerp(-.05, V[10], e), dz = lerp(1, V[11], e); const l = 1 / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l; const nx = lerp(BN[0], V[18], .35 + .4 * e), ny = lerp(BN[1], V[19], .35 + .4 * e), nz = lerp(BN[2], V[20], .35 + .4 * e); tx = px + dx * L + nx * .22; ty = py + dy * L + ny * .22; tz = pz + dz * L; qx = (px + tx) / 2 + nx * .10; qy = (py + ty) / 2 + ny * .10; qz = (pz + tz) / 2; n0x = n1x = nx; n0y = n1y = ny; n0z = n1z = nz; }
      else if (r.t === 'x') { const L = r.L; const t = (r.z0 + 3.2) / 5.1; px = 4.6 + V[0] * (1.2 + 3 * t); py = .2 + V[1] * (1 + 3 * t); pz = r.z0 + 1.2; const dx = V[9], dy = V[10] - .04, dz = V[11]; tx = px + dx * L; ty = py + dy * L; tz = pz + dz * L; qx = (px + tx) / 2; qy = (py + ty) / 2 - .1; qz = (pz + tz) / 2; n0x = n1x = -V[18]; n0y = n1y = -V[19]; n0z = n1z = -V[20]; }
      else continue;
      c0[0] = f[0] * k1 + px * k; c0[1] = f[1] * k1 + py * k; c0[2] = f[2] * k1 + pz * k; c0[3] = w; c0[4] = f[4] * k1 + qx * k; c0[5] = f[5] * k1 + qy * k; c0[6] = f[6] * k1 + qz * k; c0[7] = cam; c0[8] = f[8] * k1 + tx * k; c0[9] = f[9] * k1 + ty * k; c0[10] = f[10] * k1 + tz * k; c0[11] = roll;
      c0[12] = f[12] * k1 + n0x * k; c0[13] = f[13] * k1 + n0y * k; c0[14] = f[14] * k1 + n0z * k; c0[16] = f[16] * k1 + n1x * k; c0[17] = f[17] * k1 + n1y * k; c0[18] = f[18] * k1 + n1z * k; c0[15] = c0[19] = 0;
      // stoop trim: the long quills flex and splay by millimetres in the slipstream
      if (r.t === 'q' && k1 > .02) { const tw = ctl.tips(sd, r.q), d2 = Math.max(0, (c0[10] - 2) / 23), dd = d2 * d2 * k1; c0[8] += tw[0] * dd; c0[9] += tw[1] * dd; const d1 = Math.max(0, (c0[6] - 2) / 23); c0[4] += tw[0] * d1 * d1 * k1; c0[5] += tw[1] * d1 * d1 * k1; }
      put(r.id, c0, sd);
    }
  }
  // shanks follow the feet
  for (const r of REC) if (r.t === 'l') { const sd = r.sd, A = ctl.ankles ? ctl.ankles[sd > 0 ? 0 : 1] : ctl.ankle, ax = A[0], ay = A[1], az = A[2], hx = 2.5, hy = -2.3, hz = 1.0; let dx = ax - hx, dy = ay - hy, dz = az - hz; const D = Math.hypot(dx, dy, dz); dx /= D; dy /= D; dz /= D; const s = r.s, fl = ctl.fluff || 0, rad = lerp(1.62, .40, Math.pow(s, .8)) * (1 + fl * (.80 - .45 * s)); /* a sitting falcon wears loose trousers */ const ul = Math.hypot(dy, dz), uy = -dz / ul, uz = dy / ul, vx = dy * uz - dz * uy, vy = -dx * uz, vz = dx * uy, c = Math.cos(r.th), sn = Math.sin(r.th); const nx = c * 1 * ul + sn * 0, ny = sn * uy - c * dx * dy / ul, nz = sn * uz - c * dx * dz / ul; const x = hx + dx * D * s, y = hy + dy * D * s, z = hz + dz * D * s, L = r.L * (1 + .35 * fl); c0[0] = x + nx * rad; c0[1] = y + ny * rad; c0[2] = z + nz * rad; c0[3] = r.w * (1 + .7 * fl); c0[8] = c0[0] + dx * L - nx * .10; c0[9] = c0[1] + dy * L - ny * .10; c0[10] = c0[2] + dz * L - nz * .10; c0[4] = (c0[0] + c0[8]) / 2 + nx * .12; c0[5] = (c0[1] + c0[9]) / 2 + ny * .12; c0[6] = (c0[2] + c0[10]) / 2 + nz * .12; c0[7] = .2; c0[11] = 0; c0[12] = c0[16] = nx; c0[13] = c0[17] = ny; c0[14] = c0[18] = nz; put(r.id, c0, sd); }
  // tail and its coverts
  const T = ctl.tail, cp = Math.cos(T.pitch), sp = Math.sin(T.pitch), ct = Math.cos(T.twist), st = Math.sin(T.twist), pv = tailPivot;
  const rot = (x, y, z, i, w = 1) => { const c = w === 1 ? cp : Math.cos(T.pitch * w), s = w === 1 ? sp : Math.sin(T.pitch * w); const y1 = y * c - z * s, z1 = y * s + z * c; const c2 = w === 1 ? ct : Math.cos(T.twist * w), s2 = w === 1 ? st : Math.sin(T.twist * w); c0[i] = x * c2 - y1 * s2; c0[i + 1] = x * s2 + y1 * c2; c0[i + 2] = z1; };
  const mv = (i) => { c0[i] += pv[0]; c0[i + 1] += pv[1]; c0[i + 2] += pv[2]; };
  for (const r of REC) { const sd = r.sd; if (r.t === 't') { const a = (.35 + r.i) / 5.35 * T.spread + T.trim(sd, r.i), s = Math.sin(a), c = Math.cos(a), L = r.L, y = .10 - r.i * .055, x = .12 + r.i * lerp(.075, .16, clamp(T.spread * 2)), dr = T.droop * s * L; rot(x, y, 0, 0); rot(x + s * L * .5, y + T.bend * L * .10 - dr * .3, c * L * .5, 4); rot(x + s * L, y + T.bend * L * .4 - dr, c * L, 8); mv(0); mv(4); mv(8); const nx = .10 + T.droop * .9 * s + .10 * r.i * .2; rot(nx, 1, 0, 12); rot(nx, 1, -T.bend * .5 * c, 16); c0[3] = r.w; c0[7] = .10; c0[11] = .05; put(r.id, c0, sd); }
    else if (r.t === 'u') { const ph = (r.up > 0 ? r.u * 92 : 180 - r.u * 78) * D2R, B = r.B || (r.B = surf(r.z0, ph)), BN = r.BN || (r.BN = nrm(r.z0, ph)); const L = r.L, sg = r.u * T.spread * .55; const y0 = B[1] - pv[1] + BN[1] * .1, z0 = B[2] - pv[2], x0 = B[0] + BN[0] * .1; rot(x0, y0, z0, 0, .35); const ty = r.up > 0 ? .40 + .07 * (3 - r.r) - r.u * .40 : -.50 - .1 * (3 - r.r) + r.u * .25; rot(x0 * .75 + Math.sin(sg) * L, ty, z0 + Math.cos(sg) * L, 8, .85); rot(x0 * .9 + Math.sin(sg) * L * .45, lerp(y0, ty, .42) + r.up * .12, z0 + L * .5, 4, .55); mv(0); mv(4); mv(8); rot(BN[0], BN[1], BN[2] * .3, 12, .4); rot(BN[0] * .8, r.up, 0, 16, .85); c0[3] = r.w; c0[7] = .16; c0[11] = 0; put(r.id, c0, sd); } }
}
