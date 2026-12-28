import { BLOCK, COL, HALF, WALK, SIDE_HALF, SIDE_WALK, LANE_X, LANE_S, STOP_Z, stopX, dirOf, EXTENT } from './street-grid.js';

// Traffic and pedestrians that obey the signals.
// One small piece of city, KT x JT blocks, is simulated as a torus and repeated over the whole grid. Every street is therefore
// always alive, nothing has to be spawned in front of a fast bird, and the cost never changes. The state depends on time alone:
// the simulation runs in fixed steps from a fixed start, and going back in time replays it.
export const KT = 4, JT = 4, LX = KT * COL, LZ = JT * BLOCK, DT = 1 / 20;
const mod = (a, n) => (a >= 0 ? (a < n ? a : a % n) : a >= -n ? (a + n) % n : ((a % n) + n) % n); // nearly always inside the period already, and % on fractions is slow

// ------------------------------------------------------------------ signals: x green 0-31, z green 36-66, amber 3 s, then all red
export const CYCLE = 72; const OFF = [0, 2.4, -1.6, 1.2, -2.8, .8, 2.0, -.8, 1.6, -2.2, 2.8, -.4, -1.2, .4, -2.6, 2.2];
export const phase = (k, j, t) => mod(t + 3 - OFF[mod(k, KT) * JT + mod(j, JT)], CYCLE);
export const lightX = (p) => (p < 31 ? 2 : p < 34 ? 1 : 0), lightZ = (p) => (p >= 36 && p < 66 ? 2 : p >= 66 && p < 69 ? 1 : 0); // 0 red 1 amber 2 green
export const walkX = (p) => (p > 11 && p < 20 ? 2 : p >= 20 && p < 30 ? 1 : 0), walkZ = (p) => (p > 47 && p < 53 ? 2 : p >= 53 && p < 66 ? 1 : 0); // 0 stop 1 flashing 2 walk. along x, along z
const turnX = (p) => p < 7.5, turnZ = (p) => p > 36 && p < 43; // turning traffic goes first, people walk when it has gone

export const LEN = { sedan: 4.9, csuv: 4.62, mini: 5.17, fsuv: 5.73, van: 5.95, bus: 12.2, cab: 7.5 }, TYPE = Object.keys(LEN);
const GAP = new Float64Array(4); // what drive() works on: gap to the car ahead, closing speed, room before a stop line, wanted speed
export const BAY = 30; const NMAX = 1700, BAYW = LANE_X[2] - LANE_X[1];

