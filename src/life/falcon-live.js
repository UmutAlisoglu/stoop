import * as THREE from 'three';
import { clamp, smooth, lerp } from '../engine/core.js';
import { noise } from '../shot/timeline.js';
import { POSE, wingV } from './falcon-wing.js';
// The living falcon: turns the flight state S (see ARCHITECTURE.md) into the same control record the shot's timeline produces.
// Everything the bird does passes through springs, so it lags, overshoots and settles like something with weight.
// The springs are solved exactly for any time step; nothing here depends on the frame rate and nothing allocates per frame.
//
// Rotations of a wing, right-hand side: stroke +up, sweep +forward, twist +nose up. Angles in radians, lengths of the bird in cm.

// ------------------------------------------------ springs: f in Hz, z damping (1 critical, below 1 overshoots)
const SPR = {
  open: [3.3, .66], fl: [3.0, .62], perch: [1.9, .85], amp: [3.2, .92], rate: [2.4, 1], slow: [1.6, 1], steer: [6, .8], bank: [4, .9], pull: [5, .62], wr: [9, .9], wp: [9, .9], wy: [9, .9],
  inR: [4.2, .66], inL: [4.2, .66], bR: [3.4, .5], bL: [3.4, .5], loadR: [6.5, .42], loadL: [6.5, .42], twR: [5, .6], twL: [5, .6], alula: [5, .6], spread: [3.0, .58], tpitch: [3.3, .5], ttwist: [3.6, .5], bend: [4.5, .45],
  legs: [2.3, .72], pitch: [2.5, .62], kroll: [4.2, .34], kyaw: [3.2, .4], kpitch: [3.6, .4], neck: [2.2, .9], ex: [7.5, .85], ey: [7.5, .85], ez: [6, .8], wind: [5, .8], stun: [6, .9], reach: [2.5, .8],
};
const NAME = Object.keys(SPR), NS = NAME.length, I = Object.fromEntries(NAME.map((n, i) => [n, i]));
class Springs {
  constructor() { this.x = new Float64Array(NS); this.v = new Float64Array(NS); this.T = new Float64Array(NS); this.c = new Float64Array(NS * 4); this.h = -1; }
  prepare(h) { if (Math.abs(h - this.h) < 1e-9) return; this.h = h; for (let i = 0; i < NS; i++) { const [f, z0] = SPR[NAME[i]], z = Math.min(z0, .999), w = 6.283185307 * f, a = z * w, d = w * Math.sqrt(1 - z * z), E = Math.exp(-a * h), C = Math.cos(d * h), s = Math.sin(d * h) / d, k = i * 4; this.c[k] = E * (C + a * s); this.c[k + 1] = E * s; this.c[k + 2] = -E * w * w * s; this.c[k + 3] = E * (C - a * s); } }
  step() { const { x, v, T, c } = this; for (let i = 0, k = 0; i < NS; i++, k += 4) { const y = x[i] - T[i], u = v[i]; x[i] = T[i] + c[k] * y + c[k + 1] * u; v[i] = c[k + 2] * y + c[k + 3] * u; } }
  settle() { this.x.set(this.T); this.v.fill(0); }
}

// ------------------------------------------------ the pose as one flat list of numbers, so two of them can be blended for the moments in between
const WING = 30; // k, load, alula, 27 directions
export const P = { p: 0, body: 3, head: 7, neck: 11, off: 12, wind: 15, tuck: 16, o: 17, spread: 18, tpitch: 19, ttwist: 20, bend: 21, droop: 22, fill: 23, glow: 24, back: 25, v: 26, t: 27, roll: 28, footR: 29, footL: 37, wR: 45, wL: 75, fluff: 105, n: 106 }; // foot: ankle 3, quaternion 4, curl
export function blend(A, B, k, o) { for (let i = 0; i < P.n; i++) o[i] = A[i] + (B[i] - A[i]) * k; for (const q of QUATS) unit4(o, q); for (const w of WINGS) for (let i = w + 3; i < w + WING; i += 3) unit3(o, i); return o; }
const QUATS = [P.body, P.head, P.footR + 3, P.footL + 3], WINGS = [P.wR, P.wL];
const unit3 = (o, i) => { const l = 1 / (Math.sqrt(o[i] * o[i] + o[i + 1] * o[i + 1] + o[i + 2] * o[i + 2]) || 1); o[i] *= l; o[i + 1] *= l; o[i + 2] *= l; };
const unit4 = (o, i) => { const l = 1 / (Math.sqrt(o[i] * o[i] + o[i + 1] * o[i + 1] + o[i + 2] * o[i + 2] + o[i + 3] * o[i + 3]) || 1); o[i] *= l; o[i + 1] *= l; o[i + 2] *= l; o[i + 3] *= l; };
const near4 = (o, i, r, j) => { if (o[i] * r[j] + o[i + 1] * r[j + 1] + o[i + 2] * r[j + 2] + o[i + 3] * r[j + 3] < 0) for (let k = 0; k < 4; k++) o[i + k] = -o[i + k]; };
const putQ = (o, i, q) => { o[i] = q.x; o[i + 1] = q.y; o[i + 2] = q.z; o[i + 3] = q.w; };

