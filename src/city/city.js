import { addHits } from './hits.js';
import * as THREE from 'three';
import { GB, Inst, M4 } from './geo.js';
import { rng, U, MAX_BOX, clamp, setBoxes } from '../engine/core.js';
import { L } from './textures.js';
import { solidMat, farMat, riverMat } from './materials.js';
import { ringBoxes } from './crowns.js';
import { kitModules, ID, STYLE } from './kit.js';
import { roofParts, trimParts } from './parts.js';
import { CityStream } from './stream.js';
import { Builder, buildBlocks } from './blocks.js';
import { buildAds } from './ads.js';
import { landmarkParts } from './landmarks.js';
import { FU } from './facade.js';
import { HALF, WALK, BLOCK } from './layout.js';
export { HALF, WALK, BLOCK };

// ---------------------------------------------------------------- hero building plan (right = +X side of the street)
// tier: [y0, y1, streetInset, backInset, zInset]
const T_BLUE = [.42, .62, .80], T_TEAL = [.38, .66, .66], T_BRONZE = [.80, .68, .54], T_GREY = [.60, .66, .72], T_CLEAR = [.62, .74, .78], T_MIRROR = [1.05, 1.16, 1.28], T_MIRROR2 = [1.22, 1.14, 1.04];
const HERO = [
  // intersection 0, start side
  { s: -1, z: [14, 60], st: 'deco', t: [1.0, .98, .94], tiers: [[0, 118, 0, 0, 0], [118, 322, 1.6, 6, 2], [322, 438, 7.5, 14, 6], [438, 486, 12, 17, 10], [486, 512, 15.5, 19, 14]], crown: 'copper', name: 'L0a' },
  { s: -1, z: [62, 106], st: 'curtain', t: T_TEAL, tiers: [[0, 402, 0, 0, 0]], name: 'L0b' },
  { s: 1, z: [14, 50], st: 'brick', t: [.95, .9, .86], tiers: [[0, 176, 0, 0, 0], [176, 236, 4.5, 6, 3], [236, 262, 9, 10, 7]], crown: 'parapet', wt: 2, name: 'R0a' },
  { s: 1, z: [52, 106], st: 'steel', t: T_BRONZE, tiers: [[0, 446, 0, 0, 0]], name: 'R0b', rig: 1 },
  // block 1: slender pair, then the two cantilevered glass towers that pinch the street to 8 m
  { s: -1, z: [-47, -14], st: 'granite', t: [1, .97, .95], tiers: [[0, 208, 0, 0, 0], [208, 296, 3.4, 5, 3], [296, 330, 8, 9, 7]], crown: 'copper', wt: 1, name: 'L1a' },
  { s: 1, z: [-47, -14], st: 'deco', t: [.98, .93, .86], tiers: [[0, 142, 0, 0, 0], [142, 262, 2.4, 5, 2], [262, 352, 6.5, 9, 5], [352, 384, 10.5, 12, 9]], crown: 'copper', wt: 1, name: 'R1a' },
  { s: -1, z: [-105, -49], st: 'curtain', t: T_MIRROR, tiers: [[0, 84, 0, 0, 0], [84, 306, -9.9, 0, 2], [306, 420, 2, 6, 4]], name: 'L1b', rig: 1 },
  { s: 1, z: [-105, -49], st: 'curtain', t: T_MIRROR2, tiers: [[0, 96, 0, 0, 0], [96, 340, -10.1, 0, 3], [340, 395, 3, 8, 6]], name: 'R1b' },
  // block 2: low masonry with fire escapes and rooftop tanks
  { s: -1, z: [-166, -134], st: 'brick', t: [1.05, .92, .84], tiers: [[0, 59, 0, 0, 0]], crown: 'cornice', wt: 1, fe: 1, name: 'L2a' },
  { s: -1, z: [-197, -167], st: 'deco', t: [.96, .95, .93], tiers: [[0, 74, 0, 0, 0], [74, 101, 4, 5, 3]], crown: 'copper', wt: 1, name: 'L2b' },
  { s: -1, z: [-226, -198], st: 'brick', t: [.78, .66, .62], tiers: [[0, 43, 0, 0, 0]], crown: 'cornice', wt: 1, fe: 1, name: 'L2c' },
  { s: 1, z: [-171, -134], st: 'granite', t: [.92, .92, .95], tiers: [[0, 82, 0, 0, 0]], crown: 'copper', wt: 1, name: 'R2a' },
  { s: 1, z: [-200, -172], st: 'brick', t: [1.0, .82, .72], tiers: [[0, 46, 0, 0, 0]], crown: 'cornice', wt: 1, fe: 1, name: 'R2b' },
  { s: 1, z: [-226, -201], st: 'curtain', t: T_CLEAR, tiers: [[0, 128, 0, 0, 0]], name: 'R2c' },
  // block 3
  { s: -1, z: [-292, -254], st: 'deco', t: [.98, .94, .88], tiers: [[0, 86, 0, 0, 0], [86, 132, 4, 5, 4], [132, 150, 9, 9, 8]], crown: 'copper', wt: 1, marquee: 1, name: 'L3a' },
  { s: -1, z: [-320, -293], st: 'brick', t: [.92, .78, .70], tiers: [[0, 40, 0, 0, 0]], crown: 'cornice', wt: 1, fe: 1, name: 'L3b' },
  { s: -1, z: [-346, -321], st: 'steel', t: T_GREY, tiers: [[0, 92, 0, 0, 0]], name: 'L3c' },
  { s: 1, z: [-286, -254], st: 'brick', t: [.86, .74, .68], tiers: [[0, 52, 0, 0, 0]], crown: 'cornice', wt: 1, fe: 1, name: 'R3a' },
  { s: 1, z: [-318, -287], st: 'granite', t: [.9, .88, .86], tiers: [[0, 72, 0, 0, 0], [72, 96, 4, 4, 4]], crown: 'copper', wt: 1, name: 'R3b' },
  { s: 1, z: [-346, -319], st: 'curtain', t: T_TEAL, tiers: [[0, 118, 0, 0, 0]], name: 'R3c' },
];