export class Sim {
  constructor(o = {}) {
    this.lanes = []; this.R = 77123; const F = (n = NMAX) => new Float64Array(n), I = (n = NMAX) => new Int16Array(n);
    this.n = 0; this.s = F(); this.v = F(); this.v0 = F(); this.lat = F(); this.wait = F(); this.sb = F(); this.rad = F(); this.brk = F(); this.x = F(); this.z = F(); this.h = F(); this.px = F(); this.pz = F(); this.ph = F(); this.half = F();
    this.lane = I(); this.type = I(); this.cab = I(); this.st = I(); this.plan = I(); this.from = I(); this.junc = I(); this.blink = I(); this.wx = I(); this.wz = I(); this.cell = I(); this.tgt = I().fill(-1); this.occ = new Int16Array(KT * JT * 2); this.occ1 = new Int16Array(KT * JT * 2); // st: 0 lane, 1 turning, 2 pulling over, 3 standing at the kerb, 4 pulling out
    this.hold = I(); this.torus = 0; if (o.cars) o.cars(this); else {
    for (let k = 0; k < KT; k++) for (const e of [0, 1]) this.addLane('z', k, dirOf(k), (e ? 1 : -1) * dirOf(k) * LANE_S, LZ, e); // e 0 is the right-hand lane
    for (let j = 0; j < JT; j++) for (const d of [1, -1]) for (const e of [0, 1]) this.addLane('x', j, d, d * LANE_X[1 - e], LX, e);
    this.torus = this.lanes.length; for (const L of this.lanes) this.fill(L); }
    this.head = new Int16Array(KT * JT * 2 + 1).fill(-1); this.next = I(); this.t = 0; if (o.cars) { this.pose(); this.pose(); } else { this.t = -80; while (this.t < -DT * .5) this.step(); this.t = 0; } this.snap = this.save(); this.bucket();
  }
  rnd() { this.R = (this.R + 0x6D2B79F5) | 0; let t = Math.imul(this.R ^ (this.R >>> 15), 1 | this.R); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  // junctions along a lane, in travel order: centre, stop line, street index
  addLane(ax, i, dir, off, len, e, j0 = 0, rows = 0) { const J = []; if (ax === 'z') { const n = rows || JT; for (let q = 0; q < n; q++) { const j = dir < 0 ? q + j0 : mod(-q, n) + j0; const c = dir < 0 ? q * BLOCK : q * BLOCK; J.push({ c, stop: mod(c - STOP_Z, len), k: i, j: dir < 0 ? j : j, out: WALK + 4.5 }); } } else for (let q = 0; q < KT; q++) { const k = dir > 0 ? q : mod(-q, KT); J.push({ c: q * COL, stop: mod(q * COL - stopX(k), len), k, j: i, out: 9.5 }); }
    const L = { id: this.lanes.length, ax, i, dir, off, len, e, J, L: new Int16Array(NMAX), n: 0, ghost: -1, gs: 0, g0: 0, inc: -1, bay: new Int16Array(J.length).fill(-1), main: !!rows, j0 }; this.lanes.push(L); return L; }
  car(L, s, type, v = 0, cab = 0) { const i = this.n++; this.lane[i] = L.id; this.s[i] = s; this.v[i] = v; this.type[i] = type; this.half[i] = LEN[TYPE[type]] / 2; this.cab[i] = cab; this.v0[i] = (L.ax === 'z' && !L.main ? 9.6 : 11.4) + this.rnd() * 2.2 - (type > 4 ? 1.5 : 0); this.plan[i] = -1; this.junc[i] = -1; this.insert(L, i); return i; }
  insert(L, i) { let p = L.n; const A = L.L, s = this.s[i]; while (p > 0 && this.s[A[p - 1]] > s) { A[p] = A[p - 1]; p--; } A[p] = i; L.n++; }
  drop(L, i) { const A = L.L; let p = 0; while (A[p] !== i) p++; for (L.n--; p < L.n; p++) A[p] = A[p + 1]; }
  fill(L) { let s = this.rnd() * 12; while (s < L.len - 9) { const q = this.rnd(), cab = q < .42 ? 1 : 0; let t = cab ? (q < .18 ? 0 : q < .33 ? 1 : 2) : q < .56 ? 0 : q < .70 ? 1 : q < .74 ? 2 : q < .84 ? 3 : q < .92 ? 4 : q < .965 ? 6 : 5; if (t === 5 && (L.ax === 'z' || L.e)) t = 4; const h = LEN[TYPE[t]] / 2; if (s + 2 * h > L.len - 2) break; this.car(L, s + h, t, 6, cab); s += 2 * h + (L.ax === 'z' ? 9 + this.rnd() * 22 : 7 + this.rnd() * 19); } }
  save() { const o = { R: this.R, n: this.n, L: this.lanes.map((l) => [l.L.slice(0, l.n), l.ghost, l.gs, l.bay.slice(), l.g0, l.inc]) }; for (const k in this) if (ArrayBuffer.isView(this[k])) o[k] = this[k].slice(); return o; }
  load(o) { this.R = o.R; this.n = o.n; o.L.forEach((q, i) => { const l = this.lanes[i]; l.L.set(q[0]); l.n = q[0].length; l.ghost = q[1]; l.gs = q[2]; l.bay.set(q[3]); l.g0 = q[4]; l.inc = q[5]; }); for (const k in o) if (ArrayBuffer.isView(o[k])) this[k].set(o[k]); this.t = 0; }

  // state at time t: this.a says how far between the last two steps it lies
  run(t) { let m = false; if (t < this.t - DT * 2.5) { m = true; this.load(this.snap); } if (t > this.t + 45) this.t = t - 4; while (this.t < t) { this.step(); m = true; } if (m) this.bucket(); this.a = 1 + (t - this.t) / DT; }

  step() {
    const t = (this.t += DT), S = this.s, V = this.v, H = this.half; this.px.set(this.x); this.pz.set(this.z); this.ph.set(this.h); const O = this.occ, O1 = this.occ1; O.set(O1); O1.fill(0); // cars inside each junction, by the direction they came from
    for (let l = 0; l < this.lanes.length; l++) { const L = this.lanes[l], A = L.L, N = L.len, nj = L.J.length;
      if (L.ghost >= 0) { L.gs += V[L.ghost] * DT; if (L.gs > 13 + H[L.ghost] * 2 || this.st[L.ghost] !== 1) L.ghost = -1; }
      for (let q = L.n - 1; q >= 0; q--) { const i = A[q], v = V[i], hl = H[i]; if (this.hold[i] === 1) { const b = A[(q + 1) % L.n], f = S[i] + hl, J = L.J[this.nextJ(L, f)], g = mod(S[b] - S[i], N) - hl - H[b], room = mod(J.stop - f + 1.2, N) - 1.2; if (lightZ(phase(J.k, J.j, t)) === 2 && (room < g ? room < 6 || t > this.seen(J, t) : V[b] > .9 || g > 14)) this.hold[i] = 0; else continue; } let gap = 1e3, dv = 0;
        if (L.n > 1) { const b = A[(q + 1) % L.n]; gap = mod(S[b] - S[i], N) - hl - H[b]; dv = v - V[b]; }
        const lead = gap;
        if (L.ghost >= 0) { const g = mod(L.g0 + L.gs - S[i], N) - hl - H[L.ghost]; if (g < gap && g > -4) { gap = g; dv = v - V[L.ghost]; } }
        let want = -1e9; // room left before a line where this car has to stop
        { // what is the next junction, and may I pass it?
          const f = S[i] + hl, jq = this.nextJ(L, f), J = L.J[jq]; let room = mod(J.stop - f + .6, N) - .6;
          if (this.junc[i] !== jq) { this.junc[i] = jq; this.plan[i] = -1; this.blink[i] = 0; this.choose(L, i, jq); }
          const pl = this.plan[i], c0 = this.st[i] === 0 ? this.tgt[i] : -1; if (room < 60) { const p = phase(J.k, J.j, t), c = L.ax === 'x' ? lightX(p) : lightZ(p); let stop = c === 0 || (c === 1 && room > v * v / 6.5) || O[(mod(J.k, KT) * JT + mod(J.j, JT)) * 2 + (L.ax === 'x' ? 1 : 0)] > 0;
            const tn = pl >= 0; if (tn && room < 38) this.blink[i] = pl === J.right ? 3 : 2;
            if (tn && !stop) { if (!(L.ax === 'x' ? turnX(p) : turnZ(p))) { if (room < 22) { this.plan[i] = -1; this.blink[i] = 0; } } else stop = !this.clear(pl, L, J); } // too late to turn: people are crossing now, so go straight on
            else if (!stop && L.n > 1) stop = this.space(L, q, hl) < room + (L.ax === 'x' ? stopX(J.k) : STOP_Z) + J.out + 2 * hl + 2.4; // never wait on the crossing
            if (tn && this.plan[i] === pl && !stop && room < .5) { this.turn(L, i, jq, pl); continue; }
            if (stop) want = room - .35; }
          { const P = L.J[(jq + L.J.length - 1) % L.J.length], past = mod(f - P.stop, N); if (past < (L.ax === 'x' ? stopX(P.k) : STOP_Z) + P.out + 2 * hl) O1[(mod(P.k, KT) * JT + mod(P.j, JT)) * 2 + (L.ax === 'x' ? 0 : 1)]++; }
          if (this.st[i] === 2) { const r = mod(this.sb[i] - S[i] + 40, N) - 40; want = Math.max(want === -1e9 ? r : Math.min(want, r), .001); this.lat[i] = BAYW * ease(1 - r / 15); if (r < .4 && v < .4) { this.st[i] = 3; this.lat[i] = BAYW; this.drop(L, i); V[i] = 0; continue; } }
          else if (this.st[i] === 4) { const r = mod(S[i] - this.sb[i] + 40, N) - 40; this.lat[i] = BAYW * (1 - ease(r / 15)); if (r > 15) { this.st[i] = 0; this.lat[i] = 0; this.blink[i] = 0; } }
          else if (c0 >= 0) { const r = mod(L.J[c0].c + BAY - S[i] + 200, N) - 200; if (r < 24) { this.tgt[i] = -1; if (r > 15.5 && L.bay[c0] < 0) { L.bay[c0] = i; this.st[i] = 2; this.sb[i] = mod(L.J[c0].c + BAY, N); this.blink[i] = 3; } } }
        }
        GAP[0] = gap; GAP[1] = dv; GAP[2] = want; GAP[3] = this.v0[i]; if (this.drive(i)) this.wrap(L, i); }
      // keep the ring sorted: only the order around the wrap can change
      while (L.n > 1 && S[A[L.n - 1]] < S[A[0]] && S[A[L.n - 1]] < S[A[L.n - 2]]) { const e = A[L.n - 1]; for (let p = L.n - 1; p > 0; p--) A[p] = A[p - 1]; A[0] = e; }
    }
    // turning cars belong to no lane until they have finished the curve
    for (let l = 0; l < this.torus; l++) { const T = this.lanes[l], i = T.inc; if (i < 0) continue; O1[this.cell[i]]++; let rem = mod(this.sb[i] - this.s[i] + 40, T.len) - 40, gap = 1e3, dv = 0; for (let q = 0; q < T.n; q++) { const b = T.L[q], d = mod(this.s[b] - this.sb[i] + T.len / 2, T.len) - T.len / 2; if (d < -8) continue; const g = d - this.half[b] + rem - this.half[i]; if (g < gap) { gap = g; dv = this.v[i] - this.v[b]; } }
      const s0 = this.s[i]; GAP[0] = gap; GAP[1] = dv; GAP[2] = -1e9; GAP[3] = 5.4; this.drive(i); rem -= mod(this.s[i] - s0 + 5, T.len) - 5; if (rem <= 0) { this.st[i] = 0; this.blink[i] = 0; this.junc[i] = -1; T.inc = -1; this.insert(T, i); } }
    // those standing at the kerb look for a gap
    for (let i = 0; i < this.n; i++) if (this.st[i] === 3) { if ((this.wait[i] -= DT) > 0) { this.blink[i] = 4; this.brk[i] = 0; continue; } this.hold[i] = 0; this.blink[i] = 2; const L = this.lanes[this.lane[i]]; if (!this.gapAt(L, this.s[i], this.half[i], 13)) continue; for (let q = 0; q < L.bay.length; q++) if (L.bay[q] === i) L.bay[q] = -1; this.st[i] = 4; this.plan[i] = -1; this.insert(L, i); }
    this.pose();
  }
  // intelligent driver model. gap to the car ahead, dv closing speed, want room before a line to stop at. true when the end of the lane was passed
  drive(i) { const gap = GAP[0], dv = GAP[1], want = GAP[2], v0 = GAP[3], v = this.v[i], big = this.type[i] > 4, a0 = big ? 1.05 : 1.7, fr = 1 - (v / v0) ** 4; let r = (1.6 + Math.max(0, v * 1.15 + v * dv / (2 * Math.sqrt(a0 * 2.3)))) / Math.max(gap, .15), acc = fr - r * r; if (want > -1e8) { r = (.55 + Math.max(0, v * .8 + v * v / (2 * Math.sqrt(a0 * 2.6)))) / Math.max(want + .5, .12); acc = Math.min(acc, fr - r * r); }
    acc = Math.max(-6.5, a0 * Math.min(acc, 1)); let nv = Math.max(0, v + acc * DT); if (nv < .06 && acc < 0) nv = 0; this.v[i] = nv; const N = this.lanes[this.lane[i]].len; let s = this.s[i] + (v + nv) * .5 * DT; this.brk[i] = acc < -.7 || nv < .15 ? .35 : Math.max(0, this.brk[i] - DT); const w = s >= N; this.s[i] = w ? s - N : s; return w; }
  seen(J, t) { return t - phase(J.k, J.j, t) + 40; } // four seconds after the light turned green
  nextJ(L, f) { const d = L.ax === 'z' ? BLOCK : COL, st = L.J.length; let q = Math.floor(f / d); for (let e = 0; e < 3; e++) { const n = (q + e) % st; if (mod(L.J[n].stop - f + .6, L.len) < d * 1.12) return n; } return (q + 1) % st; }
  // room in front of car q once everybody ahead has closed up behind the next one that stands still
  space(L, q, hl) { const A = L.L, N = L.len, i = A[q]; let used = 0; for (let e = 1; e < Math.min(L.n, 12); e++) { const b = A[(q + e) % L.n], d = mod(this.s[b] - this.s[i], N) - hl - this.half[b]; if (this.v[b] < 1.6 || d > 90) return d - used + this.v[b] * 2.5; used += 2 * this.half[b] + 2; } return 1e3; }
  // where to at the next junction: a lane id to turn into, or straight on, perhaps with a stop at the kerb behind it
  choose(L, i, jq) { const J = L.J[jq], k = J.k, j = J.j; const u = this.rnd(); if (L.main || mod(k, KT) === 0) { if (L.ax === 'x' && L.e === 0) this.kerb(L, i, jq, u); return; }
    J.right = -1; if (L.ax === 'z') { // a one-way street may turn both ways
      const d = L.e === 0 ? -L.dir : L.dir, T = this.lanes[KT * 2 + j * 4 + (d > 0 ? 0 : 2) + (L.e === 0 ? 0 : 1)]; if (L.e === 0) J.right = T.id; if (u < .5 * L.n / 18 && this.type[i] !== 5) this.plan[i] = T.id; }
    else if (L.e === 0) { if (dirOf(k) === L.dir) { const T = this.lanes[k * 2]; J.right = T.id; if (u < .42 * L.n / 20 * 18 / Math.max(6, T.n) && this.type[i] !== 5) { this.plan[i] = T.id; return; } } this.kerb(L, i, jq, this.rnd()); } }
  kerb(L, i, jq, u) { if (mod(L.J[jq].k, 2) === 1 && this.tgt[i] < 0 && (this.type[i] === 5 ? u < .8 : this.cab[i] && u < .22)) { this.tgt[i] = jq; this.wait[i] = 6 + this.rnd() * 9; } }
  gapAt(L, s, hl, back) { for (let q = 0; q < L.n; q++) { const b = L.L[q], d = mod(this.s[b] - s + L.len / 2, L.len) - L.len / 2, hb = this.half[b]; if (d >= 0 ? d < hl + hb + 2.5 : -d < hl + hb + 2 + back * Math.min(1, this.v[b] / 5)) return false; } return true; }
  // room in the lane a car wants to turn into?
  clear(id, L, J) { const T = this.lanes[id], g = this.geom(L, T, J); if (T.inc >= 0 || (L.ghost >= 0 && L.gs < 9)) return false; for (let q = 0; q < T.n; q++) { const b = T.L[q], d = mod(this.s[b] - g.c + T.len / 2, T.len) - T.len / 2; if (d > -9 && d - this.half[b] < g.d + 7) return false; } return true; }
  geom(L, T, J) { const g = GEO, r = g.r = L.ax === 'z' ? (L.e === 0 ? 6.6 : 8.4) : 6.8; // quarter circle between two lanes. d: where it ends, seen from the centre of the junction along T
    const TJ = T.J.find((q) => q.k === J.k && q.j === J.j); g.c = TJ.c; g.d = r + L.off * T.dir; g.a = r - T.off * L.dir; return g; } // a: distance before the centre, along L, where the arc begins
  turn(L, i, jq, id) { const T = this.lanes[id], J = L.J[jq], g = this.geom(L, T, J), s0 = this.s[i], toC = mod(J.c - s0 + 60, L.len) - 60, arc = g.r * Math.PI / 2, rest = toC - g.a + arc; this.drop(L, i); L.ghost = i; L.g0 = s0; L.gs = 0; this.st[i] = 1; this.from[i] = L.id; this.lane[i] = id; this.rad[i] = g.r; this.sb[i] = mod(g.c + g.d, T.len); this.s[i] = mod(this.sb[i] - rest, T.len); this.plan[i] = -1; this.junc[i] = jq; this.cell[i] = (mod(J.k, KT) * JT + mod(J.j, JT)) * 2 + (L.ax === 'x' ? 0 : 1); T.inc = i; }
  wrap(L, i) { if (L.main) this.wz[i]++; else { if (L.ax === 'z') this.wz[i] += L.dir; else this.wx[i] += L.dir; } }

  // world pose inside the torus, x in [0, LX), z in (-LZ, 0]
  pose() { const O = PO; for (let i = 0; i < this.n; i++) { const L = this.lanes[this.lane[i]]; let x, z, h;
      if (this.st[i] === 1) { const T = L, F = this.lanes[this.from[i]], r = this.rad[i], rem = Math.max(0, mod(this.sb[i] - this.s[i] + 40, T.len) - 40), arc = r * Math.PI / 2; this.put(T, this.sb[i], 0, O); const ex = O.x, ez = O.z, tx = T.ax === 'x' ? T.dir : 0, tz = T.ax === 'z' ? T.dir : 0, fx = F.ax === 'x' ? F.dir : 0, fz = F.ax === 'z' ? F.dir : 0; const a = Math.max(0, 1 - rem / arc) * Math.PI / 2, st = Math.max(0, rem - arc); // start of the arc = end - r (T + F)
        x = ex - r * (tx + fx) + r * (fx * Math.sin(a) + tx * (1 - Math.cos(a))) - fx * st; z = ez - r * (tz + fz) + r * (fz * Math.sin(a) + tz * (1 - Math.cos(a))) - fz * st; h = Math.atan2(fx * Math.cos(a) + tx * Math.sin(a), fz * Math.cos(a) + tz * Math.sin(a)); }
      else { this.put(L, this.s[i], this.lat[i], O); x = O.x; z = O.z; h = L.ax === 'z' ? (L.dir > 0 ? 0 : Math.PI) : L.dir * Math.PI / 2; if (this.st[i] === 2 || this.st[i] === 4) { const c = this.lat[i] / BAYW, k = .30 * Math.sin(Math.PI * c); h += (this.st[i] === 2 ? -k : k) * Math.min(1, .25 + this.v[i] * .4); } }
      // keep the previous pose next to this one when a lane wraps around
      if (!L.main) { const ox = this.x[i], oz = this.z[i]; x = mod(x, LX); z = -mod(-z, LZ); if (x - ox > LX / 2) { this.px[i] += LX; if (this.st[i] === 1) this.wx[i]--; } else if (ox - x > LX / 2) { this.px[i] -= LX; if (this.st[i] === 1) this.wx[i]++; } if (z - oz > LZ / 2) { this.pz[i] += LZ; if (this.st[i] === 1) this.wz[i]--; } else if (oz - z > LZ / 2) { this.pz[i] -= LZ; if (this.st[i] === 1) this.wz[i]++; } }
      else { if (Math.abs(z - this.z[i]) > 200) this.pz[i] = z; }
      let dh = h - this.ph[i]; if (dh > Math.PI) this.ph[i] += Math.PI * 2; else if (dh < -Math.PI) this.ph[i] -= Math.PI * 2; this.x[i] = x; this.z[i] = z; this.h[i] = h; } }
  put(L, s, lat, o) { const v = L.off + (lat ? (L.ax === 'z' ? -L.dir : L.dir) * lat : 0); if (L.ax === 'z') { o.x = L.main ? v : L.i * COL + v; o.z = L.dir > 0 ? s - (L.main ? -L.j0 * BLOCK * 0 + (L.J.length + L.j0) * BLOCK : 0) : -s - (L.main ? L.j0 * BLOCK : 0); } else { o.x = L.dir > 0 ? s : -s; o.z = -L.i * BLOCK + v; } }
  // cars by block, so that each visible block finds its own at once. bucket n: (street, row, axis)
  bucket() { const H = this.head, N = this.next; H.fill(-1); for (let i = 0; i < this.n; i++) { const L = this.lanes[this.lane[i]]; let b; if (L.main) b = KT * JT * 2; else { const x = this.x[i], z = -this.z[i], k = Math.round(x / COL), u = Math.abs(x - k * COL); b = u < SIDE_HALF ? (mod(k, KT) * JT + mod(Math.floor((z + 14) / BLOCK), JT)) * 2 : (mod(Math.floor(x / COL), KT) * JT + mod(Math.round(z / BLOCK), JT)) * 2 + 1; } N[i] = H[b]; H[b] = i; } }
}
const GEO = { r: 0, c: 0, d: 0, a: 0 }, PO = { x: 0, z: 0 }, ease = (u) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