// the control record the rig reads, filled from a flat pose
export function record() {
  const tip = [0, 0], c = { P: { p: new THREE.Vector3(), body: new THREE.Quaternion(), head: new THREE.Quaternion(), speed: 0 }, neck: 0, off: new THREE.Vector3(), wind: 0, tuck: 0, o: 0, legs: 0, fill: 1, glow: 0, back: 0, t: 0, ankles: [[0, 0, 0], [0, 0, 0]], feet: [new THREE.Quaternion(), new THREE.Quaternion()], curls: [1, 1], fluff: 0,
    R: { V: new Float64Array(27), k: 0, load: 0, alula: 0, o: 0 }, L: { V: new Float64Array(27), k: 0, load: 0, alula: 0, o: 0 }, tail: { spread: 0, pitch: 0, twist: 0, bend: 0, droop: 0, trim: (sd, i) => .006 * noise(c.t * 9, 100 + i + sd * 7) * (1 + 2 * c.o) },
    tips: (sd, q) => { const s = sd > 0 ? 0 : 5, tw = Math.min(1.1, c.P.speed / 88), t = c.t; const a = .20 + .75 * noise(t * 2.3, 61 + s) * .35 + .22 * noise(t * 7.1, 63 + s) + .10 * noise(t * 13, 70 + q + s) - c.roll * sd * .30; tip[0] = a * tw * (.6 + .03 * q); tip[1] = (.12 * noise(t * 3.1, 65 + s) + .10 * noise(t * 11, 90 + q + s)) * tw; return tip; }, roll: 0 };
  return c; }
export function unpack(f, c) {
  c.P.p.fromArray(f, P.p); c.P.body.fromArray(f, P.body); c.P.head.fromArray(f, P.head); c.P.speed = f[P.v]; c.neck = f[P.neck]; c.off.fromArray(f, P.off); c.wind = f[P.wind]; c.tuck = f[P.tuck]; c.o = f[P.o]; c.fill = f[P.fill]; c.glow = f[P.glow]; c.back = f[P.back]; c.t = f[P.t]; c.roll = f[P.roll]; c.fluff = f[P.fluff];
  const T = c.tail; T.spread = f[P.spread]; T.pitch = f[P.tpitch]; T.twist = f[P.ttwist]; T.bend = f[P.bend]; T.droop = f[P.droop];
  for (let s = 0; s < 2; s++) { const b = s ? P.footL : P.footR, w = s ? P.wL : P.wR, W = s ? c.L : c.R, A = c.ankles[s]; A[0] = f[b]; A[1] = f[b + 1]; A[2] = f[b + 2]; c.feet[s].fromArray(f, b + 3); c.curls[s] = f[b + 7]; W.k = f[w]; W.load = f[w + 1]; W.alula = f[w + 2]; for (let i = 0; i < 27; i++) W.V[i] = f[w + 3 + i]; }
  return c; }
// the other way round, for handing over from the shot
const tmpE = new THREE.Euler(), tmpQ = new THREE.Quaternion(), tmpV = new Float64Array(27);
export function legQ(l, sw, sd, q) { tmpE.set(lerp(-1.92, -.28, l) + sw, sd * .10, sd * lerp(.05, .16, l), 'XYZ'); return q.setFromEuler(tmpE); }
function pack(c, f) {
  c.P.p.toArray(f, P.p); putQ(f, P.body, c.P.body); putQ(f, P.head, c.P.head); f[P.neck] = c.neck; f[P.off] = f[P.off + 1] = f[P.off + 2] = 0; f[P.wind] = c.wind; f[P.tuck] = c.tuck; f[P.o] = c.o; f[P.spread] = c.tail.spread; f[P.tpitch] = c.tail.pitch; f[P.ttwist] = c.tail.twist; f[P.bend] = c.tail.bend; f[P.droop] = c.tail.droop; f[P.fill] = c.fill; f[P.glow] = c.glow; f[P.back] = 0; f[P.fluff] = 0; f[P.v] = c.P.speed; f[P.t] = c.t; f[P.roll] = 0;
  for (let s = 0; s < 2; s++) { const b = s ? P.footL : P.footR, w = s ? P.wL : P.wR, W = s ? c.L : c.R; f[b] = c.ankle[0]; f[b + 1] = c.ankle[1]; f[b + 2] = c.ankle[2]; putQ(f, b + 3, legQ(c.legs, 0, s ? -1 : 1, tmpQ)); f[b + 7] = 1 - .6 * c.legs; f[w] = W.k; f[w + 1] = W.load; f[w + 2] = W.alula; wingV(W, tmpV); f.set(tmpV, w + 3); }
  return f; }

