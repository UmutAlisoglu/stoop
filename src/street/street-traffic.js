import * as THREE from 'three';
import { U, rng } from '../engine/core.js';
import { BLOCK, COL, WALK, EXTENT, SIDE_HALF, PARK_S, LANE_X as LANES, hash } from './street-grid.js';
import { Swarm, Kind, Pool, eye, REC, sphereIn } from './street-kit.js';
import { TYPES, carGeo, carMat, taxiGear, decals, farGeo, farMat, roofAt } from './street-cars.js';
import { fxMaterials, fxQuad } from './street-road.js';
import { Sim, KT, JT, LX, LZ, DT, BAY } from './street-sim.js';
export { LANES };

// taxis, private cars, fleet white, contractor whites
const PAL = [[.010, .010, .011], [.010, .010, .011], [.012, .012, .013], [.022, .023, .026], [.50, .50, .49], [.62, .62, .60], [.30, .31, .32], [.13, .135, .14], [.032, .045, .085], [.15, .014, .012], [.020, .045, .034], [.20, .19, .165], [.055, .06, .065]];
const YEL = [.80, .40, .016], TN = Object.keys(TYPES), TT = TN.map((n) => TYPES[n]), CABS = 3, BUS = TN.indexOf('bus'), BOX = TN.indexOf('cab'), VAN = TN.indexOf('van'), FSUV = TN.indexOf('fsuv');
const mod = (a, n) => ((a % n) + n) % n, fr = (v) => v - Math.floor(v);

