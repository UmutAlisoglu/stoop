import * as THREE from 'three';
import { U, rng } from '../engine/core.js';
import { BLOCK } from '../city/city.js';
import { Swarm } from './street-kit.js';
import { TYPES, carGeo, carMat, taxiGear, decals } from './street-cars.js';
import { fxMaterials, fxQuad } from './street-road.js';

// taxis, private cars, fleet white, contractor whites
const PAL = [[.010, .010, .011], [.010, .010, .011], [.012, .012, .013], [.022, .023, .026], [.50, .50, .49], [.62, .62, .60], [.30, .31, .32], [.13, .135, .14], [.032, .045, .085], [.15, .014, .012], [.020, .045, .034], [.20, .19, .165], [.055, .06, .065]];
const YEL = [.80, .40, .016];
export const LANES = [1.6, 4.72, 7.75];

export function buildTraffic(group, fxg, td) {
  const R = rng(4242), dec = decals(); const sw = {}, gear = {}; const mats = {}; for (const k in TYPES) mats[k] = [carMat(k, dec), carMat(k, dec, true)];
  for (const k in TYPES) sw[k] = new Swarm([{ geo: carGeo(k, 0), mat: mats[k][0], to: 46, cap: 90 }, { geo: carGeo(k, 1), mat: mats[k][0], to: 130 }, { geo: carGeo(k, 2), mat: mats[k][1], to: 4000 }], { name: k });
  for (const k of ['sedan', 'csuv', 'mini']) for (const ad of [0, 1]) gear[k + ad] = new Swarm([{ geo: taxiGear(TYPES[k], ad, 0), mat: mats[k][0], to: 46, cap: 90 }, { geo: taxiGear(TYPES[k], ad, 1), mat: mats[k][0], to: 420 }], { name: 'gear' });
  const F = fxMaterials(td), fx = {}; for (const k in F) fx[k] = new Swarm([{ geo: fxQuad(), mat: F[k], to: k === 'shade' ? 270 : k === 'beam' ? 170 : 150 }], { name: 'fx-' + k, order: k === 'shade' ? -9 : -5 });
  const all = [], people = [];
  const pick = (o) => { const k = R(); if (k < (o.cab ?? .4)) { const q = R(); return ['sedan', 'csuv', 'mini'][q < .42 ? 0 : q < .80 ? 1 : 2]; } const q = R(); let t = q < .30 ? 'sedan' : q < .56 ? 'csuv' : q < .64 ? 'mini' : q < .82 ? 'fsuv' : q < .92 ? 'van' : q < .97 ? 'cab' : 'bus'; if (o.small && (t === 'cab' || t === 'bus')) t = 'fsuv'; if (t === 'bus' && !o.bus) t = 'cab'; return 'x' + t; };
  // a vehicle and every light it throws. (x,z) is the centre
  const put = (type, x, z, ry, o = {}) => { const cabby = type[0] !== 'x'; if (!cabby) type = type.slice(1); if (o.forceCab === false) { } const T = TYPES[type], seed = o.seed ?? R(), br = o.brake ?? 0; const v = o.v || [0, 0]; const cab = cabby && ['sedan', 'csuv', 'mini'].includes(type);
    let col = o.col || (cab ? YEL : type === 'van' || type === 'cab' ? (R() < .72 ? [.60, .60, .58] : R() < .5 ? [.40, .40, .38] : [.13, .16, .22]) : type === 'bus' ? [.5, .5, .5] : type === 'fsuv' ? PAL[Math.floor(R() * 4)] : PAL[Math.floor(R() * PAL.length)]); const kind = cab ? 1 : (type === 'cab' || type === 'van' && R() < .8) ? 2 + Math.floor(R() * 6) : 0;
    const f = [Math.sin(ry), Math.cos(ry)], at = (a) => [x + f[0] * a, z + f[1] * a]; const M = []; const reg = (S, a, y, aI, aT, r, ns) => { const p = at(a); const q = S.add(p[0], y, p[1], ry, 1, aI, aT, r, o.wrap || 0); q.off = [p[0] - x, p[1] - z]; if (ns) q.noShadow = 1; if (o.span) { q.z0 = o.span[0]; q.z1 = o.span[1]; } if (o.path) { q.path = o.path; } M.push(q); return q; };
    const sh = v[0] || v[1] || o.path; reg(sw[type], 0, 0, [...col, kind], [v[0], v[1], br, seed], T.L / 2 + 1); if (cab) reg(gear[type + (seed * 7.3 % 1 < .34 ? 1 : 0)], 0, 0, [...col, 1], [v[0], v[1], br, seed], 3, 1);
    const hx = T.W / 2 - .30, off = o.parked; reg(fx.shade, (T.zf + T.zr) / 2 * (type === 'cab' ? 0 : 1), 0, [0, .86, 0, 0], [v[0], v[1], T.W / 2, T.L / 2], T.L / 2 + 1, 1); if (sh) reg(fx.shade, 0, 0, [T.H, .80, 26, 0], [v[0], v[1], T.W / 2 - .06, T.L / 2], 28, 1);
    if (!off) { const hi = type === 'bus' || type === 'cab' ? 1.2 : 1; reg(fx.beam, T.zf, 0, [1, .82, .58, .30 * hi], [v[0], v[1], hx, .7], 26, 1); reg(fx.streak, T.zf - .1, 0, [1, .88, .70, 10], [v[0], v[1], hx, .74], 30, 1); const L0 = type === 'cab' ? -T.L / 2 : T.zr; const tq = reg(fx.streak, L0 + .05, 0, [1, .020, .008, br ? -13 : -2.5], [v[0], v[1], hx + .02, type === 'cab' ? .7 : .95], 30, 1), sp = reg(fx.spill, L0, 0, [1, .012, .004, br ? .55 : .09], [v[0], v[1], hx, 0], 7, 1); M.tail = [tq, sp]; }
    const car = { x, z, ry, L: T.L, W: T.W, type, cab, v, parts: M, o }; all.push(car); return car; };

  {
    for (let j = -9; j <= 26; j++) { const near = -j * BLOCK - 16.9, farZ = -(j + 1) * BLOCK + 16.9; // block between cross streets j and j+1
      for (const s of [1, -1]) LANES.forEach((lx, li) => { const go = s > 0 ? -1 : 1, front = s > 0 ? farZ : near, len = near - farZ, ry = s > 0 ? Math.PI : 0; const kerb = li === 2; const hero = j === 1 || j === 2 || j === 3;
        if (kerb && !(j === 1 && s < 0) && !(j === 2 && s > 0)) { // standing at the kerb: deliveries, double-parked black cars, gaps for hydrants
          let a = 2 + R() * 4, big = 3; while (a < len - 9) { big++; if (R() < .26) { a += 5 + R() * 5; continue; } const t = big > 4 && R() < .30 ? 'xcab' : big > 2 && R() < .16 ? 'xvan' : pick({ cab: .10, small: 1 }); if (t === 'xcab' || t === 'xvan') big = 0; const L = TYPES[t.replace(/^x/, '')].L; const hz = R() < .16; put(t, s * (lx + .42 + (R() - .5) * .16), front - go * (a + L / 2), ry + (R() - .5) * .035, { parked: 1, brake: hz ? 1 : 0 }); a += L + .7 + R() * 1.5; } return; }
        // signal queue, tight at the line and loosening toward the tail
        let a = .3 + R() * 1.2, n = 0; const want = kerb ? 4 : hero ? (li === 0 ? (s > 0 ? 9 : 12) : 13) : 5 + Math.floor(R() * 11); while (n < want && a < len - 13) { const bigOK = n > 0 && (li > 0 || !hero || s < 0); const t = kerb && n === 0 ? 'xbus' : pick({ cab: hero ? .50 : .40, small: !bigOK, bus: kerb || li === 1 }); const L = TYPES[t.replace(/^x/, '')].L; if (a + L > len - 8) break; put(t, s * (lx + (R() - .5) * .34), front - go * (a + L / 2), ry + (R() - .5) * .022, { brake: R() < .86 ? 1 : 0 }); a += L + 1.0 + R() * 1.5 + (n > 3 && R() < .24 ? 3 + R() * 6 : 0); n++; }
        // stragglers rolling up to the back of the queue and braking
        if (!kerb && hero && a < len - 30) { const T0 = 11.6 + R() * 5, D = 26 + R() * 22, stop = a + 3 + R() * 3; const t = pick({ cab: .6, small: 1 }), L = TYPES[t.replace(/^x/, '')].L; put(t, s * lx, front - go * (stop + L / 2), ry, { path: (q) => { const u = Math.max(0, T0 - q), v = 8.6, dec = 2.4, td_ = v / dec; const d = u < td_ ? .5 * dec * u * u : .5 * dec * td_ * td_ + v * (u - td_); return -go * d; }, T0, brake: 1 }); } }); }
    // cross traffic with a green light flows through every junction
    for (let j = -9; j <= 14; j++) LANES.forEach((lz, li) => { for (const s of [-1, 1]) { const v = 7.6 + li * .8 + R() * 1.2, near = j >= -1 && j <= 5; for (let x = -210 + R() * 10; x < 196;) { const t = pick({ cab: .46, small: li === 0, bus: li === 2 }); const L = TYPES[t.replace(/^x/, '')].L; x += L / 2; put(t, x, -j * BLOCK + s * lz + (R() - .5) * .2, s > 0 ? Math.PI / 2 : -Math.PI / 2, { v: [s * v, 0], wrap: 210 }); x += L / 2 + 5 + R() * (near ? 13 : 20); } } });
    // parallel avenues, seen only from altitude
    for (const X of [-104, 104, -208, 208, -312, 312]) for (const s of [-1, 1]) for (const l of [1.7, 4.9]) for (let z = 640; z > -1700;) { const t = pick({ cab: .42 }); const L = TYPES[t.replace(/^x/, '')].L; const zc = Math.round(z / BLOCK) * BLOCK; if (Math.abs(z - zc) > 16) put(t, X + s * l, z, s > 0 ? Math.PI : 0, { brake: R() < .55 ? 1 : 0 }); z -= L + 2 + R() * R() * 26; } }
  const swarms = [...Object.values(sw), ...Object.values(gear)]; for (const S of swarms) S.build(group); for (const S of Object.values(fx)) S.build(fxg);
  // long static shadows: queued and parked cars go into the sun map
  const cast = Object.entries(sw).map(([k, S]) => S.casters(carGeo(k, 1))).filter(Boolean); cast.forEach((m) => group.add(m));
  const movers = all.filter((c) => c.o.path); const tick = (t, cam, k) => {
    for (const m of cast) m.visible = !U.uShadowMap.value; if (!U.uShadowMap.value) return;
    for (const c of movers) { const p = c.o.path, dz = p(t), v = (p(t + .01) - dz) / .01, on = v !== 0 && Math.abs(v) < 8.4 || t >= c.o.T0 ? 1 : 0; for (const q of c.parts) { q.z = c.z + q.off[1] + dz; q.aT[1] = v; } c.parts[0].aT[2] = on; if (c.parts.tail) { c.parts.tail[0].aI[3] = on ? -13 : -2.5; c.parts.tail[1].aI[3] = on ? .55 : .09; } }
    for (const S of swarms) S.tick(t, cam, k); for (const S of Object.values(fx)) S.tick(t, cam, k); };
  return { tick, all, movers };
}