// ------------------------------------------------ extra key poses of a wing: 3 bone directions, 3 feather directions, 3 surface normals (right wing)
const K = (...v) => { const o = new Float64Array(27); v.forEach((x, i) => { const l = Math.hypot(...x); for (let k = 0; k < 3; k++) o[i * 3 + k] = x[k] / l; }); return o; };
const LIVE = {
  // the bent wing of the recovery stroke: elbow and wrist close, the hand trails and hangs from the wrist
  up: K([.70, .20, .68], [.80, .20, -.58], [.80, -.26, .54], [-.02, -.10, .99], [.20, -.10, .97], [.70, -.22, .68], [-.20, .97, .10], [-.06, .99, .06], [.26, .95, .08]),
  // level flight: straight arm, pointed hand swept a little
  cruise: K([.85, .19, .49], [.89, .08, -.45], [.96, .01, .28], [.01, -.11, .99], [.24, -.05, .97], [.84, .01, .54], [-.18, .98, .10], [-.09, .99, .05], [-.01, 1, .02]),
};
const turn3 = (o, i, ax, ay, az, c, s) => { const x = o[i], y = o[i + 1], z = o[i + 2], d = (ax * x + ay * y + az * z) * (1 - c); o[i] = x * c + (ay * z - az * y) * s + ax * d; o[i + 1] = y * c + (az * x - ax * z) * s + ay * d; o[i + 2] = z * c + (ax * y - ay * x) * s + az * d; };
const rotZ = (o, i, c, s) => { const x = o[i], y = o[i + 1]; o[i] = x * c - y * s; o[i + 1] = x * s + y * c; }, rotY = (o, i, c, s) => { const x = o[i], z = o[i + 2]; o[i] = x * c + z * s; o[i + 2] = z * c - x * s; };
// w: { o: 0 folded … 1 stretched, fl: brake, flex: recovery bend, draw: pulled in, b1 b2 b3, s1 s3: sweep, t1 t2 t3: twist }
function wingLive(w, V, at) {
  const o = clamp(w.o); let e = smooth(.34, 1, o), f = 1 - smooth(0, .5, o), h = 1 - e - f; const up = clamp(w.flex) * e; e -= up; const dr = clamp(w.draw) * e; e -= dr; h += dr; const fl = clamp(w.fl, 0, 1.08) * e, cr = e - fl, tip = f * w.tip; f -= tip;
  for (let i = 0; i < 27; i++) V[at + i] = POSE.fold[i] * f + POSE.tip[i] * tip + POSE.half[i] * h + POSE.full[i] * fl + LIVE.cruise[i] * cr + LIVE.up[i] * up; for (let i = 0; i < 27; i += 3) unit3(V, at + i);
  for (let j = 0; j < 3; j++) { const d = at + j * 3, a = j === 0 ? w.t1 : j === 1 ? w.t2 : w.t3, c = Math.cos(a), s = Math.sin(a); turn3(V, d + 9, V[d], V[d + 1], V[d + 2], c, s); turn3(V, d + 18, V[d], V[d + 1], V[d + 2], c, s); }
  for (let j = 0; j < 3; j++) { const d = at + j * 3, y = j === 0 ? w.s1 : j === 1 ? (w.s1 + w.s3) / 2 : w.s3, b = j === 0 ? w.b1 : j === 1 ? w.b2 : w.b3; let c = Math.cos(y), s = Math.sin(y); rotY(V, d, c, s); rotY(V, d + 9, c, s); rotY(V, d + 18, c, s); c = Math.cos(b); s = Math.sin(b); rotZ(V, d, c, s); rotZ(V, d + 9, c, s); rotZ(V, d + 18, c, s); }
}

// ------------------------------------------------ flight state, reduced to numbers that can be blended across a frame
const IN = { v: 0, tuck: 1, flare: 2, flap: 3, turn: 4, sb: 5, cb: 6, pull: 7, stun: 8, alt: 9, perch: 10, wr: 11, wp: 12, wy: 13, y: 14 }, NI = 15;
const AX = ['x', 'y', 'z'], H = 1 / 240, TAU = Math.PI * 2;
const hash = (n) => { const x = Math.sin(n * 91.7 + 4.1) * 4375.5453; return x - Math.floor(x); };
const knee = (x, L) => { const a = L * .7, m = Math.abs(x); return m < a ? x : Math.sign(x) * (a + (L - a) * Math.tanh((m - a) / (L - a))); };