export function buildTraffic(group, fxg, td, streets, game) {
  const R = rng(4242), dec = decals(), mats = {}; for (const k of TN) mats[k] = [carMat(k, dec), carMat(k, dec, true)];
  const fm = farMat(), farP = [0, 1, 2].map((i) => new Pool(group, farGeo(i), fm, 500, 'car-far' + i)), bare = [0, 1].map((i) => new Pool(group, farGeo(i * 2, 1), fm, i ? 900 : 4000, 'car-dot' + i)), sil = { sedan: 0, csuv: 1, mini: 1, fsuv: 1, van: 2, bus: 2, cab: 2 };
  const body = TN.map((k) => new Kind(group, k, [{ geo: carGeo(k, 0), mat: mats[k][0], to: game ? 20 : 22, cap: 24 }, { geo: carGeo(k, 1), mat: mats[k][0], to: game ? 62 : 85, cap: 90 }, { geo: carGeo(k, 2), mat: mats[k][1], to: game ? 140 : 175, cap: 120 }, { pool: farP[sil[k]], to: 620, scale: [TYPES[k].W, TYPES[k].H, TYPES[k].L] }, { pool: bare[sil[k] >> 1], to: 3200, scale: [TYPES[k].W, TYPES[k].H, TYPES[k].L] }], TYPES[k].L / 2 + 1, .8));
  // one roof sign and one advertising board fit every cab: they are set on its roof
  const S0 = TYPES.sedan, gear = [0, 1].map((ad) => new Kind(group, 'gear' + ad, [{ geo: taxiGear(S0, ad, 0), mat: mats.sedan[0], to: game ? 36 : 46, cap: 60 }, { geo: taxiGear(S0, ad, 1), mat: mats.sedan[0], to: game ? 230 : 300, cap: 300 }], 1.2, 1.6)), lift = TT.map((T) => [-.22, .10].map((z) => roofAt(T, z) - roofAt(S0, z)));
  const F = fxMaterials(td), fx = {}; for (const k in F) fx[k] = new Kind(fxg, 'fx-' + k, [{ geo: fxQuad(), mat: F[k], to: k === 'glow' ? 1500 : k === 'shade' ? 270 : k === 'beam' ? 170 : 150, cap: k === 'shade' ? 2200 : 700 }], k === 'beam' ? 26 : k === 'streak' ? 30 : k === 'spill' ? 7 : 6, 0, k === 'shade' ? -9 : -5);

  // ---- one car and every light it throws
  const A = new Float32Array(REC); // shadow, long shadow, headlight pool, its streak, tail streak and spill (dark, braking) of every type: distance ahead, then aI and aT.zw
  const FX = TT.map((T, ty) => { const box = ty === BOX, hx = T.W / 2 - .30, L0 = box ? -T.L / 2 : T.zr; return new Float32Array([box ? 0 : (T.zf + T.zr) / 2, 0, .86, 0, 0, T.W / 2, T.L / 2, 0, T.H, .80, 26, 0, T.W / 2 - .06, T.L / 2, T.zf, 1, .82, .58, ty === BUS || box ? .36 : .30, hx, .7, T.zf - .1, 1, .88, .70, 10, hx, .74, L0 + .05, 1, .020, .008, -2.5, hx + .02, box ? .7 : .95, L0 + .05, 1, .020, .008, -13, hx + .02, box ? .7 : .95, L0, 1, .012, .004, .09, hx, 0, L0, 1, .012, .004, .55, hx, 0]); });
  const w = (K, F, o) => { const x = A[0], z = A[2], a = F[o *= 7]; A[0] = x + A[4] * a; A[2] = z + A[3] * a; A[8] = F[o + 1]; A[9] = F[o + 2]; A[10] = F[o + 3]; A[11] = F[o + 4]; A[14] = F[o + 5]; A[15] = F[o + 6]; K.put(A, 0); A[0] = x; A[2] = z; };
  // A holds place, heading, colour, trade, velocity, brake + 2 x indicator and seed. Fractions travel in this array only: as arguments every one would be a new object
  const draw = (ty, cab, lit, long, brake) => { const dx = A[0] - eye.x, dz = A[2] - eye.z, d2 = (dx * dx + dz * dz + eye.y * eye.y) * eye.k2; if (d2 > 1.6e7) return; const T = TT[ty], seed = A[15];
    A[1] = 0; A[5] = A[6] = A[7] = 1; if (d2 > 67600 && !lit) A[11] = -1; body[ty].put(A, 0); if (d2 > 9e4) return;
    if (cab) { const ad = seed * 7.3 % 1 < .34 ? 1 : 0; A[1] = lift[ty][ad]; A[11] = 1; gear[ad].put(A, 0); A[1] = 0; }
    if (d2 > 72900) return; const F = FX[ty]; w(fx.shade, F, 0); if (long) { const r0 = fx.shade.r; fx.shade.r = 28; w(fx.shade, F, 1); fx.shade.r = r0; }
    if (!lit || d2 > 28900) return; w(fx.beam, F, 2); w(fx.streak, F, 3); w(fx.streak, F, brake ? 5 : 4); w(fx.spill, F, brake ? 7 : 6); };

  // ---- the cast of the shot: the queue on the main street, its parked cars, and what crosses it
  const all = []; const pick = (o) => { const k = R(); if (k < (o.cab ?? .4)) { const q = R(); return ['sedan', 'csuv', 'mini'][q < .42 ? 0 : q < .80 ? 1 : 2]; } const q = R(); let t = q < .30 ? 'sedan' : q < .56 ? 'csuv' : q < .64 ? 'mini' : q < .82 ? 'fsuv' : q < .92 ? 'van' : q < .97 ? 'cab' : 'bus'; if (o.small && (t === 'cab' || t === 'bus')) t = 'fsuv'; if (t === 'bus' && !o.bus) t = 'cab'; return 'x' + t; };
  const put = (type, x, z, ry, o = {}) => { const cabby = type[0] !== 'x'; if (!cabby) type = type.slice(1); const T = TYPES[type], seed = o.seed ?? R(), cab = cabby && ['sedan', 'csuv', 'mini'].includes(type);
    const col = o.col || (cab ? YEL : type === 'van' || type === 'cab' ? (R() < .72 ? [.60, .60, .58] : R() < .5 ? [.40, .40, .38] : [.13, .16, .22]) : type === 'bus' ? [.5, .5, .5] : type === 'fsuv' ? PAL[Math.floor(R() * 4)] : PAL[Math.floor(R() * PAL.length)]); const kind = cab ? 1 : (type === 'cab' || type === 'van' && R() < .8) ? 2 + Math.floor(R() * 6) : 0;
    const car = { x, z, ry, c: Math.cos(ry), n: Math.sin(ry), L: T.L, W: T.W, ty: TN.indexOf(type), type, cab, col, kind, seed, vx: o.v ? o.v[0] : 0, brake: o.brake ?? 0, path: o.path || null, T0: o.T0 || 0, wrap: o.wrap || 0, parked: !!o.parked, sim: -1, lane: o.lane }; all.push(car); return car; };
  for (let j = -9; j <= 26; j++) { const near = -j * BLOCK - 16.9, farZ = -(j + 1) * BLOCK + 16.9; // block between cross streets j and j+1
    for (const s of [1, -1]) LANES.forEach((lx, li) => { const go = s > 0 ? -1 : 1, front = s > 0 ? farZ : near, len = near - farZ, ry = s > 0 ? Math.PI : 0; const kerb = li === 2; const hero = j === 1 || j === 2 || j === 3;
      if (kerb && !(j === 1 && s < 0) && !(j === 2 && s > 0)) { // standing at the kerb: deliveries, double-parked black cars, gaps for hydrants
        let a = 2 + R() * 4, big = 3; while (a < len - 9) { big++; if (R() < .26) { a += 5 + R() * 5; continue; } const t = big > 4 && R() < .30 ? 'xcab' : big > 2 && R() < .16 ? 'xvan' : pick({ cab: .10, small: 1 }); if (t === 'xcab' || t === 'xvan') big = 0; const L = TYPES[t.replace(/^x/, '')].L; const hz = R() < .16; put(t, s * (lx + .42 + (R() - .5) * .16), front - go * (a + L / 2), ry + (R() - .5) * .035, { parked: 1, brake: hz ? 1 : 0 }); a += L + .7 + R() * 1.5; } return; }
      // signal queue, tight at the line and loosening toward the tail
      let a = .3 + R() * 1.2, n = 0; const want = kerb ? 4 : hero ? (li === 0 ? (s > 0 ? 9 : 12) : 13) : 5 + Math.floor(R() * 11); while (n < want && a < len - 13) { const bigOK = n > 0 && (li > 0 || !hero || s < 0); const t = kerb && n === 0 ? 'xbus' : pick({ cab: hero ? .50 : .40, small: !bigOK, bus: kerb || li === 1 }); const L = TYPES[t.replace(/^x/, '')].L; if (a + L > len - 8) break; put(t, s * (lx + (R() - .5) * .34), front - go * (a + L / 2), ry + (R() - .5) * .022, { brake: R() < .86 ? 1 : 0, lane: [s, li] }); a += L + 1.0 + R() * 1.5 + (n > 3 && R() < .24 ? 3 + R() * 6 : 0); n++; }
      // stragglers rolling up to the back of the queue and braking
      if (!kerb && hero && a < len - 30) { const T0 = 11.6 + R() * 5, D = 26 + R() * 22, stop = a + 3 + R() * 3; const t = pick({ cab: .6, small: 1 }), L = TYPES[t.replace(/^x/, '')].L; put(t, s * lx, front - go * (stop + L / 2), ry, { path: (q) => { const u = Math.max(0, T0 - q), v = 8.6, dec = 2.4, td_ = v / dec; const d = u < td_ ? .5 * dec * u * u : .5 * dec * td_ * td_ + v * (u - td_); return -go * d; }, T0, brake: 1, lane: [s, li] }); } }); }
  // cross traffic with a green light flows through every junction of the shot. In the game the simulation takes over here
  if (!game) for (let j = -9; j <= 14; j++) LANES.forEach((lz, li) => { for (const s of [-1, 1]) { const v = 7.6 + li * .8 + R() * 1.2, near = j >= -1 && j <= 5; for (let x = -210 + R() * 10; x < 196;) { const t = pick({ cab: .46, small: li === 0, bus: li === 2 }); const L = TYPES[t.replace(/^x/, '')].L; x += L / 2; put(t, x, -j * BLOCK + s * lz + (R() - .5) * .2, s > 0 ? Math.PI / 2 : -Math.PI / 2, { v: [s * v, 0], wrap: 210 }); x += L / 2 + 5 + R() * (near ? 13 : 20); } } });
  // long static shadows: queued and parked cars go into the sun map
  const still = all.filter((c) => !c.vx && !c.path && (!game || c.parked)), cast = TN.map((k, i) => { const S = new Swarm(null); for (const c of still) if (c.ty === i) S.add(c.x, 0, c.z, c.ry, 1, [0, 0, 0, 0], [0, 0, 0, 0]); return S.casters(carGeo(k, 1)); }).filter(Boolean); cast.forEach((m) => group.add(m));

  // ---- everybody else obeys the signals: a tile of 4 x 4 blocks for the whole grid, and in the game the main street too
  const sim = new Sim(), main = game ? mainSim(all, put) : null;
  const H1 = new Float64Array(1); // colour and trade of a simulated car, different in every tile
  const look = (ty, cab, o) => { const h = H1[0], a = fr(h * 137.31), b = fr(h * 971.7), c = fr(h * 3571.3); o.cab = cab; if (cab) { o.col = YEL; o.kind = 1; } else if (ty === VAN || ty === BOX) { o.col = a < .72 ? W0 : a < .86 ? W1 : W2; o.kind = ty === BOX || b < .8 ? 2 + Math.floor(c * 6) : 0; } else if (ty === BUS) { o.col = W3; o.kind = 0; } else { o.col = PAL[Math.floor(a * (ty === FSUV ? 4 : PAL.length))]; o.kind = 0; } return o; }; const W0 = [.60, .60, .58], W1 = [.40, .40, .38], W2 = [.13, .16, .22], W3 = [.5, .5, .5], Q = { col: YEL, kind: 0, cab: 0 };
  // direction and looks of a car are remembered: they are worked out again only when it turns or when another tile shows it
  const HH = new Float64Array(sim.x.length).fill(1e9), HC = new Float64Array(sim.x.length), HS = new Float64Array(sim.x.length), KEY = new Float64Array(sim.x.length << 6).fill(.5), SEED = new Float64Array(KEY.length), PAINT = new Array(KEY.length).fill(null), JOB = new Int8Array(KEY.length);
  const segCars = (s) => { const b = (mod(s.k, KT) * JT + mod(s.j, JT)) * 2 + (s.ax === 'x' ? 1 : 0), a = sim.a, cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    for (let i = sim.head[b]; i >= 0; i = sim.next[i]) { const L = sim.lanes[sim.lane[i]]; if (s.k === 0 && s.ax === 'z' && L.ax === 'z') continue; // the main street has its own cars
      const x0 = sim.px[i] + (sim.x[i] - sim.px[i]) * a, z0 = sim.pz[i] + (sim.z[i] - sim.pz[i]) * a, tx = Math.round((cx - sim.x[i]) / LX), tz = Math.round((cz - sim.z[i]) / LZ), x = x0 + tx * LX, z = z0 + tz * LZ; if (!game && L.ax === 'x' && Math.abs(x) < 212 && s.j <= 14) continue;
      const dx = x - eye.x, dz = z - eye.z, d2 = (dx * dx + dz * dz + eye.y * eye.y) * eye.k2; if (d2 > 1.6e7 || !sphereIn(x, .8, z, d2 < 72900 ? 32 : 8)) continue;
      const h = sim.ph[i] + (sim.h[i] - sim.ph[i]) * a, br = sim.brk[i] > 0 ? 1 : 0, ty = sim.type[i], u = tx - sim.wx[i], w = -tz + sim.wz[i]; if (h !== HH[i]) { HH[i] = h; HC[i] = Math.cos(h); HS[i] = Math.sin(h); }
      const e = i << 6 | (u & 7) << 3 | (w & 7), tag = u * 4096 + w; if (KEY[e] !== tag) { KEY[e] = tag; SEED[e] = H1[0] = hash(i, u, w + 311); look(ty, sim.cab[i], Q); PAINT[e] = Q.col; JOB[e] = Q.kind; }
      const col = PAINT[e]; A[0] = x; A[2] = z; A[3] = HC[i]; A[4] = HS[i]; A[8] = col[0]; A[9] = col[1]; A[10] = col[2]; A[11] = JOB[e]; A[12] = (sim.x[i] - sim.px[i]) / DT; A[13] = (sim.z[i] - sim.pz[i]) / DT; A[14] = br + 2 * (sim.blink[i] || 1); A[15] = SEED[e]; draw(ty, sim.cab[i], 1, 1, br); } };

  // ---- parked cars belong to the furniture of a street segment
  const parked = streets.use({ far: 900, put(q, o) { for (let i = 0; i < REC; i++) A[i] = q[o + i]; A[12] = A[13] = 0; A[14] = q[o + 12] + 2 * (q[o + 13] > 1 ? q[o + 13] : 6); draw(q[o + 5] | 0, q[o + 6] | 0, q[o + 13] > 1 ? 1 : 0, 0, q[o + 12] > .5 ? 1 : 0); } });
  streets.gen.push((slot, s, r) => { if (s.ax === 'z' && s.k === 0) return; const O = { col: YEL, kind: 0, cab: 0 };
    const park = (a0, a1, pos) => { let a = a0 + r() * 3; while (a < a1 - 5) { if (r() < .17) { a += 4 + r() * 6; continue; } const q = r(), ty = q < .30 ? 0 : q < .60 ? 1 : q < .70 ? 2 : q < .86 ? 3 : q < .95 ? VAN : BOX, L = TT[ty].L; if (a + L > a1) break; const h = r(), cab = ty < CABS && r() < .06, hz = (ty === VAN || ty === BOX) && r() < .4; H1[0] = h; look(ty, cab, O); pos(a + L / 2, (r() - .5) * .16, (r() - .5) * .03, ty, h, O, hz ? 4 : 1); a += L + .7 + r() * 1.3; } };
    const rec = (x, z, ry, ty, h, o, code) => slot.add(parked, x, 0, z, ry, [...o.col, o.kind], [0, code, 0, h], ty, o.cab ? 1 : 0, 0);
    if (s.ax === 'z') { const X = s.k * COL, dir = s.k & 1 ? -1 : 1; for (const e of [-1, 1]) park(19.5, BLOCK - 19.5, (a, u, y, ty, h, o, c) => rec(X + e * (PARK_S + u), -s.j * BLOCK - a, (dir > 0 ? 0 : Math.PI) + y, ty, h, o, c)); }
    else { const Z = -s.j * BLOCK; for (const e of [-1, 1]) { // the kerb behind every other junction stays free for buses and taxis
      const k0 = e > 0 ? s.k : s.k + 1, bay = mod(k0, 2) === 1, a0 = (k0 % 4 === 0 ? 20 : 15), a1 = COL - ((k0 + e) % 4 === 0 ? 20 : 14.5); park(bay ? BAY + 21 : a0, a1, (a, u, y, ty, h, o, c) => { const x = k0 * COL + e * a; if (game || s.j < -9 || s.j > 14 || Math.abs(x) > 216) rec(x, Z + e * (LANES[2] + .42 + u), e * Math.PI / 2 + y, ty, h, o, c); }); } } }); // in the shot the scripted cross traffic drives in the kerb lane

  const tick = (t) => {
    for (let e = 0; e < all.length; e++) { const c = all[e]; if (c.sim >= 0 || !c.vx && !c.path) { const go = c.sim >= 0 && !main.hold[c.sim], u = (go ? main.x[c.sim] : c.x) - eye.x, w = (go ? main.z[c.sim] : c.z) - eye.z, d2 = (u * u + w * w + eye.y * eye.y) * eye.k2; if (d2 > 1.6e7 || !sphereIn(u + eye.x, .8, w + eye.z, d2 < 72900 ? 34 : 10)) continue; } let x = c.x, z = c.z, vx = c.vx, vz = 0, cs = c.c, n = c.n, br = c.brake, code = 0;
      if (c.sim >= 0 && !main.hold[c.sim]) { const i = c.sim, a = main.a; x = main.px[i] + (main.x[i] - main.px[i]) * a + c.dx; z = main.pz[i] + (main.z[i] - main.pz[i]) * a; vx = (main.x[i] - main.px[i]) / DT; vz = (main.z[i] - main.pz[i]) / DT; const h = main.ph[i] + (main.h[i] - main.ph[i]) * a; cs = Math.cos(h); n = Math.sin(h); br = main.brk[i] > 0 ? 1 : 0; code = main.blink[i] || 1; }
      else if (vx) { x += vx * t; const W = c.wrap; x = ((x + W) % (2 * W) + 2 * W) % (2 * W) - W; }
      else if (c.path) { const dz = c.path(t); vz = (c.path(t + .01) - dz) / .01; br = vz !== 0 && Math.abs(vz) < 8.4 || t >= c.T0 ? 1 : 0; z += dz; }
      A[0] = x; A[2] = z; A[3] = cs; A[4] = n; A[8] = c.col[0]; A[9] = c.col[1]; A[10] = c.col[2]; A[11] = c.kind; A[12] = vx; A[13] = vz; A[14] = c.parked && !br ? 12 : br + 2 * code; A[15] = c.seed; draw(c.ty, c.cab ? 1 : 0, c.parked ? 0 : 1, vx || vz || c.path || c.sim >= 0 ? 1 : 0, br); }
    /* from high up the haze swallows far cars: 12,000 of them cost 5 ms and changed no pixel anyone could see */ const far = (3200 - 1900 * Math.min(1, Math.max(0, (eye.y - 140) / 260))) / Math.sqrt(eye.k2);
    for (let i = 0; i < streets.nv; i++) if (streets.vis[i].d < far) segCars(streets.vis[i]); };
  const run = (t) => { sim.run(t); if (main) main.run(t); };
  return { tick, run, all, sim, main, cast, fx };
}