const DEPTH = 46; // hero lots run from |x|=14 to |x|=60

export function buildCity() {
  const group = new THREE.Group(); const R = rng(77);
  const boxes = []; const S = {}; kitModules().forEach((d) => (S[d.name] = d)); const stream = new CityStream(group), casters = [];
  const solids = new GB(); // unique, non-instanced masonry: slabs, cornices, crowns
  // raised battens running up a sheet-metal roof, so copper crowns read as seamed plate
  const seams = (x0, z0, x1, z1, y, [[o0, h0], [o1, h1]], step) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const rise = h1 - h0, run = o0 - o1, l = Math.hypot(rise, run), ny = run / l, nr = rise / l, H = .09, W = .035;
    for (let sd = 0; sd < 4; sd++) { const ax = sd % 2 === 0, sg = sd < 2 ? 1 : -1; const hw0 = (ax ? x1 - x0 : z1 - z0) / 2 + o0, hw1 = hw0 - o0 + o1, d0 = (ax ? z1 - z0 : x1 - x0) / 2 + o0, d1 = d0 - o0 + o1; const n = Math.max(2, Math.round(2 * hw1 / step));
      const P = (a, d, h, up) => { const dd = sg * (d + up * nr), yy = y + h + up * ny; return ax ? [cx + a * sg, yy, cz + dd] : [cx + dd, yy, cz - a * sg]; };
      const lay = Math.max(2, Math.round(l / 2.6)), mix = (a, b, f) => a + (b - a) * f; // sheets between battens, each aged a little differently, lapped in courses
      for (let i = 0; i < n; i++) for (let j = 0; j < lay; j++) { const f0 = j / lay, f1 = (j + 1) / lay, ta = -1 + 2 * i / n, tb = -1 + 2 * (i + 1) / n; const k = R(), v = .80 + .34 * k, br = R() < .10 ? .72 : 1; solids.set(L.COPPER, [v * (br < 1 ? 1.12 : 1), v * br, v * br * .98], .2, .9 + .3 * R()); const wa = mix(hw0, hw1, f0), wb = mix(hw0, hw1, f1), da = mix(d0, d1, f0), db = mix(d0, d1, f1), ha = mix(h0, h1, f0), hb = mix(h0, h1, f1); const e = R() * 9, u = R() * 9; solids.quad(P(ta * wa, da, ha, .035), P(tb * wa, da, ha, .035), P(tb * wb, db, hb, .012), P(ta * wb, db, hb, .012), undefined, [[u, e], [u + .7, e], [u + .7, e + 2.4], [u, e + 2.4]], [.55, .55, 1, 1]); }
      solids.set(L.COPPER, [.62, .66, .66], .2, 1);
      for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n, a0 = t * hw0, a1 = t * hw1; const T = (v) => ax ? [v * sg, 0, 0] : [0, 0, -v * sg];
        solids.quad(P(a0 - W, d0, h0, H), P(a0 + W, d0, h0, H), P(a1 + W, d1, h1, H), P(a1 - W, d1, h1, H)); solids.quad(P(a0 + W, d0, h0, H), P(a0 + W, d0, h0, 0), P(a1 + W, d1, h1, 0), P(a1 + W, d1, h1, H), T(1)); solids.quad(P(a0 - W, d0, h0, 0), P(a0 - W, d0, h0, H), P(a1 - W, d1, h1, H), P(a1 - W, d1, h1, 0), T(-1)); } } };
  const faces = []; const props = {}; const prop = (k) => (props[k] = props[k] || new Inst());
  const steam = [], roofs = [], signs = [], ledges = [], crowns = []; /* crowns: collision boxes of pointed tops and thick masts */
  const solid = stream.solid, glass = stream.glass;

  // extra blocks continuing the hero treatment down the street
  const plan = HERO.slice(); const autoSt = ['brick', 'deco', 'granite', 'curtain', 'steel', 'brick', 'deco'];
  for (let j = 3; j <= 6; j++) for (const s of [-1, 1]) { let z = -j * 120 - 14; const end = -j * 120 - 106; while (z > end + 12) { let w = 20 + R() * 20; if (z - w < end + 14) w = z - end; const st = autoSt[Math.floor(R() * autoSt.length)]; const gl = st === 'curtain' || st === 'steel'; const h = gl ? 70 + R() * 90 : 34 + R() * R() * 120;
    plan.push({ s, z: [z - w + .8, z], st, t: gl ? [T_BLUE, T_TEAL, T_GREY, T_BRONZE][Math.floor(R() * 4)] : [.8 + R() * .25, .75 + R() * .2, .68 + R() * .22], tiers: h > 80 && !gl ? [[0, h * .7, 0, 0, 0], [h * .7, h, 4, 5, 3]] : [[0, h, 0, 0, 0]], crown: gl ? null : st === 'brick' ? 'cornice' : 'copper', wt: gl ? 0 : 1, fe: st === 'brick' ? 1 : 0, far: j > 4 }); z -= w; } }

  const placeFace = (st, seed, tint, layer, o, ang, width, y0, y1, bayOff) => { // o = left-bottom corner of the face seen from outside
    const d = S[st]; const n = Math.max(1, Math.round(width / d.W)), sx = width / (n * d.W), nf = Math.max(1, Math.round((y1 - y0) / d.H)), sy = (y1 - y0) / (nf * d.H); const A = new Inst(); const c = Math.cos(ang), s = Math.sin(ang); const f0 = Math.round(y0 / d.H);
    for (let f = 0; f < nf; f++) for (let b = 0; b < n; b++) { const x = b * d.W * sx; A.add(M4(o[0] + x * c, y0 + f * d.H * sy, o[2] - x * s, ang, sx, sy, 1), [b + bayOff, f + f0, seed, d.W], [tint[0], tint[1], tint[2], d.glass || -layer]); }
    // split tall faces so frustum culling has something to work with
    faces.push([st, A]);
  };

  plan.forEach((b, bi) => {
    const seed = (bi * .6180339) % 1, s = b.s, d = S[b.st]; const zc = (b.z[0] + b.z[1]) / 2; const masonry = !d.glass; const tint = b.t; const wallCol = masonry ? tint : [.5, .5, .5];
    const layer = b.st === 'deco' ? L.LIME : b.st === 'granite' ? L.GRANITE : b.st === 'brick' ? L.BRICK : L.METAL, common = [.90, .80, .72, L.BRICK];
    b.tiers.forEach((t, ti) => {
      const [y0, y1, si, bk, zi] = t; const xs = s * (HALF + si), xb = s * (HALF + DEPTH - bk); const x0 = Math.min(xs, xb), x1 = Math.max(xs, xb), z0 = b.z[0] + zi, z1 = b.z[1] - zi; const last = ti === b.tiers.length - 1;
      boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1], style: d.glass ? 0 : 1, seed });
      const ground = ti === 0 ? 5.2 : y0;
      // bottom of an overhang
      if (si < 0) { solids.set(L.METAL, [.5, .5, .52], .6, 1); solids.box(x0, y0 - .5, z0, x1, y0, z1, 'xXyzZ'); }
      const split = (st, o, ang, w, a, c, off) => { let y = a; const step = d.H * 24; while (y < c - .1) { const e = c - y < step * 1.4 ? c : y + step; placeFace(st, seed, tint, layer, o, ang, w, y, e, off); y = e; } };
      if (s < 0) { split(b.st, [x1, 0, z1], Math.PI / 2, z1 - z0, ground, y1, 0); if (ti === 0) placeFace('shop', seed, tint, layer, [x1, 0, z1], Math.PI / 2, z1 - z0, 0, 5.2, 0); }
      else { split(b.st, [x0, 0, z0], -Math.PI / 2, z1 - z0, ground, y1, 0); if (ti === 0) placeFace('shop', seed, tint, layer, [x0, 0, z0], -Math.PI / 2, z1 - z0, 0, 5.2, 0); }
      split(b.st, [x0, 0, z1], 0, x1 - x0, ground, y1, 40); if (ti === 0) placeFace('shop', seed, tint, layer, [x0, 0, z1], 0, x1 - x0, 0, 5.2, 40);
      if (!b.far) { split(b.st, [x1, 0, z0], Math.PI, x1 - x0, ground, y1, 80); }
      // corner piers + inner core (keeps light out, closes the volume)
      const cw = masonry ? .7 : .22; solids.set(layer, masonry ? tint : [.35, .36, .38], masonry ? 0 : .7);
      const cp = masonry ? .34 : .14; for (const [cx, cz] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) solids.box(cx - (cx === x0 ? cp : cw), y0, cz - (cz === z0 ? cp : cw), cx + (cx === x0 ? cw : cp), y1, cz + (cz === z0 ? cw : cp), 'xXzZ');
      { const f = ID[b.st], rear = masonry && ti === 0 ? ID.rear : f, sh = ti ? -1 : ID.shop; stream.tier({ x0, x1, y0, y1, z0, z1, seed, layer, tint, glass: d.glass, hero: 1, roof: -1, gh: ti ? 0 : 5.2, rear: common, sides: s < 0 ? [f, rear, f, f] : [rear, f, f, f], base: s < 0 ? [sh, ti ? -1 : ID.service, sh, sh] : [ti ? -1 : ID.service, sh, sh, sh] }); }
      // roof slab and parapet of this tier
      const tar = R() < .5; solids.set(tar ? L.GRAVEL : L.TAR); solids.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
      const ph = masonry ? 1.15 : 1.5, pt = .38; solids.set(layer, wallCol, masonry ? 0 : .5); const ring = (a, c, e, f) => solids.box(a, y1 - .1, c, e, y1 + ph, f);
      ring(x0 - .02, z1 - pt, x1 + .02, z1 + .02); ring(x0 - .02, z0 - .02, x1 + .02, z0 + pt); ring(x0 - .02, z0 + pt, x0 + pt, z1 - pt); ring(x1 - pt, z0 + pt, x1 + .02, z1 - pt);
      if (masonry) { const cop = b.crown === 'copper'; const cb = y1 + ph - 1.35; solids.set(cop ? L.COPPER : L.LIME, cop ? [1, 1, 1] : [.8, .78, .74], cop ? .25 : 0);
        if (last || cop) solids.ring(x0, z0, x1, z1, cb, [[.02, 0], [.20, .06], [.24, .30], [.52, .46], [.86, .62], [.92, .84], [1.02, .90], [1.02, 1.12], [.90, 1.16], [.30, 1.36], [-.3, 1.42], [-.40, 1.42], [-.40, 1.30]]);
        else solids.ring(x0, z0, x1, z1, cb + .2, [[.02, 0], [.22, .1], [.30, .5], [.42, .56], [.42, .9], [.3, .95], [-.38, 1.16]]);
        if (last || cop) { const dn = new Inst(); for (let z = z0 + .3; z < z1; z += .72) prop('dentil' + (cop ? 'C' : 'L')).add(M4(s < 0 ? x1 : x0, cb + .1, z, s < 0 ? 0 : Math.PI), [0, 0, seed, 0]); for (let x = x0 + .3; x < x1; x += .72) prop('dentil' + (cop ? 'C' : 'L')).add(M4(x, cb + .1, z1, -Math.PI / 2), [0, 0, seed, 0]); } }
      if (ti === 0) { solids.set(L.LIME, [.8, .78, .74]); if (masonry) solids.ring(x0, z0, x1, z1, 5.05, [[.02, 0], [.3, .1], [.38, .35], [.5, .4], [.5, .58], [.02, .7]]); else solids.set(L.METAL, [.3, .3, .31], .8).ring(x0, z0, x1, z1, 5.05, [[.02, 0], [.2, .02], [.2, .5], [.02, .52]]); }
      roofs.push({ x0, x1, y: y1, z0, z1, s, last, b, ti, si });
      if (b.name === 'L0a' && ti === 1) ledges.push({ x: x1, y: y1 + ph + .07, z0: z0 + 1, z1: z1 - 1 });
    });
    // art deco crown
    const top = b.tiers[b.tiers.length - 1]; const xs = s * (HALF + top[2]), xb = s * (HALF + DEPTH - top[3]); const x0 = Math.min(xs, xb), x1 = Math.max(xs, xb), z0 = b.z[0] + top[4], z1 = b.z[1] - top[4], y = top[1];
    if (b.name === 'L0a') { /* copper lantern: it narrows from the oblong tower to a point, so both half widths are given at every height */
      const X = (x0 + x1) / 2, Z = (z0 + z1) / 2, a = (x1 - x0) / 2 - 1.5, c = (z1 - z0) / 2 - 1.5, lv = [[a, c, 0], [a, c, 4], [a * .8, c * .8, 6], [a * .44, c * .36, 26], [a * .37, c * .30, 26], [a * .37, c * .30, 34], [a * .30, c * .23, 36], [.3, .3, 52]], at = ([hx, hz, h], k) => [X + [-hx, hx, hx, -hx][k], y + h, Z + [hz, hz, -hz, -hz][k]]; solids.set(L.COPPER, [1, 1, 1], .25);
      for (let k = 0; k < lv.length - 1; k++) { const A = lv[k], B = lv[k + 1]; for (let q = 0; q < 4; q++) solids.quad(at(A, q), at(A, (q + 1) % 4), at(B, (q + 1) % 4), at(B, q)); if (B[2] - A[2] > 15) for (let q = 0; q < 4; q++) { const n = Math.max(2, Math.round(Math.hypot(at(A, q)[0] - at(A, (q + 1) % 4)[0], at(A, q)[2] - at(A, (q + 1) % 4)[2]) / 1.1)), mix = (P, Q, t) => P.map((v, i) => v + (Q[i] - v) * t); for (let r = 0; r <= n; r++) solids.tube(mix(at(A, q), at(A, (q + 1) % 4), r / n), mix(at(B, q), at(B, (q + 1) % 4), r / n), .09, .05, 4, false); }
        const m = Math.max(1, Math.ceil((A[0] - B[0]) / .8)); if (B[2] > A[2]) for (let r = 0; r < m; r++) { const t = (r + .5) / m, hx = A[0] + (B[0] - A[0]) * t, hz = A[1] + (B[1] - A[1]) * t; crowns.push({ min: [X - hx, y + A[2] + (B[2] - A[2]) * r / m, Z - hz], max: [X + hx, y + A[2] + (B[2] - A[2]) * (r + 1) / m, Z + hz], style: 1, seed, rim: 0, thin: true }); } }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; solids.set(L.METAL, [.6, .6, .6], .9).tube([cx, y + 48, cz], [cx, y + 92, cz], .6, .07, 10); ringBoxes(cx, cz, cx, cz, y, [[.6, 48], [.35, 70], [.16, 86]], { seed }, crowns);
      for (const [fx, fz] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) { solids.set(L.LIME, tint).box(fx - .8, y, fz - .8, fx + .8, y + 7, fz + .8).box(fx - .5, y + 7, fz - .5, fx + .5, y + 9.5, fz + .5); ringBoxes(fx, fz, fx, fz, y, [[.8, 0], [.8, 7], [.5, 7], [.5, 9.5]], { seed }, crowns); } }
    if (b.name === 'R1a') { const prof = [[0, 0], [0, 3], [-5, 14], [-5.4, 14], [-5.4, 18], [-7, 25]]; ringBoxes(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, prof, { seed }, crowns); solids.set(L.COPPER, [1, 1, 1], .25).ring(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, prof); seams(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, [[0, 3], [-5, 14]], .85); seams(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, [[-5.4, 18], [-7, 25]], .85); }
  });

  // ---------------------------------------------------------------- rooftop life
  const roofGeo = roofParts();
  // roof clutter has its own random stream so that adding to it never reshuffles the rest of the city
  let rq = 91; const Q = () => { rq = (rq * 16807) % 2147483647; return rq / 2147483647; }; for (let i = 0; i < 8; i++) Q();
  // plant room: panelled box with real louvre blades, doors, a lipped roof and exhaust stacks
  const plant = (x0, z0, x1, z1, y, h) => {
    const P = [.50, .50, .49], top = y + h; solids.set(L.METAL, P, .35, 1.25).box(x0, y, z0, x1, top, z1, 'xXzZ'); solids.set(L.TAR).quad([x0, top - .35, z1], [x1, top - .35, z1], [x1, top - .35, z0], [x0, top - .35, z0], [0, 1, 0]);
    solids.set(L.METAL, [.62, .61, .58], .4, 1.1); for (const [a, c, e, f] of [[x0 - .12, z1 - .22, x1 + .12, z1 + .12], [x0 - .12, z0 - .12, x1 + .12, z0 + .22], [x0 - .12, z0 + .22, x0 + .22, z1 - .22], [x1 - .22, z0 + .22, x1 + .12, z1 - .22]]) solids.box(a, top - .3, c, e, top + .22, f);
    const side = (len, at) => { const n = Math.max(2, Math.round(len / 4.6)), W = len / n; for (let i = 0; i < n; i++) { const a = i * W + .28, b = (i + 1) * W - .28, k = Q();
      solids.set(L.METAL, [.30, .30, .30], .3, 1.4); at(a - .28, y, a - .16, top - .3, .09, 'xXyYzZ'); if (k < .62) { solids.set(L.METAL, [.045, .045, .05], 0, 1.8); at(a, y + h * .22, b, top - .55, .012, 'xXyYzZ'); solids.set(L.METAL, [.44, .44, .43], .45, 1.15); for (let v = y + h * .22 + .1; v < top - .6; v += .30) at(a, v, b, v + .10, .15, 'xXyYzZ'); }
      else if (k < .80) { solids.set(L.METAL, [.20, .11, .08], .1, 1.5); at(a + .5, y, a + 1.7, y + 2.2, .07, 'xXyYzZ'); solids.set(L.METAL, [.9, .85, .7], .2, 1.2); at(a + .8, y + 2.5, a + 1.3, y + 2.68, .2, 'xXyYzZ'); } } };
    side(x1 - x0, (u0, v0, u1, v1, o, f) => { solids.box(x0 + u0, v0, z1, x0 + u1, v1, z1 + o, f); solids.box(x0 + u0, v0, z0 - o, x0 + u1, v1, z0, f); }); side(z1 - z0, (u0, v0, u1, v1, o, f) => { solids.box(x1, v0, z0 + u0, x1 + o, v1, z0 + u1, f); solids.box(x0 - o, v0, z0 + u0, x0, v1, z0 + u1, f); });
    for (let i = 0; i < 3; i++) { const x = x0 + (x1 - x0) * (.12 + .1 * i), z = z0 + (z1 - z0) * .8; solids.set(L.RUST, [1.6, 1.5, 1.4], .5).tube([x, top - .4, z], [x, top + 2.6 + Q(), z], .24, .24, 12); }
  };
  // pipe runs on sleepers, paver walk, skylights and patched sheets
  const clutter = (x0, z0, x1, z1, y, n) => {
    const w = x1 - x0, d = z1 - z0; for (let i = 0; i < n; i++) { const al = Q() < .5, r = .05 + Q() * .10, gas = Q() < .35; const px = x0 + w * (.08 + .84 * Q()), pz = z0 + d * (.08 + .84 * Q()), Lx = al ? w * (.25 + .4 * Q()) : 0, Lz = al ? 0 : d * (.25 + .4 * Q()); const ex = Math.min(x1 - .7, px + Lx), ez = Math.min(z1 - .7, pz + Lz), h = y + .20 + r;
      for (let k = 0; k < 1 + Math.floor(Q() * 3); k++) { const o = k * (r * 2 + .10); solids.set(gas ? L.METAL : L.RUST, gas ? [.72, .52, .10] : [1.5, 1.45, 1.4], .3, 1.2); const A = [px + (al ? 0 : o), h, pz + (al ? o : 0)], B = [ex + (al ? 0 : o), h, ez + (al ? o : 0)]; solids.tube(A, B, r, r, 8).tube(B, [B[0], y, B[2]], r, r, 8); }
      solids.set(L.WOOD, [.8, .8, .8]); const len = al ? ex - px : ez - pz; for (let u = .4; u < len; u += 2.4) { if (al) solids.box(px + u - .07, y, pz - .3, px + u + .07, y + .2, pz + .7); else solids.box(px - .3, y, pz + u - .07, px + .7, y + .2, pz + u + .07); } }
    const wz = z0 + d * (.2 + .6 * Q()); solids.set(L.PAVE, [1.25, 1.22, 1.15], 0, 1.05); for (let x = x0 + .8; x < x1 - 1.2; x += .66) { const j = (Q() - .5) * .05; solids.box(x, y, wz + j, x + .60, y + .055, wz + .60 + j, 'xXYzZ'); }
    for (let i = 0; i < Math.max(2, w * d / 110); i++) { const a = x0 + 1 + (w - 4) * Q(), b = z0 + 1 + (d - 4) * Q(), k = Q(); solids.set(L.TAR, k < .5 ? [.55, .55, .56] : [2.6, 2.5, 2.4], 0, k < .5 ? .72 : 1.05).quad([a, y + .012, b + 1 + 2 * k], [a + 1.2 + 2.2 * Q(), y + .012, b + 1 + 2 * k], [a + 1.2 + 2.2 * k, y + .012, b], [a, y + .012, b], [0, 1, 0]); }
    if (w * d > 130) { const a = x0 + w * (.25 + .4 * Q()), b = z0 + d * (.15 + .5 * Q()), l = 3.4 + 2.6 * Q(); solids.set(L.METAL, [.42, .43, .42], .5, 1.1).box(a - .1, y, b - .1, a + 2.3, y + .42, b + l + .1, 'xXzZ'); solids.set(L.METAL, [.07, .10, .11], .1, .22); solids.quad([a - .1, y + .42, b + l], [a + 1.1, y + 1.15, b + l], [a + 1.1, y + 1.15, b], [a - .1, y + .42, b], [-.52, .85, 0]).quad([a + 1.1, y + 1.15, b + l], [a + 2.3, y + .42, b + l], [a + 2.3, y + .42, b], [a + 1.1, y + 1.15, b], [.52, .85, 0]); solids.set(L.METAL, [.5, .5, .49], .5, 1.1); for (let u = 0; u <= l + .01; u += l / 5) solids.box(a - .12, y + .4, b + u - .04, a - .04, y + .5, b + u + .04).tube([a - .1, y + .45, b + u], [a + 1.1, y + 1.18, b + u], .035, .035, 4).tube([a + 1.1, y + 1.18, b + u], [a + 2.3, y + .45, b + u], .035, .035, 4); }
  };
  roofs.forEach((r) => { const w = r.x1 - r.x0, d = r.z1 - r.z0; if (r.b.name === 'L0a' && r.last) return; const visible = r.last || r.si >= 0; if (!visible) return; const next = r.b.tiers[r.ti + 1];
    if (!r.last) { const lx = Math.abs(r.b.tiers[r.ti + 1][2] - r.si); if (lx < 3 || r.b.name === 'L0a') return; const x = r.s * (HALF + r.si + lx * .5); for (let z = r.z0 + 4; z < r.z1 - 4; z += 6 + R() * 6) { const k = R(); prop(k < .5 ? 'vent' : 'hvac').add(M4(x, r.y, z, Math.PI / 2, .7, .7, .7), [0, 0, R(), 0], [1, 1, 1, 1]); if (k < .3) steam.push({ p: [x, r.y + 1.4, z], size: 1.1, rate: 1, kind: 1 }); } return; }
    if (r.b.name === 'R1a') return;
    if (r.b.st === 'curtain' || r.b.st === 'steel') { // mechanical penthouse, cooling cells and a facade-access crane
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, h = r.y > 200 ? 9 : 5; R(); plant(cx + r.s * w * .06 - w * .2516, cz - d * .238, cx + r.s * w * .06 + w * .2516, cz + d * .238, r.y, h); clutter(r.x0 + .5, r.z0 + .5, r.x1 - .5, cz - d * .26, r.y, 3); clutter(r.x0 + .5, cz + d * .26, r.x1 - .5, r.z1 - .5, r.y, 3); for (let i = 0; i < 4; i++) prop('hvac').add(M4(cx + r.s * w * .06 + (i - 1.5) * w * .13, r.y + h, cz + d * .08, 0, 1.25, 1.25, 1.25), [0, 0, R(), 0]); prop('duct').add(M4(cx - r.s * w * .36, r.y, cz + d * .1, 0), [0, 0, R(), 0]); if (r.y > 200) prop('bmu').add(M4(cx - r.s * w * .36, r.y, r.z0 + d * .28, r.s > 0 ? Math.PI : 0), [0, 0, R(), 0]); }
    const sx = (u) => r.s * (Math.min(Math.abs(r.x0), Math.abs(r.x1)) + u * w); // u=0 at the street edge
    if (r.b.st !== 'curtain' && r.b.st !== 'steel') clutter(r.x0 + .5, r.z0 + .5, r.x1 - .5, r.z1 - .5, r.y, 5);
    for (let i = 0; i < (r.b.wt || 0); i++) { const k = .85 + R() * .25, u = .16 + R() * .1, z = r.z0 + d * (i ? .74 : .3 + R() * .2); prop('tower').add(M4(sx(u), r.y, z, R() * 6, k, k, k), [0, 0, R(), 0], [.8 + R() * .4, .8 + R() * .35, .8 + R() * .3, 1]); }
    const n = Math.round(w * d / 170); for (let i = 0; i < n; i++) { const u = .1 + R() * .8, z = r.z0 + 3 + R() * (d - 6), k = R(); const m = M4(sx(u), r.y, z, Math.floor(R() * 4) * Math.PI / 2); prop(k < .32 ? 'hvac' : k < .55 ? 'vent' : k < .68 ? 'duct' : k < .82 ? 'bulk' : k < .92 ? 'antenna' : 'vent').add(m, [0, 0, R(), 0]); if (k > .32 && k < .46) steam.push({ p: [sx(u), r.y + 1.7, z], size: 1.6, rate: 1, kind: 1 }); }
    if (r.b.fe) { const wall = r.s * HALF, len = r.b.z[1] - r.b.z[0], cols = len > 30 ? 2 : 1; for (let c = 0; c < cols; c++) { const zc = r.b.z[0] + len * (c + .5) / cols; for (let f = 1; f < Math.floor((r.y - 5.2) / 3.3); f++) { const y = 5.2 + f * 3.3 + .75; const flip = f % 2; const m = M4(wall, y, zc + (r.s < 0 ? 2.3 : -2.3), r.s < 0 ? Math.PI / 2 : -Math.PI / 2); if (flip) { m.multiply(new THREE.Matrix4().makeTranslation(4.6, 0, 0)).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); } prop(flip ? 'fireF' : 'fire').add(m, [0, 0, R(), 0]); } } }
    if (r.b.st === 'brick') { const rows = Math.floor((r.y - 6) / 3.3); for (let i = 0; i < rows * 3; i++) { const f = Math.floor(R() * rows), nb = Math.round((r.b.z[1] - r.b.z[0]) / 2.8), b = Math.floor(R() * nb); const bw = (r.b.z[1] - r.b.z[0]) / nb; prop('ac').add(M4(r.s * HALF, 5.2 + f * (r.b.tiers[0][1] - 5.2) / Math.round((r.b.tiers[0][1] - 5.2) / 3.3) + .97, r.b.z[0] + (b + .5) * bw, r.s < 0 ? Math.PI / 2 : -Math.PI / 2), [0, 0, R(), 0], [.7 + R() * .4, .7 + R() * .4, .7 + R() * .4, 1]); } }
  });
  // cedar tanks parked on setbacks and roof edges right beside the dive
  for (const [x, y, z, k] of [[HALF + 4.5 + 2.35, 236, 24, .84], [HALF + 4.5 + 2.35, 236, 38, .76], [HALF + 9 + 3.4, 262, 28, 1.05], [-HALF - 3.4 - 2.45, 296, -27, .82], [-HALF - 3.4 - 2.45, 296, -36, .74], [HALF + 2.4 + 2.2, 262, -23, .74], [HALF + 2.4 + 2.2, 262, -38, .7], [-HALF - 3.4, 59, -141, 1.05], [-HALF - 3.6, 43, -203, 1.0], [HALF + 3.6, 46, -178, 1.08], [HALF + 3.8, 82, -140, 1.1], [HALF + 3.6, 52, -260, 1], [-HALF - 3.4, 40, -298, 1]]) prop('tower').add(M4(x, y, z, x * 3.1, k, k, k), [0, 0, R(), 0], [.95 + R() * .3, .9 + R() * .25, .85 + R() * .2, 1]);
  roofGeo.fireF = roofGeo.fire;
  // window-washing rigs beside the flight path
  prop('rig').add(M4(HALF - .55 - .8, 366, 70, -Math.PI / 2), [0, 0, .2, 0]).add(M4(-HALF + .4, 330, 88, Math.PI / 2), [0, 0, .4, 0]).add(M4(-HALF + 9.9 + .3, 232, -62, Math.PI / 2), [0, 0, .7, 0]).add(M4(HALF + 3 - .5, 356, -62, -Math.PI / 2), [0, 0, .7, 0]);

  // ---------------------------------------------------------------- the rest of the city: data now, dressing when the camera comes near (lots.js, blocks.js, stream.js)
  const massing = []; FU.uAds.value = buildAds(); const builder = new Builder(stream, massing, crowns); buildBlocks(builder);
  // roof steam near the main street, 152 sources in all as ever: plumes take their shape from their index, so the ones in the street keep theirs
  { const near = massing.filter((b) => b.max[1] > 26 && b.max[1] < 420 && Math.abs(b.min[0]) < 520 && b.min[2] > -900 && b.max[0] - b.min[0] < 26 && b.max[1] - b.min[1] < 9).sort((a, b) => (a.seed * 7919) % 1 - (b.seed * 7919) % 1).slice(0, 152 - steam.length); for (const b of near) steam.push({ p: [(b.min[0] + b.max[0]) / 2, b.max[1] + 1, (b.min[2] + b.max[2]) / 2], size: 2.2, rate: 1, kind: 1 }); }
  // across the water: a low, hazy far shore so the city never just stops
  for (let i = 0; i < 900; i++) { const side = i % 3 === 0 ? (R() < .5 ? -1 : 1) : 0; const far = R(); const X = side ? side * (4300 + far * 2600) : (R() * 2 - 1) * 6200, Z = side ? 900 - R() * 7600 : -6500 - far * 2200; const tall = R() < .035; const h = tall ? 90 + R() * 130 : 14 + far * 46 + R() * 34, w = tall ? 34 + R() * 26 : 60 + R() * 190, d = tall ? 34 + R() * 26 : 60 + R() * 120; core2.add(M4(X, h / 2, Z, 0, w, h, d), [tall && R() < .5 ? 0 : 1 + (R() < .5), 0, R(), 0], [.7 + R() * .2, .68 + R() * .18, .62 + R() * .2, 1]); }
  // ---------------------------------------------------------------- assemble
  const dbl = solidMat({ side: THREE.DoubleSide }), hold = (m) => { casters.push(m); group.add(m); return m; }; // hold: only there to cast the shadows of the main street, the stream draws them afterwards
  { const fm = core2.mesh(new THREE.BoxGeometry(1, 1, 1), farMat(), 'far'); fm.frustumCulled = false; group.add(fm); }
  for (const [st, A] of faces) { hold(A.mesh(S[st].geo, solid, 'bay-' + st)); hold(A.mesh(S[st].pg, glass, 'glass-' + st)); }
  { // the unique masonry of the main street, one mesh per block so that it can be culled
    const g = solids.build(), I = g.index.array, P = g.attributes.position.array, bin = new Map(); for (let i = 0; i < I.length; i += 3) { const k = Math.floor(P[I[i] * 3 + 2] / BLOCK); if (!bin.has(k)) bin.set(k, []); bin.get(k).push(I[i], I[i + 1], I[i + 2]); }
    for (const t of bin.values()) { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(t); const box = new THREE.Box3(), v = new THREE.Vector3(); for (const i of t) box.expandByPoint(v.fromArray(P, i * 3)); q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, solid); m.name = 'hero'; m.renderOrder = -1; group.add(m); } }
  const K = (n, near, o = {}) => stream.kind(n, roofGeo[n], { near, ...o }), T = trimParts();
  K('tower', 85, { lite: roofGeo.towerL, far: 950 }); K('hvac', 75, { lite: roofGeo.hvacL, far: 520 }); for (const k of ['fire', 'fireF']) K(k, 62, { lite: roofGeo[k + 'L'], far: 330, mat: dbl }); K('ac', 60, { lite: roofGeo.acL, far: 260 }); 
  for (const [k, d] of Object.entries({ bulk: 700, duct: 420, vent: 240, antenna: 300, bmu: 900, rig: 700, dentilC: 260, dentilL: 260, chimney: 480, skylight: 420, pipes: 300, walk: 260, cooling: 620, cond: 260, stoop: 260, canopy: 260 })) K(k, d, k === 'rig' ? { mat: dbl } : {});
  for (const [k, d] of Object.entries({ parM: 1000, parG: 1000, parS: 700, corB: 500, corBq: 500, corT: 400, corTq: 400, corS: 400, corSq: 400, bandM: 350, bandG: 300, pierM: 1000, pierG: 700, dentil: 200, bracket: 200 })) stream.kind(k, T[k], { near: d });
  for (const k in props) { const l = props[k]; hold(l.mesh(roofGeo[k], k.startsWith('fire') || k === 'rig' ? dbl : solid, k)); for (let i = 0; i < l.n; i++) { const M = new THREE.Matrix4().fromArray(l.m, i * 16); addHits(k, M, builder.props); stream.block(l.m[i * 16 + 12], l.m[i * 16 + 14]).put(k, M, l.a.slice(i * 4, i * 4 + 4), l.t.slice(i * 4, i * 4 + 4)); } }
  stream.build({ ...landmarkParts(), crPyr: [roofGeo.crPyr], crWedge: [roofGeo.crWedge], crMast: [roofGeo.crMast] }); stream.casters = casters;

  { const river = new GB(); const X = 2785, Z0 = 640, Z1 = -4945, F = 15000, y = .35; for (const [a, b, c, d] of [[-F, F, -F, Z1], [-F, F, Z0, F], [-F, -X, Z1, Z0], [X, F, Z1, Z0]]) river.quad([a, y, d], [b, y, d], [b, y, c], [a, y, c], [0, 1, 0]); const m = new THREE.Mesh(river.build(), riverMat()); m.frustumCulled = false; group.add(m); }
  const hero = boxes.slice(); hero.forEach((b) => { b.rim = b.style < .5 ? 1.5 : 1.22; }); /* height of the parapet above the roof, .38 m thick */ { const d = (b) => Math.hypot((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2 + 60); boxes.push(...massing.filter((b) => d(b) < 260).sort((a, b) => d(a) - d(b)).slice(0, MAX_BOX - boxes.length)); } // hero volumes first, then the nearest others
  const list = setBoxes(boxes);
  return { group, boxes: list, solids: hero.concat(massing, crowns), props: builder.props, steam, roofs, ledge: ledges[0], plan, solid, dbl, stream, update: (p, cam) => stream.update(p, cam) };
}
const core2 = new Inst();