export function buildLive(shot) {
  const S_ = new Springs(), x = S_.x, xv = S_.v, T = S_.T, A = new Float64Array(P.n), B = new Float64Array(P.n), C = new Float64Array(P.n), D = new Float64Array(P.n); const i0 = new Float64Array(NI), i1 = new Float64Array(NI), s = new Float64Array(NI);
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), look = new THREE.Quaternion(), lookT = new THREE.Quaternion(), pos = new THREE.Vector3(), va = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const w = { o: 0, fl: 0, flex: 0, draw: 0, tip: 0, b1: 0, b2: 0, b3: 0, s1: 0, s3: 0, t1: 0, t2: 0, t3: 0 }, rel = new Float64Array(3), relP = new Float64Array(3), body = new THREE.Quaternion(), foot = new THREE.Vector3(), beat = { phase: 0, amp: 0, down: 0 }, hub = new THREE.Vector3(), hA = new THREE.Vector3(), hB = new THREE.Vector3();
  let tA = 0, tB = 0, now = 0, psi = 0, sat = 0, airT = 9, fade = 0, fade0 = 0, shotT = 0, has = false, fresh = false; const dp = new THREE.Vector3(), slip = new THREE.Vector3(), slipV = new THREE.Vector3(), pPrev = new THREE.Vector3();

  function read(S, i) { const v = S.v ?? S.vel?.length() ?? 18; i[IN.v] = v; i[IN.tuck] = clamp(S.tuck || 0); i[IN.flare] = clamp(S.flare || 0); i[IN.flap] = clamp(S.flap || 0); i[IN.turn] = clamp(S.turn || 0, -1, 1); i[IN.sb] = Math.sin(S.bank || 0); i[IN.cb] = Math.cos(S.bank || 0); i[IN.pull] = clamp(S.pull ?? 1, -2, 9); i[IN.stun] = clamp(S.stun || 0); i[IN.alt] = S.alt ?? 99; i[IN.perch] = clamp(S.perch || 0); i[IN.y] = S.p.y; }
  // rotation from a to b as a vector in a's own frame
  const logQ = (a, b, o) => { qa.copy(a).conjugate().multiply(b); if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); const n = Math.hypot(qa.x, qa.y, qa.z), k = n < 1e-7 ? 2 : 2 * Math.atan2(n, qa.w) / n; o[0] = qa.x * k; o[1] = qa.y * k; o[2] = qa.z * k; return o; };
  const expQ = (vx, vy, vz, o) => { const a = Math.hypot(vx, vy, vz), k = a < 1e-7 ? .5 : Math.sin(a / 2) / a; return o.set(vx * k, vy * k, vz * k, Math.cos(a / 2)); };

  // ------------------------------------------------ one small step: what each part of the bird wants to do right now
  function aim(h) {
    const v = s[IN.v], tuck = s[IN.tuck], stun = x[I.stun], pr = x[I.perch], air = 1 - clamp(pr), t = now, N = (f, k) => noise(t * f, k); const slow = 1 - smooth(6.5, 15, v), fast = smooth(22, 62, v), calm = clamp(v / 88);
    T[I.stun] = s[IN.stun]; T[I.perch] = s[IN.perch]; T[I.wr] = s[IN.wr]; T[I.wp] = s[IN.wp]; T[I.wy] = s[IN.wy]; T[I.pull] = s[IN.pull]; T[I.slow] = slow; T[I.bank] = s[IN.sb] * smooth(1.05, 2, s[IN.pull]);
    const rr = -x[I.wr]; T[I.steer] = clamp(.6 * s[IN.turn] + .14 * rr, -1, 1) * air; const steer = x[I.steer], snap = smooth(3.2, 7.5, Math.abs(rr)), pull = x[I.pull], g1 = pull - 1, turnIn = x[I.bank];
    const flare = s[IN.flare]; T[I.fl] = flare * (1 - .8 * tuck) * air; const fl = x[I.fl];
    // --- opening. A hard pull forces the shoulders open even in a stoop
    const opened = Math.max(1 - tuck, flare); T[I.open] = (opened * (1 - .30 * fast * (1 - flare) * (1 - .6 * smooth(1.6, 4, pull))) + tuck * (1 - flare) * .16 * smooth(1.8, 5.5, pull) - .30 * stun * (.5 + .5 * N(5, 3)) * opened) * air; const o = x[I.open], op = smooth(.35, .9, o);
    // --- wingbeat
    const hover = flare * smooth(13, 6, v), need = Math.max(s[IN.flap], .95 * hover, .75 * smooth(9, 5.5, v) * (1 - tuck)) * (1 - tuck) * (1 - stun * .5) * (s[IN.perch] > .5 ? 0 : 1); if (need > .08 && x[I.amp] < .03) psi = Math.PI * 1.42; T[I.amp] = Math.pow(need, .75) * (1 + .13 * noise(psi / TAU * .55, 11)); const amp = Math.max(0, x[I.amp]) * op;
    T[I.rate] = lerp(4.75, 3.75, slow) + .5 * (need - .7) + .30 * N(.6, 12) + .6 * hover; psi += TAU * x[I.rate] * h; if (psi > 1e4 * TAU) psi -= 1e4 * TAU;
    // --- steering: the wing on the inside is drawn in, the outer one stretches; a snap roll pulls in both
    const inR = Math.max(0, steer), inL = Math.max(0, -steer), bR = Math.max(0, turnIn), bL = Math.max(0, -turnIn), jit = (k) => (N(1.6, 41 + k) * .05 + N(4.1, 43 + k) * .025) * op * (1 - .6 * pr);
    T[I.inR] = .40 * inR + .30 * bR + .34 * snap + .05 * N(.8, 21) + stun * .5 * Math.max(0, N(6, 22)); T[I.inL] = .40 * inL + .30 * bL + .34 * snap + .05 * N(.8, 23) + stun * .5 * Math.max(0, N(6, 24));
    const di = lerp(.075, .15, slow) + .055 * clamp(g1, -1.5, 3.5) - .05 * fl; T[I.bR] = di + jit(0) - .13 * steer + stun * .5 * N(7, 25); T[I.bL] = di + jit(7) + .13 * steer + stun * .5 * N(7, 26); const ld = lerp(.34 * clamp(pull, -1, 4.2), lerp(.5, 1.1, smooth(5, 26, v)), clamp(fl)); T[I.loadR] = ld + .10 * N(7, 51) * op - .035 * rr * op; T[I.loadL] = ld + .10 * N(7, 58) * op + .035 * rr * op;
    T[I.twR] = -.20 * steer + .05 * N(1.3, 27); T[I.twL] = .20 * steer + .05 * N(1.3, 28); T[I.alula] = Math.max(smooth(.35, .85, fl), .55 * smooth(2.4, 4.5, pull) * (1 - fast), .8 * slow * smooth(.3, .8, need));
    // --- tail: a rudder all the time, a brake in the flare
    const tw = calm; const sp = lerp(.026 + .010 * N(2.1, 81), lerp(.17, .55, slow) + .05 * N(1.3, 82) + .10 * Math.abs(N(.9, 83)) + .12 * clamp(g1, 0, 3) + .22 * Math.abs(steer) + .16 * Math.abs(turnIn), smooth(.1, .7, o)); T[I.spread] = lerp(lerp(sp, 1.05, clamp(fl)), .10, pr);
    T[I.tpitch] = lerp(lerp(.05 + .05 * N(1.7, 84) + .02 * N(5.1, 85) * tw + .14 * slow - .05 * clamp(g1, -1, 3) + .010 * x[I.wp], .54, clamp(fl)) * smooth(-.1, .5, o), -.24, pr); T[I.ttwist] = (.10 * N(1.4, 86) + .30 * steer - .22 * turnIn + .02 * N(8, 87) + stun * .4 * N(6, 29)) * (1 - .8 * pr) + pr * .06 * N(.3, 30); T[I.bend] = .85 * clamp(fl) * o + .12 * N(6, 88) * air + .10 * clamp(g1, -1, 3) * op;
    // --- body: S.q already holds bank, snap roll, angle of attack and the flare. Added here: a hanging tail at low speed, and weight that kicks back when a turn starts or stops
    T[I.pitch] = (.06 * clamp(fl) + .22 * slow * (1 - .7 * clamp(fl)) + .012 * clamp(g1, -1, 5)) * smooth(0, .4, o) * air; T[I.kroll] = clamp(-.0042 * xv[I.wr], -.30, .30) + stun * .34 * N(6.5, 31); T[I.kyaw] = clamp(-.0034 * xv[I.wy], -.20, .20) + stun * .16 * N(5.5, 32); T[I.kpitch] = clamp(-.0030 * xv[I.wp], -.18, .18) + stun * .16 * N(7.3, 33);
    // --- legs swing forward to brake, and always when the ground is near
    T[I.legs] = Math.max(smooth(.45, .95, fl) * smooth(34, 20, v), smooth(3.5, 1.2, s[IN.alt]) * smooth(.3, .7, fl)) * air; T[I.neck] = lerp(.34 * (1 - op) * smooth(.04, .4, o) + .22 * slow + .30 * clamp(fl), 1.0, pr); T[I.reach] = pr; T[I.wind] = calm * calm * lerp(1, 1.25, clamp(fl) * o) + .12 * air + .035 * pr + .75 * stun + .10 * amp + .05 * Math.max(0, g1) * op;
    T[I.ex] = T[I.ey] = T[I.ez] = 0; S_.step();
  }

  // ------------------------------------------------ write the pose down at the end of a frame
  function write(S, h, f) {
    const v = s[IN.v], t = now, pr = clamp(x[I.perch], 0, 1.04), air = 1 - clamp(pr), o = clamp(x[I.open]), op = smooth(.35, .9, o), slow = x[I.slow], fl = x[I.fl], amp = Math.max(0, x[I.amp]) * op, steer = x[I.steer], stun = x[I.stun], N = (fr, k) => noise(t * fr, k);
    // the downstroke takes longer than the recovery
    const th = psi - .20 * (1 - Math.cos(psi)), c = (lag) => Math.cos(th - lag) * amp, d = (lag) => Math.sin(th - lag) * amp; beat.phase = ((th / TAU) % 1 + 1) % 1; beat.amp = amp; beat.down = d(0); // d > 0 on the way down
    // --- landing and sitting: settle the wings, breathe, shake out the feathers now and then
    const sh = sat > .5 && sat < 2.2 ? Math.sin((sat - .5) * 7.4) * Math.exp(-(sat - .5) * 1.4) : 0, rc = t / 14.3, rn = Math.floor(rc), ru = (rc - rn) * 14.3 - 3 - 6 * hash(rn), rouse = pr > .9 && sat > 4 ? smooth(0, .25, ru) * smooth(1.1, .7, ru) : 0, shake = rouse * Math.sin(t * 58);
    // --- body
    const bob = -c(.80) * lerp(1.5, 3.0, slow) + .5 * N(1.1, 34) * air * op, surge = -d(.3) * lerp(.35, .8, slow), sway = .4 * N(.9, 35) * air * op + pr * .25 * N(.35, 36), br = pr * .10 * Math.sin(t * 4.2); // cm
    const pitch = x[I.pitch] + x[I.kpitch] + d(.6) * lerp(.020, .055, slow) + .018 * N(4, 8) * air * (1 - .5 * o) + .84 * pr + .02 * br, yaw = x[I.kyaw] + .03 * N(3, 9) * air + pr * .05 * N(.4, 37), roll = -(x[I.kroll] * -1 + .030 * N(3.2, 6) * air + .010 * N(12, 7) * air * smooth(20, 60, v)) + pr * .03 * N(.33, 38) + shake * .07;
    body.copy(S.q).multiply(expQ(0, 0, roll, qb)).multiply(expQ(0, yaw, 0, qb)).multiply(expQ(pitch, 0, 0, qb));
    va.set(sway, bob + br, surge).multiplyScalar(.01).applyQuaternion(S.q); f[0] = S.p.x + va.x + slip.x; f[1] = S.p.y + va.y + slip.y - .018 * pr; f[2] = S.p.z + va.z + slip.z; putQ(f, P.body, body); near4(f, P.body, B, P.body);
    // --- head: hangs in space. Look direction relative to the body, held inside what a neck can do; when it has to swing round the other way it does so in a tenth of a second
    lookT.copy(S.look || S.q); if (!S.look) { va.set(0, 0, -1).applyQuaternion(S.q); lookT.setFromAxisAngle(Y, Math.atan2(-va.x, -va.z)).multiply(expQ(Math.asin(clamp(va.y, -1, 1)), 0, 0, qb)); }
    if (pr > .01 || (o > .6 && v < 40)) { // glance about: quick turns, long looks. Sitting, all round; in flight only a little
      const sp = lerp(1.1, 1.35, pr), u = t * sp, n = Math.floor(u + .35 * Math.sin(u * 1.7)), fr = u + .35 * Math.sin(u * 1.7) - n, e = smooth(0, .17, fr), G = (a) => { const r = hash(n * 1.3 + a) * 2 - 1, p = hash((n - 1) * 1.3 + a) * 2 - 1; return lerp(p, r, e); }; const a = lerp(.07, 1.0, pr) * (1 - stun);
      lookT.multiply(expQ(0, G(1) * a * (pr > .5 ? 1.05 : 1), 0, qb)).multiply(expQ(G(2) * a * .26 + .05 * pr, 0, 0, qb)).multiply(expQ(0, 0, G(3) * a * .16, qb)); }
    look.slerp(lookT, h < 0 ? 1 : 1 - Math.exp(-h * 26)); logQ(body, look, rel); const tk = 1 - smooth(0, .3, o), sit = clamp(pr); rel[0] = knee(rel[0], lerp(lerp(1.35, .62, tk), 1.7, sit)); rel[1] = knee(rel[1], lerp(lerp(1.75, .60, tk), 2.2, sit)); rel[2] = knee(rel[2], lerp(1.55, 1.25, tk));
    const EI = [I.ex, I.ey, I.ez]; for (let i = 0; i < 3; i++) { const j = rel[i] - relP[i]; if (h > 0 && Math.abs(j) > .35 + 14 * h) { x[EI[i]] -= j; } relP[i] = rel[i]; } if (h < 0) x[I.ex] = x[I.ey] = x[I.ez] = 0;
    qc.copy(body).multiply(expQ(rel[0] + x[I.ex], rel[1] + x[I.ey], rel[2] + x[I.ez], qb)); putQ(f, P.head, qc); near4(f, P.head, B, P.head); f[P.neck] = x[I.neck];
    // the neck gives way to the bobbing body, and stretches up when sitting; a falcon also pumps its head to judge distance
    const nb = pr > .5 ? Math.max(0, N(.27, 39) - .25) * 2.2 * Math.sin(t * 9) : 0; va.set(-sway * .9, -(bob + br) * .95 - pitchHead(pitch, pr), -surge * .9); f[P.off] = va.x; f[P.off + 1] = va.y + pr * (1.5 + nb * .6); f[P.off + 2] = va.z + pr * (1.5 - nb * .25);
    if (pr > .01) { place(qb, hA); expQ(rel[0] + x[I.ex], 0, 0, qb); place(qb, hB).sub(hA).multiplyScalar(.75 * Math.min(pr, 1)); f[P.off] += hB.x; f[P.off + 1] += hB.y; f[P.off + 2] += hB.z; } // looking round, the head turns above the chest and does not swing out sideways
    f[P.wind] = Math.max(0, x[I.wind]) + rouse * .55; f[P.tuck] = 1 - smooth(0, .30, o); f[P.o] = o; f[P.v] = v; f[P.t] = t; f[P.roll] = steer; f[P.fluff] = pr + rouse * .5;
    // --- tail works with the beat
    f[P.spread] = Math.max(.02, x[I.spread] + .06 * d(.2) + rouse * .25); f[P.tpitch] = x[I.tpitch] + .085 * d(.15) * lerp(1, 1.6, slow); f[P.ttwist] = x[I.ttwist] + shake * .10; f[P.bend] = x[I.bend] + .25 * d(.5); f[P.droop] = .16 * smooth(.2, 1, f[P.spread]);
    // --- wings
    for (let k = 0; k < 2; k++) { const sd = k ? -1 : 1, W = k ? P.wL : P.wR, as = 1 + .05 * N(.7, 44 + k), up = Math.max(0, -Math.sin(th - .30)), dn = Math.max(0, Math.sin(th - .30)), draw = k ? x[I.inL] : x[I.inR], b = k ? x[I.bL] : x[I.bR], tw = k ? x[I.twL] : x[I.twR], a = amp * as, C1 = lerp(.40, .74, slow), C2 = lerp(.47, .80, slow), C3 = lerp(.62, 1.0, slow), cs = (l) => Math.cos(th - l) * a, sn = (l) => Math.sin(th - l) * a;
      w.o = o + .035 * Math.max(0, -steer * sd) * (1 - op) + pr * Math.max(0, sd * sh) * .13 + rouse * .10; w.fl = fl; w.tip = .55 * (1 - clamp(fl)) * air; w.draw = Math.max(0, draw + .10 * smooth(24, 60, v) * op) * (1 - .8 * clamp(fl)); w.flex = Math.pow(up, 1.3) * a * lerp(.50, .82, slow) * (1 - .45 * clamp(fl));
      const mid = -.07 * a; w.b1 = b * .9 + mid + C1 * cs(0) + pr * 0; w.b2 = b + mid + C2 * cs(.26); w.b3 = b * 1.15 + mid + C3 * cs(.62); const fw = -lerp(.10, .34, slow) * cs(.1) - .10 * a * (1 - slow); w.s1 = fw * .7; w.s3 = fw; w.t1 = tw * .3 - .05 * sn(.2); w.t2 = tw * .7 - (dn > 0 ? .14 : .10) * sn(.3); w.t3 = tw - (dn > 0 ? .26 : .34) * sn(.45) * lerp(1, 1.5, slow);
      f[W] = smooth(0, .42, w.o); f[W + 1] = clamp((k ? x[I.loadL] : x[I.loadR]) * smooth(.2, .8, o) + .80 * sn(.55) * lerp(1, 1.25, slow), -1.1, 2.3); f[W + 2] = clamp(x[I.alula] + .15 * dn * a * slow) * op; wingLive(w, f, W + 3); }
    // --- legs: tucked under the tail, thrown forward to brake, or standing on whatever S.alt says is below
    const l = clamp(x[I.legs], 0, 1.12), sw = .06 * N(1.7, 45) * air; for (let k = 0; k < 2; k++) { const sd = k ? -1 : 1, b = k ? P.footL : P.footR; let ax = lerp(1.35, 1.9, l), ay = lerp(-2.55, -4.9, l), az = lerp(6.6, 3.2, l) - 2.2 * smooth(.5, 1, l) + .4 * l * N(2.2, 46 + k); legQ(l, sw - .35 * smooth(.6, 1.1, l), sd, qb); let cu = 1 - .6 * clamp(l) - .35 * smooth(3, 1, s[IN.alt]) * clamp(l);
      if (pr > .001) { const gr = clamp(s[IN.alt], .14, .20) * 100; foot.set(sd * (2.7 + .1 * k), -gr + 4.55, 1.9 - 1.2 * k).multiplyScalar(.01).applyQuaternion(S.q); foot.x += S.p.x - f[0]; foot.y += S.p.y - f[1]; foot.z += S.p.z - f[2]; foot.applyQuaternion(qa.copy(body).conjugate()).multiplyScalar(100); const e = clamp(pr); ax = lerp(ax, foot.x * sd, e); ay = lerp(ay, foot.y, e); az = lerp(az, foot.z, e); qa.multiply(S.q).multiply(expQ(.10, -sd * .16, 0, qc)); if (qa.dot(qb) < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); qb.slerp(qa, e); cu = lerp(cu, .10, e); }
      f[b] = ax; f[b + 1] = ay; f[b + 2] = az; putQ(f, b + 3, qb); near4(f, b + 3, B, b + 3); f[b + 7] = clamp(cu); }
    // --- light: how much the street below and the lit haze reach the bird
    const y = s[IN.y]; f[P.glow] = smooth(260, 90, y); f[P.fill] = 1 + 1.2 * smooth(240, 60, y); f[P.back] = 1;
  }
  // where the middle of the head ends up for a given turn of the neck (as in the shader: hub in falcon-shade.js)
  const place = (q, o) => { hub.set(-4 * q.y, .1 + 4 * q.x, -8.4); return o.set(0, .9, -13).sub(hub).applyQuaternion(q).add(hub); };
  const pitchHead = (p, pr) => 8.4 * Math.sin(clamp(p, -1, 1)) * (1 - pr) * .35; // the neck sinks between the shoulders as the chest comes up

  // ------------------------------------------------ what the game calls
  const live = {
    on: false, beat, prev: A, cur: B, cull: -.45, /* body feathers turned further away than this are not drawn */
    // start (or restart) from this state. Coming straight out of the shot, the bird carries on with what it was doing and eases over
    reset(S, t = 0) { read(S, i1); i1[IN.wr] = i1[IN.wp] = i1[IN.wy] = 0; i0.set(i1); s.set(i1); q0.copy(S.q); q1.copy(S.q); now = t; tA = tB = t; psi = Math.PI * 1.42; sat = i1[IN.perch] > .5 ? 9 : 0; S_.prepare(H); for (let i = 0; i < 6; i++) { aim(0); S_.settle(); } aim(0); S_.settle(); look.copy(S.look || S.q);
      slip.set(0, 0, 0); slipV.set(0, 0, 0); pPrev.copy(S.p); relP.fill(0); B.fill(0); B[P.body + 3] = B[P.head + 3] = B[P.footR + 6] = B[P.footL + 6] = 1; write(S, -1, B); A.set(B); fade = fade0 = 0; const c = shot && shot.recent(t); if (c && c.P.p.distanceTo(S.p) < 3) { fade = fade0 = .9; shotT = t; dp.copy(c.P.p).sub(S.p); mix(S); A.set(B); } has = true; fresh = true; live.version++; },
    version: 0,
    step(t, dt, S) { if (!has) live.reset(S, t - dt); A.set(B); tA = tB; if (!(dt > 0)) { tA = tB - 1e-3; return; } dt = Math.min(dt, .25); i0.set(i1); q0.copy(q1); q1.copy(S.q); read(S, i1); logQ(q0, q1, rel); i1[IN.wp] = rel[0] / dt; i1[IN.wy] = rel[1] / dt; i1[IN.wr] = rel[2] / dt; if (fresh) { i0[IN.wp] = i1[IN.wp]; i0[IN.wy] = i1[IN.wy]; i0[IN.wr] = i1[IN.wr]; fresh = false; }
      const n = Math.max(1, Math.ceil(dt / H - 1e-6)), h = dt / n; S_.prepare(h); for (let k = 1; k <= n; k++) { const u = k / n; for (let i = 0; i < NI; i++) s[i] = i0[i] + (i1[i] - i0[i]) * u; now += h; sat = s[IN.perch] > .6 ? sat + h : 0; aim(h); } now = t; tB = t; settle(S, dt); write(S, dt, B); if (fade > 0) { fade = Math.max(0, fade - dt); shotT += dt; mix(S); } },
    // the pose at time t, between (or a little beyond) the last two steps
    at(t, o) { const k = tB - tA < 1e-6 ? 1 : clamp((t - tA) / (tB - tA), -.5, 1.5); if (k === 1) { o.set(B); return o; } if (k === 0) { o.set(A); return o; } return blend(A, B, k, o); },
  };
  // the flight model snaps on to a ledge and hops off it. Whatever the velocity does not explain is taken up here and let go within a third of a second
  function settle(S, dt) { va.copy(S.p).sub(pPrev); if (S.vel) va.addScaledVector(S.vel, -dt); pPrev.copy(S.p); const d = va.length(); if (d > .06 && d < 1.5) slip.sub(va); const w = 14, E = Math.exp(-w * dt); for (const k of AX) { const y = slip[k], u = slipV[k], c = u + w * y; slip[k] = (y + c * dt) * E; slipV[k] = (u - w * c * dt) * E; } }
  // ease over from the shot, which keeps playing underneath for the moment
  function mix(S) { const k = 1 - fade / fade0, e = k * k * k * (k * (6 * k - 15) + 10); D.set(B); pack(shot.control(shotT), C); C[0] = S.p.x + dp.x; C[1] = S.p.y + dp.y; C[2] = S.p.z + dp.z; for (const q of QUATS) near4(C, q, D, q); C[P.t] = D[P.t]; C[P.v] = D[P.v]; blend(C, D, e, B); }
  return live;
}