// the main street of the game starts as the queue of the shot. Nobody moves before the light turns green
function mainSim(all, put) {
  const J0 = -9, ROWS = 52, N = ROWS * BLOCK; return new Sim({ rows: ROWS, j0: J0, cars(S) {
    const ln = {}; for (const s of [1, -1]) for (const li of [0, 1]) ln[s + '' + li] = S.addLane('z', 0, -s, s * LANES[li], N, 1 - li, J0, ROWS);
    const at = (s, z) => mod(s > 0 ? -z - J0 * BLOCK : z + (ROWS + J0) * BLOCK, N), bus = [];
    for (const c of all) if (c.lane) { const [s, li] = c.lane; if (li === 2) { bus.push(c); continue; } const i = S.car(ln[s + '' + li], at(s, c.z), c.ty, 0, c.cab ? 1 : 0); S.hold[i] = 1; c.sim = i; c.dx = c.x - s * LANES[li]; }
    // buses that stood at the kerb pull out when they find a gap
    for (const c of bus) { const s = c.lane[0], L = ln[s + '1'], i = S.car(L, at(s, c.z), c.ty, 0, 0); S.drop(L, i); S.st[i] = 3; S.lat[i] = LANES[2] - LANES[1]; S.wait[i] = 40 + (i % 7) * 6; S.hold[i] = 2; c.sim = i; c.dx = c.x - s * LANES[2]; }
    const R = rng(977); for (let j = 27; j < 27 + ROWS - 36; j++) for (const s of [1, -1]) for (const li of [0, 1]) { let a = 18 + R() * 6; while (a < 96) { const q = R(), ty = q < .5 ? 'sedan' : q < .8 ? 'csuv' : q < .9 ? 'mini' : 'xfsuv', T = TYPES[ty.replace('x', '')]; const c = put(R() < .45 || ty[0] === 'x' ? ty : 'x' + ty, s * LANES[li], s > 0 ? -(j + 1) * BLOCK + a : -j * BLOCK - a, s > 0 ? Math.PI : 0, { brake: 1, seed: R(), lane: [s, li] }), i = S.car(ln[s + '' + li], at(s, c.z), c.ty, 0, c.cab ? 1 : 0); S.hold[i] = 1; c.sim = i; c.dx = 0; a += T.L + 2 + R() * 14; } } } });
}
