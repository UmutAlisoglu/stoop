import * as THREE from 'three';
import { GB, Inst, M4 } from './geo.js';
import { rng, U, MAX_BOX, clamp, setBoxes } from '../engine/core.js';
import { L } from './textures.js';
import { solidMat, glassMat, farMat, riverMat } from './materials.js';
import { ringBoxes, crownBoxes } from './crowns.js';

import { HALF, WALK, BLOCK } from './layout.js';
export { HALF, WALK, BLOCK };

const GREY = [.62, .62, .64], BRONZE = [.30, .22, .15], DARK = [.10, .10, .11];

// ---------------------------------------------------------------- facade bay modules
class Panes { constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.i = []; }
  add(x0, y0, x1, y1, z, kind = 0, bays = 1) { const b = this.p.length / 3; this.p.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z); for (let k = 0; k < 4; k++) { this.n.push(0, 0, 1); this.a.push(x1 - x0, y1 - y0, kind, bays); } this.u.push(0, 0, 1, 0, 1, 1, 0, 1); this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }

const reveal = (g, x0, y0, x1, y1, zf, zb) => { // four sides of a window opening
  g.quad([x0, y0, zf], [x1, y0, zf], [x1, y0, zb], [x0, y0, zb], [0, 1, 0], null, [1, 1, .45, .45]); g.quad([x0, y1, zb], [x1, y1, zb], [x1, y1, zf], [x0, y1, zf], [0, -1, 0], null, [.3, .3, .8, .8]);
  g.quad([x0, y0, zf], [x0, y0, zb], [x0, y1, zb], [x0, y1, zf], [1, 0, 0], null, [1, .4, .4, .9]); g.quad([x1, y0, zb], [x1, y0, zf], [x1, y1, zf], [x1, y1, zb], [-1, 0, 0], null, [.4, 1, .9, .4]); };
const holed = (g, W, H, z, x0, y0, x1, y1) => { g.quad([0, 0, z], [W, 0, z], [W, y0, z], [0, y0, z], [0, 0, 1]); g.quad([0, y1, z], [W, y1, z], [W, H, z], [0, H, z], [0, 0, 1]); g.quad([0, y0, z], [x0, y0, z], [x0, y1, z], [0, y1, z], [0, 0, 1]); g.quad([x1, y0, z], [W, y0, z], [W, y1, z], [x1, y1, z], [0, 0, 1]); };
const sash = (g, x0, y0, x1, y1, z, t = .055) => { g.box(x0, y0, z - .03, x0 + t, y1, z + .05, 'ZXx'); g.box(x1 - t, y0, z - .03, x1, y1, z + .05, 'ZXx'); g.box(x0, y0, z - .03, x1, y0 + t * 1.3, z + .06, 'ZY'); g.box(x0, y1 - t, z - .03, x1, y1, z + .05, 'Zy'); };

const STYLES = {
  curtain: () => { const W = 3, H = 3.9, g = new GB(), p = new Panes(); g.set(L.METAL, [.34, .36, .38], .75, .9);
    for (const x of [0, 1.5]) g.box(x - .035, 0, 0, x + .035, H, .17, 'ZXx'); g.box(0, .0, 0, W, .06, .05, 'ZYy'); g.box(0, 1.0, 0, W, 1.05, .045, 'ZYy'); g.box(0, 3.84, 0, W, 3.9, .05, 'ZYy');
    for (const x of [.035, 1.535]) { p.add(x, .06, x + 1.43, 1.0, .0, 1, 4); p.add(x, 1.05, x + 1.43, 3.84, .0, 0, 4); } return { W, H, g, p, glass: 1 }; },
  steel: () => { const W = 6, H = 4, g = new GB(), p = new Panes(); g.set(L.METAL, [.16, .165, .17], .8, 1.05); g.box(-.28, 0, 0, .28, H, .55, 'ZXx'); g.box(-.42, 0, .22, .42, H, .28, 'ZXxz'); g.set(L.METAL, [.20, .205, .21], .8, 1); g.box(.28, 0, 0, W - .28, .75, .26, 'ZYy');
    for (const x of [1.78, 3.25, 4.72]) g.box(x - .03, .75, 0, x + .03, H, .1, 'ZXx'); let a = .28; for (const b of [1.75, 3.22, 4.69, 5.72]) { p.add(a, .75, b, H, .02, 0, 2); a = b + .06; } return { W, H, g, p, glass: 1 }; },
  deco: () => { const W = 3.2, H = 3.7, g = new GB(), p = new Panes(); g.set(L.LIME);
    // fluted pier on the bay line
    g.box(-.62, 0, -.1, .62, H, .30, 'ZXx'); g.box(-.30, 0, .30, .30, H, .46, 'ZXx');
    g.set(L.METAL, [.22, .215, .20], .55, 1.5); g.quad([.62, 0, -.02], [W - .62, 0, -.02], [W - .62, .98, -.02], [.62, .98, -.02], [0, 0, 1]);
    for (let i = 0; i < 5; i++) { const x = .80 + i * .40; g.box(x - .05, .1, -.02, x + .05, .72 + .10 * (2 - Math.abs(i - 2)), .07, 'ZXxY'); }
    g.set(L.LIME, [1.06, 1.05, 1.02]); g.box(.62, .96, -.1, W - .62, 1.10, .12, 'ZYy'); g.set(L.LIME); g.quad([.62, 3.32, .02], [W - .62, 3.32, .02], [W - .62, H, .02], [.62, H, .02], [0, 0, 1]);
    reveal(g, .62, 1.10, W - .62, 3.32, .02, -.34); g.set(L.METAL, BRONZE, .4, 1.3); sash(g, .62, 1.10, W - .62, 3.32, -.30); g.box(.66, 2.17, -.31, W - .66, 2.23, -.22, 'ZYy'); g.box(W / 2 - .035, 1.1, -.31, W / 2 + .035, 3.32, -.21, 'ZXx');
    p.add(.66, 1.14, W / 2 - .03, 2.18, -.30, 0, 2); p.add(W / 2 + .03, 1.14, W - .66, 2.18, -.30, 0, 2); p.add(.66, 2.22, W / 2 - .03, 3.28, -.33, 0, 2); p.add(W / 2 + .03, 2.22, W - .66, 3.28, -.33, 0, 2); return { W, H, g, p, glass: 0 }; },
  brick: () => { const W = 2.8, H = 3.3, g = new GB(), p = new Panes(); const x0 = .82, x1 = 1.98, y0 = .95, y1 = 2.75; g.set(L.BRICK); holed(g, W, H, 0, x0, y0, x1, y1); reveal(g, x0, y0, x1, y1, 0, -.24);
    g.set(L.LIME, [.86, .84, .80]); g.box(x0 - .14, y0 - .15, 0, x1 + .14, y0, .11, 'ZXxYy'); g.box(x0 - .2, y1, 0, x1 + .2, y1 + .27, .05, 'ZXxYy'); g.box(1.27, y1 - .02, 0, 1.53, y1 + .33, .09, 'ZXxYy');
    g.set(L.METAL, [.42, .41, .38], .05, 1.9); sash(g, x0, y0, x1, y1, -.2, .06); g.box(x0, 1.82, -.21, x1, 1.88, -.12, 'ZYy'); p.add(x0 + .05, y0 + .06, x1 - .05, 1.83, -.19, 0, 1); p.add(x0 + .05, 1.87, x1 - .05, y1 - .05, -.22, 0, 1); return { W, H, g, p, glass: 0 }; },
  granite: () => { const W = 4.2, H = 4, g = new GB(), p = new Panes(); g.set(L.GRANITE); g.box(-.6, 0, -.1, .6, H, .24, 'ZXx'); const x0 = .6, x1 = 3.6, y0 = 1.15, y1 = 3.4; g.quad([x0, 0, 0], [x1, 0, 0], [x1, y0, 0], [x0, y0, 0], [0, 0, 1]); g.quad([x0, y1, 0], [x1, y1, 0], [x1, H, 0], [x0, H, 0], [0, 0, 1]); reveal(g, x0, y0, x1, y1, 0, -.4); g.box(x0, y0 - .14, 0, x1, y0, .12, 'ZYy');
    g.box(2.0, y0, -.4, 2.2, y1, -.05, 'ZXx'); g.set(L.METAL, DARK, .5, 1.4); sash(g, x0, y0, 2.0, y1, -.33); sash(g, 2.2, y0, x1, y1, -.33); p.add(x0 + .04, y0 + .04, 1.96, y1 - .04, -.33, 0, 1); p.add(2.24, y0 + .04, x1 - .04, y1 - .04, -.33, 0, 1); return { W, H, g, p, glass: 0 }; },
  shop: () => { const W = 6.4, H = 5.2, g = new GB(), p = new Panes(); g.set(L.GRANITE, [.55, .52, .5]); g.box(-.4, 0, -.2, .4, H, .18, 'ZXx'); g.box(.4, 0, -.2, W - .4, .55, .06, 'ZY'); g.set(L.METAL, [.09, .09, .10], .5, 1.1); g.box(.4, 3.95, -.2, W - .4, H, .12, 'ZYy'); g.box(.4, .55, -.1, .48, 3.95, .04, 'ZXx'); g.box(W - .48, .55, -.1, W - .4, 3.95, .04, 'ZXx');
    for (const x of [2.35, 4.05]) g.box(x - .04, .1, -.1, x + .04, 3.95, .05, 'ZXx'); g.box(.4, 2.95, -.1, W - .4, 3.02, .05, 'ZYy'); let a = .48; for (const b of [2.31, 4.01, W - .48]) { p.add(a, .55, b, 2.95, -.04, 2, 1); p.add(a, 3.02, b, 3.95, -.04, 2, 1); a = b + .08; } return { W, H, g, p, glass: 0 }; },
};
export const FAR_STYLE = { curtain: 0, steel: 0, deco: 1, granite: 1, brick: 2 };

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
  const boxes = []; const S = {}; for (const k in STYLES) { const d = STYLES[k](); S[k] = { ...d, geo: d.g.build(), pg: d.p.build() }; }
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
  const core = new Inst(); const faces = []; const props = {}; const prop = (k) => (props[k] = props[k] || new Inst());
  const steam = [], roofs = [], signs = [], ledges = [], crowns = []; /* crowns: collision boxes of pointed tops and thick masts */
  const solid = solidMat(), glass = glassMat(), far = farMat();

  // extra blocks continuing the hero treatment down the street
  const plan = HERO.slice(); const autoSt = ['brick', 'deco', 'granite', 'curtain', 'steel', 'brick', 'deco'];
  for (let j = 3; j <= 6; j++) for (const s of [-1, 1]) { let z = -j * 120 - 14; const end = -j * 120 - 106; while (z > end + 12) { let w = 20 + R() * 20; if (z - w < end + 14) w = z - end; const st = autoSt[Math.floor(R() * autoSt.length)]; const gl = st === 'curtain' || st === 'steel'; const h = gl ? 70 + R() * 90 : 34 + R() * R() * 120;
    plan.push({ s, z: [z - w + .8, z], st, t: gl ? [T_BLUE, T_TEAL, T_GREY, T_BRONZE][Math.floor(R() * 4)] : [.8 + R() * .25, .75 + R() * .2, .68 + R() * .22], tiers: h > 80 && !gl ? [[0, h * .7, 0, 0, 0], [h * .7, h, 4, 5, 3]] : [[0, h, 0, 0, 0]], crown: gl ? null : st === 'brick' ? 'cornice' : 'copper', wt: gl ? 0 : 1, fe: st === 'brick' ? 1 : 0, far: j > 4 }); z -= w; } }

  const placeFace = (st, seed, tint, o, ang, width, y0, y1, bayOff) => { // o = left-bottom corner of the face seen from outside
    const d = S[st]; const n = Math.max(1, Math.round(width / d.W)), sx = width / (n * d.W), nf = Math.max(1, Math.round((y1 - y0) / d.H)), sy = (y1 - y0) / (nf * d.H); const A = new Inst(); const c = Math.cos(ang), s = Math.sin(ang); const f0 = Math.round(y0 / d.H);
    for (let f = 0; f < nf; f++) for (let b = 0; b < n; b++) { const x = b * d.W * sx; A.add(M4(o[0] + x * c, y0 + f * d.H * sy, o[2] - x * s, ang, sx, sy, 1), [b + bayOff, f + f0, seed, d.W], [tint[0], tint[1], tint[2], d.glass]); }
    // split tall faces so frustum culling has something to work with
    faces.push([st, A]);
  };

  plan.forEach((b, bi) => {
    const seed = (bi * .6180339) % 1, s = b.s, d = S[b.st]; const zc = (b.z[0] + b.z[1]) / 2; const masonry = !d.glass; const tint = b.t; const wallCol = masonry ? tint : [.5, .5, .5];
    const layer = b.st === 'deco' ? L.LIME : b.st === 'granite' ? L.GRANITE : b.st === 'brick' ? L.BRICK : L.METAL;
    b.tiers.forEach((t, ti) => {
      const [y0, y1, si, bk, zi] = t; const xs = s * (HALF + si), xb = s * (HALF + DEPTH - bk); const x0 = Math.min(xs, xb), x1 = Math.max(xs, xb), z0 = b.z[0] + zi, z1 = b.z[1] - zi; const last = ti === b.tiers.length - 1;
      boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1], style: d.glass ? 0 : 1, seed });
      const ground = ti === 0 ? 5.2 : y0;
      // bottom of an overhang
      if (si < 0) { solids.set(L.METAL, [.5, .5, .52], .6, 1); solids.box(x0, y0 - .5, z0, x1, y0, z1, 'xXyzZ'); }
      const split = (st, o, ang, w, a, c, off) => { let y = a; const step = d.H * 24; while (y < c - .1) { const e = c - y < step * 1.4 ? c : y + step; placeFace(st, seed, tint, o, ang, w, y, e, off); y = e; } };
      if (s < 0) { split(b.st, [x1, 0, z1], Math.PI / 2, z1 - z0, ground, y1, 0); if (ti === 0) placeFace('shop', seed, tint, [x1, 0, z1], Math.PI / 2, z1 - z0, 0, 5.2, 0); }
      else { split(b.st, [x0, 0, z0], -Math.PI / 2, z1 - z0, ground, y1, 0); if (ti === 0) placeFace('shop', seed, tint, [x0, 0, z0], -Math.PI / 2, z1 - z0, 0, 5.2, 0); }
      split(b.st, [x0, 0, z1], 0, x1 - x0, ground, y1, 40); if (ti === 0) placeFace('shop', seed, tint, [x0, 0, z1], 0, x1 - x0, 0, 5.2, 40);
      if (!b.far) { split(b.st, [x1, 0, z0], Math.PI, x1 - x0, ground, y1, 80); }
      // corner piers + inner core (keeps light out, closes the volume)
      const cw = masonry ? .7 : .22; solids.set(layer, masonry ? tint : [.35, .36, .38], masonry ? 0 : .7);
      const cp = masonry ? .34 : .14; for (const [cx, cz] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) solids.box(cx - (cx === x0 ? cp : cw), y0, cz - (cz === z0 ? cp : cw), cx + (cx === x0 ? cw : cp), y1, cz + (cz === z0 ? cw : cp), 'xXzZ');
      core.add(M4((x0 + x1) / 2, (y0 + y1) / 2 - .3, (z0 + z1) / 2, 0, x1 - x0 - 1.1, y1 - y0 - .6, z1 - z0 - 1.1), [FAR_STYLE[b.st], 1, seed, 0], [...tint, 1]);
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
    if (b.name === 'L0a') { const prof = [[0, 0], [0, 4], [-1.5, 6], [-4.2, 26], [-4.8, 26], [-4.8, 34], [-5.4, 36], [-7, 52]]; ringBoxes(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, y, prof, { seed }, crowns); solids.set(L.COPPER, [1, 1, 1], .25).ring(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, y, prof); seams(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, y, [[-1.5, 6], [-4.2, 26]], .8); seams(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, y, [[-5.4, 36], [-7, 52]], .8); const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; solids.set(L.METAL, [.6, .6, .6], .9).tube([cx, y + 48, cz], [cx, y + 92, cz], .6, .07, 10); ringBoxes(cx, cz, cx, cz, y, [[.6, 48], [.35, 70], [.16, 86]], { seed }, crowns);
      for (const [fx, fz] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) { solids.set(L.LIME, tint).box(fx - .8, y, fz - .8, fx + .8, y + 7, fz + .8).box(fx - .5, y + 7, fz - .5, fx + .5, y + 9.5, fz + .5); ringBoxes(fx, fz, fx, fz, y, [[.8, 0], [.8, 7], [.5, 7], [.5, 9.5]], { seed }, crowns); } }
    if (b.name === 'R1a') { const prof = [[0, 0], [0, 3], [-5, 14], [-5.4, 14], [-5.4, 18], [-7, 25]]; ringBoxes(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, prof, { seed }, crowns); solids.set(L.COPPER, [1, 1, 1], .25).ring(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, prof); seams(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, [[0, 3], [-5, 14]], .85); seams(x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, [[-5.4, 18], [-7, 25]], .85); }
  });

  // ---------------------------------------------------------------- rooftop life
  const roofGeo = {};
  { // water tower: cedar tank, steel hoops, conical lid, braced legs
    const g = new GB(); const r = 2.15, hb = 4.4, h = 4.3; g.set(L.WOOD + .5); g.lathe(0, hb, 0, [[r * 1.02, 0], [r, h * .5], [r * .965, h]], 40); g.set(L.RUST, [.8, .8, .8], .5); for (let i = 0; i < 7; i++) { const y = hb + .15 + (h - .3) * Math.pow(i / 6, 1.25); g.lathe(0, y, 0, [[r * 1.012, -.035], [r * 1.028, -.02], [r * 1.028, .02], [r * 1.012, .035]], 40); }
    g.set(L.TAR + .5, [1.5, 1.35, 1.2]).lathe(0, hb + h, 0, [[r * 1.12, -.12], [r * 1.12, .02], [r * .6, .82], [.06, 1.62], [.001, 1.7]], 24); g.set(L.WOOD + .5, [.7, .7, .7]); for (let i = -3; i <= 3; i++) g.box(-r * .98, hb - .22, i * .58 - .07, r * .98, hb, i * .58 + .07);
    g.set(L.RUST, [1, 1, 1], .5); const q = 1.55; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(a * q - .09, 0, c * q - .09, a * q + .09, hb - .2, c * q + .09); for (const a of [-1, 1]) { g.box(-q - .3, hb - .5, a * q - .1, q + .3, hb - .22, a * q + .1); g.tube([-q, .4, a * q], [q, hb - .7, a * q], .035, .035, 5); g.tube([q, .4, a * q], [-q, hb - .7, a * q], .035, .035, 5); g.tube([a * q, .4, -q], [a * q, hb - .7, q], .035, .035, 5); g.tube([a * q, .4, q], [a * q, hb - .7, -q], .035, .035, 5); }
    g.tube([.3, 0, .2], [.3, hb, .2], .11, .11, 8); for (let i = 0; i < 16; i++) g.box(r + .08, hb - 3.8 + i * .5, -.2, r + .11, hb - 3.77 + i * .5, .2); g.box(r + .07, 0, -.22, r + .12, hb + h + .3, -.19); g.box(r + .07, 0, .19, r + .12, hb + h + .3, .22); roofGeo.tower = g.build(); }
  { const g = new GB().set(L.METAL, [.72, .72, .70], .5, 1.3); g.box(-1.8, .35, -1.1, 1.8, 2.2, 1.1); g.set(L.METAL, [.2, .2, .2], .5, 1.3); for (let i = 0; i < 9; i++) g.box(-1.6 + i * .37, .6, 1.1, -1.4 + i * .37, 1.95, 1.14, 'ZXxYy'); g.box(-1.9, 0, -.9, 1.9, .35, -.7).box(-1.9, 0, .7, 1.9, .35, .9); g.set(L.METAL, [.5, .5, .5], .6, 1.2); for (const x of [-.9, .9]) { g.lathe(x, 2.2, 0, [[.78, 0], [.78, .28], [.70, .30], [.70, .10], [.05, .08]], 24); g.box(x - .7, 2.42, -.03, x + .7, 2.45, .03).box(x - .03, 2.42, -.7, x + .03, 2.45, .7); } roofGeo.hvac = g.build(); }
  { const g = new GB().set(L.RUST, [1.4, 1.3, 1.2], .5); g.tube([0, 0, 0], [0, 1.5, 0], .22, .22, 12, false); g.lathe(0, 1.5, 0, [[.36, 0], [.42, .08], [.30, .24], [.03, .36], [.001, .36]], 16); roofGeo.vent = g.build(); }
  { const g = new GB().set(L.BRICK, [.95, .9, .9]); g.box(-1.6, 0, -2, 1.6, 2.7, 2); g.set(L.TAR).box(-1.8, 2.7, -2.2, 1.8, 2.9, 2.2); g.set(L.METAL, [.18, .10, .08], .1, 1.6).box(1.6, .05, -.5, 1.64, 2.1, .5, 'XYzZ'); roofGeo.bulk = g.build(); }
  { const g = new GB().set(L.METAL, [.62, .63, .64], .7, 1.1); g.box(-.35, .6, -4, .35, 1.2, 4).box(-.35, 0, -4, .35, .6, -3.3).box(-.35, .6, 3.3, 3, 1.2, 4); for (let i = -3; i <= 3; i++) g.box(-.39, .56, i * 1.2 - .03, .39, 1.24, i * 1.2 + .03); roofGeo.duct = g.build(); }
  { const g = new GB().set(L.RUST, [.9, .9, .95], .6); g.tube([0, 0, 0], [0, 9, 0], .06, .025, 6); for (let i = 0; i < 6; i++) g.tube([-.9 + i * .07, 5 + i * .6, 0], [.9 - i * .07, 5 + i * .6, 0], .012, .012, 4); g.tube([0, 5, 0], [2.4, 0, 1.4], .008, .008, 4).tube([0, 5, 0], [-2.4, 0, 1.2], .008, .008, 4).tube([0, 5, 0], [0, 0, -2.6], .008, .008, 4); roofGeo.antenna = g.build(); }
  { const g = new GB().set(L.METAL, [.80, .80, .78], .4, 1.2); g.box(-1.3, .5, -1.1, 1.3, 2.4, 1.1).box(-1.5, 0, -1.3, 1.5, .5, -.9).box(-1.5, 0, .9, 1.5, .5, 1.3); g.tube([0, 2.4, 0], [0, 4.0, 0], .45, .4, 12); g.tube([-2.2, 4.1, 0], [9.2, 5.4, 0], .30, .2, 8); g.box(8.9, 5.0, -1.8, 9.3, 5.5, 1.8); g.set(L.RUST, [.4, .4, .4], .5); for (const z of [-1.6, 1.6]) g.tube([9.1, 5.1, z], [9.1, -40, z], .02, .02, 4); g.set(L.METAL, [.75, .45, .06], .1, 1.5).box(-2.9, 3.6, -.6, -1.9, 4.7, .6); roofGeo.bmu = g.build(); }
  { const g = new GB().set(L.COPPER, [1, 1, 1], .25); g.box(0, 0, -.16, .62, .34, .16, 'XzZy'); roofGeo.dentilC = g.build(); const k = new GB().set(L.LIME, [.8, .78, .74]); k.box(0, 0, -.16, .55, .34, .16, 'XzZy'); roofGeo.dentilL = k.build(); }
  { // fire escape bay, local frame like the facade bays: x along wall, z outward
    const g = new GB().set(L.RUST, [1, 1, 1], .35, 1), w = 4.6, d = 1.15, H = 3.3; g.box(0, -.06, 0, .06, .04, d).box(w - .06, -.06, 0, w, .04, d).box(0, -.06, d - .06, w, .04, d).box(0, -.05, .52, w, .02, .58); for (let i = 0; i < 38; i++) { const x = .08 + i * (w - .16) / 38; if (x > .7 && x < 1.5 && i % 1 === 0) { g.box(x, 0, .62, x + .035, .03, d); continue; } g.box(x, 0, .02, x + .035, .03, d - .04, 'YyxX'); }
    for (const y of [.5, 1.0]) { g.box(0, y, d - .04, w, y + .035, d - .005).box(0, y, 0, .035, y + .035, d).box(w - .035, y, 0, w, y + .035, d); } for (let i = 0; i <= 22; i++) { const x = i * (w - .03) / 22; g.box(x, 0, d - .032, x + .018, 1.0, d - .014, 'xXzZ'); } for (const z of [.3, .6, .9]) g.box(0, 0, z, .02, 1, z + .02).box(w - .02, 0, z, w, 1, z + .02);
    g.tube([.1, -.05, .06], [.1, -.8, .02], .02, .02, 4).tube([.05, -.05, d - .1], [.05, -.95, .02], .022, .022, 4).tube([w - .05, -.05, d - .1], [w - .05, -.95, .02], .022, .022, 4);
    for (const z of [.12, .52]) g.tube([w - .7, .02, z], [.9, H, z], .03, .03, 4); for (let i = 1; i < 12; i++) { const t = i / 12; const x = w - .7 + (1.6 - w) * t; g.box(x - .09, H * t - .012, .12, x + .09, H * t + .012, .52, 'YyXx'); } roofGeo.fire = g.build(); }
  { // window-washing platform, hung on cables, with two workers
    const g = new GB().set(L.METAL, [.85, .86, .86], .8, .9), w = 9, d = .8; g.box(0, 0, 0, w, .10, d); for (const z of [0, d]) { for (const y of [.55, 1.05]) g.box(0, y, z - .02, w, y + .05, z + .02); for (let i = 0; i <= 9; i++) g.box(i - .02, .1, z - .02, i + .02, 1.1, z + .02); g.box(0, .1, z - .015, w, .28, z + .015); } g.set(L.METAL, [.75, .45, .08], .1, 1.5); for (const x of [.35, w - .35]) g.box(x - .22, .1, .2, x + .22, .75, .6).box(x - .05, .75, .35, x + .05, 1.7, .45); g.set(L.RUST, [.5, .5, .5], .4); for (const x of [.35, w - .35]) { g.tube([x, 1.6, .4], [x, 90, .4], .012, .012, 4); g.tube([x + .14, .3, .4], [x + .14, 90, .4], .008, .008, 4); }
    g.set(L.METAL, [.2, .3, .5], 0, 2).lathe(3.2, .1, .4, [[.14, 0], [.17, .32], [.15, .32]], 14); for (const [x, c] of [[2.4, [.75, .28, .06]], [6.1, [.12, .16, .24]]]) { g.set(L.PAVE + .5, c.map((v) => v * 3), 0, 1.1); g.tube([x - .1, .1, .42], [x - .09, .92, .42], .085, .10, 8).tube([x + .1, .1, .42], [x + .09, .92, .42], .085, .10, 8).tube([x, .88, .42], [x, 1.46, .38], .17, .20, 10).tube([x - .2, 1.42, .38], [x - .32, 1.15, .1], .06, .05, 6).tube([x + .2, 1.42, .38], [x + .34, 1.72, .02], .06, .05, 6); g.set(L.METAL, [1.3, 1.1, .2], 0, 1.4).lathe(x, 1.56, .38, [[.10, 0], [.125, .12], [.12, .2], [.06, .29], [.001, .3]], 12); } roofGeo.rig = g.build(); }
  { const g = new GB().set(L.METAL, [.74, .72, .68], .05, 1.7); g.box(-.36, 0, -.1, .36, .44, .42); g.set(L.METAL, [.2, .2, .2], 0, 2); for (let i = 0; i < 6; i++) g.box(-.3, .06 + i * .06, .42, .3, .085 + i * .06, .43, 'Z'); roofGeo.ac = g.build(); }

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

  // ---------------------------------------------------------------- surrounding city, one instanced draw
  const nearBoxes = [], massing = []; /* massing: every other building, for collision */ const colX = (k) => (k === 0 ? [[62, 95]] : [[104 * k + 9, 104 * k + 51], [104 * k + 53, 104 * k + 95]]);
  for (let k = 0; k <= 26; k++) for (const s of [-1, 1]) for (const [a, bq] of colX(k)) for (let j = -5; j <= 40; j++) {
    const bz0 = -j * 120 - 106, bz1 = -j * 120 - 14; let z = bz0; while (z < bz1 - 8) { let w = 24 + R() * 40; if (bz1 - z - w < 18) w = bz1 - z; const X = s * (a + bq) / 2, Z = z + w / 2; const dd = Math.hypot(X, Z + 60); const mid = Math.exp(-Math.pow(dd / 900, 2)); let h = 18 + R() * 46 + mid * Math.pow(R(), 1.7) * 330; if (R() < .025 * (1 + mid * 2) && dd > 150) h += 150 + R() * 130; if (k === 0 && j >= 0 && j < 4) h = Math.min(h, j < 1 ? 330 : 190);
      if (dd > 1700) h *= .72; const st = R() < .30 + mid * .2 ? 0 : R() < .5 ? 1 : 2; const seed = R(); const pal = st === 0 ? [T_BLUE, T_TEAL, T_BRONZE, T_GREY, T_CLEAR][Math.floor(R() * 5)] : [.75 + R() * .3, .70 + R() * .26, .62 + R() * .28]; const wx = bq - a, tiers = h > 90 ? (R() < .6 ? 3 : 2) : R() < .3 ? 2 : 1; let y = 0, ix = 0, iz = 0;
      for (let t = 0; t < tiers; t++) { const y1 = t === tiers - 1 ? h : h * (tiers === 2 ? .62 : t === 0 ? .42 : .8); const M = M4(X, (y + y1) / 2, Z, 0, wx - ix, y1 - y, w - iz - 1); core2.add(M, [st, R() < .5 ? 1 : 0, seed, 0], [...pal, 1]); massing.push({ min: [X - (wx - ix) / 2, y, Z - (w - iz - 1) / 2], max: [X + (wx - ix) / 2, y1, Z + (w - iz - 1) / 2], style: st === 0 ? 0 : 1, seed, rim: 0 }); if (dd < 190) nearBoxes.push({ min: [X - (wx - ix) / 2, y, Z - (w - iz - 1) / 2], max: [X + (wx - ix) / 2, y1, Z + (w - iz - 1) / 2], style: st === 0 ? 0 : 1, seed, d: dd }); y = y1; ix += wx * (.12 + R() * .16); iz += w * (.12 + R() * .16); }
      if (h > 120) { // skyline crowns
        const tw = wx - ix + wx * 0, td = w - iz - 1 + 0; const lastW = Math.max(8, wx - (ix - wx * .0)), k = R(); const cw = Math.max(9, (wx - ix) + wx * .14), cd = Math.max(9, (w - iz - 1) + w * .14); const c = st === 0 ? [.42, .45, .5] : pal.map((v) => v * .85); const base = M4(X, h, Z, 0, cw, 1, cd);
        const mast = (x, y, sx, sy) => crownBoxes('crMast', x, y, Z, sx, sy, sx, { seed }, crowns); const put = (n, sy, t = c) => crownBoxes(n, X, h, Z, cw, sy, cd, { seed, style: st === 0 ? 0 : 1 }, crowns) && prop(n).add(M4(X, h, Z, 0, cw, sy, cd), [0, 0, R(), 0], [...t, 1]);
        if (st === 0) { if (k < .38) put('crWedge', 14 + R() * 26); else if (k < .72) { put('crMech', 7 + R() * 5); if (R() < .6) { const mx = X + (R() - .5) * 5, mh = 24 + R() * 40; mast(mx, h + 6, 1, mh); prop('crMast').add(M4(mx, h + 6, Z, 0, 1, mh, 1), [0, 0, 0, 0]); } } else { put('crStep', 12 + R() * 14); const mh = 45 + R() * 50; mast(X, h + 12, 1.6, mh); prop('crMast').add(M4(X, h + 12, Z, 0, 1.6, mh, 1.6), [0, 0, 0, 0]); } }
        else if (k < .36) put('crPyr', cw * (.55 + R() * .7), R() < .5 ? [.32, .62, .52] : c); else if (k < .72) { put('crStep', 16 + R() * 18); if (h > 190) { const mh = 30 + R() * 45; mast(X, h + 16, 1.5, mh); prop('crMast').add(M4(X, h + 16, Z, 0, 1.5, mh, 1.5), [0, 0, 0, 0]); } } else put('crMech', 7 + R() * 6); }
      if (dd < 760 && h < 240 && st) { const k2 = .9 + R() * .3; if (R() < .75) prop('towerFar').add(M4(X + (R() - .5) * (wx - ix) * .3, h, Z + (R() - .5) * (w - iz) * .3, R() * 6, k2, k2, k2), [0, 0, R(), 0], [.8 + R() * .4, .8 + R() * .3, .8 + R() * .3, 1]); } if (dd < 620) for (let q = 0; q < 4; q++) prop(R() < .5 ? 'hvac' : R() < .5 ? 'bulk' : 'duct').add(M4(X + (R() - .5) * (wx - ix) * .7, h, Z + (R() - .5) * (w - iz) * .7, Math.floor(R() * 4) * Math.PI / 2), [0, 0, R(), 0]); if (dd < 500 && R() < .4) steam.push({ p: [X + (R() - .5) * 10, h + 1, Z + (R() - .5) * 10], size: 2.2, rate: 1, kind: 1 });
      z += w; } }
  // across the water: a low, hazy far shore so the city never just stops
  for (let i = 0; i < 900; i++) { const side = i % 3 === 0 ? (R() < .5 ? -1 : 1) : 0; const far = R(); const X = side ? side * (4300 + far * 2600) : (R() * 2 - 1) * 6200, Z = side ? 900 - R() * 7600 : -6500 - far * 2200; const tall = R() < .035; const h = tall ? 90 + R() * 130 : 14 + far * 46 + R() * 34, w = tall ? 34 + R() * 26 : 60 + R() * 190, d = tall ? 34 + R() * 26 : 60 + R() * 120; core2.add(M4(X, h / 2, Z, 0, w, h, d), [tall && R() < .5 ? 0 : 1 + (R() < .5), 0, R(), 0], [.7 + R() * .2, .68 + R() * .18, .62 + R() * .2, 1]); }
  roofGeo.towerFar = roofGeo.tower;
  { const g = new GB().set(L.LIME); g.ring(-.5, -.5, .5, .5, 0, [[0, 0], [0, .10], [-.06, .12], [-.44, .92], [-.47, 1.05]]); roofGeo.crPyr = g.build(); }
  { const g = new GB().set(L.LIME); g.ring(-.5, -.5, .5, .5, 0, [[0, 0], [0, .05], [-.10, .05], [-.10, .34], [-.18, .34], [-.18, .62], [-.27, .62], [-.27, .85], [-.36, .98], [-.40, 1.12]]); g.quad([-.12, 1.1, .12], [.12, 1.1, .12], [.12, 1.1, -.12], [-.12, 1.1, -.12], [0, 1, 0]); roofGeo.crStep = g.build(); }
  { const g = new GB().set(L.METAL, [1, 1, 1], .35, 1.1); const y0 = 0, y1 = 1; const N = 14; // sloped mechanical screen: glazed strips between fins, louvre band, edge frame
    for (let i = 0; i < N; i++) { const xa = -.5 + i / N, xb = xa + 1 / N, k = (i * 7919 % 13) / 13; for (let j = 0; j < 9; j++) { const ta = j / 9, tb = (j + 1) / 9, lou = j === 2 || j === 6; const q = lou ? .16 : .55 + .5 * (((i * 31 + j * 17) % 11) / 11); g.set(lou ? L.TAR : L.METAL, [q, q, q], lou ? 0 : .35, lou ? 1 : .7 + k * .6); g.quad([xa, ta, .5 - ta - (lou ? .012 : 0)], [xb, ta, .5 - ta - (lou ? .012 : 0)], [xb, tb, .5 - tb - (lou ? .012 : 0)], [xa, tb, .5 - tb - (lou ? .012 : 0)]); } }
    g.set(L.METAL, [.62, .62, .64], .5, 1); for (let i = 0; i <= N; i++) { const x = -.5 + i / N, w = i === 0 || i === N ? .012 : .005, o = .018; g.quad([x - w, 0, .5 + o], [x + w, 0, .5 + o], [x + w, 1, -.5 + o], [x - w, 1, -.5 + o]); g.quad([x + w, 0, .5 + o], [x + w, 0, .5 - .02], [x + w, 1, -.5 - .02], [x + w, 1, -.5 + o], [1, 0, 0]); g.quad([x - w, 0, .5 - .02], [x - w, 0, .5 + o], [x - w, 1, -.5 + o], [x - w, 1, -.5 - .02], [-1, 0, 0]); }
    for (const t of [0, 2 / 9, 1 / 3, 2 / 3, 7 / 9, .985]) g.quad([-.5, t, .5 - t + .012], [.5, t, .5 - t + .012], [.5, t + .014, .5 - t - .002], [-.5, t + .014, .5 - t - .002]);
    g.set(L.METAL, [.8, .8, .82], .3, 1.1);
    for (let i = 0; i < 10; i++) { const xa = .5 - i / 10, xb = xa - .1; const q = .6 + .35 * ((i * 5) % 7) / 7; g.set(L.METAL, [q, q, q], .3, 1.1); g.quad([xa, 0, -.5], [xb, 0, -.5], [xb, 1, -.5], [xa, 1, -.5], [0, 0, -1]); }
    for (const sd of [-1, 1]) { const n = [sd, 0, 0]; for (let i = 0; i < 10; i++) { const za = .5 - i / 10, zb = za - .1, ha = .5 - za, hb = .5 - zb; const q = .6 + .35 * ((i * 3) % 7) / 7; g.set(L.METAL, [q, q, q], .3, 1.1); const e = g.count; g.v([sd * .5, 0, za], n, [0, 0]); g.v([sd * .5, 0, zb], n, [1, 0]); g.v([sd * .5, hb, zb], n, [1, 1]); g.v([sd * .5, ha, za], n, [0, 1]); sd > 0 ? g.i.push(e, e + 1, e + 2, e, e + 2, e + 3) : g.i.push(e, e + 2, e + 1, e, e + 3, e + 2); } }
    roofGeo.crWedge = g.build(); }
  { const g = new GB().set(L.METAL, [.6, .6, .62], .4, 1.2); g.box(-.34, 0, -.34, .34, 1, .34); g.box(-.42, 0, -.42, .42, .35, .42); for (let i = -3; i <= 3; i++) { g.box(i * .09 - .02, .4, .34, i * .09 + .02, .95, .35, 'ZXx'); g.box(.34, .4, i * .09 - .02, .35, .95, i * .09 + .02, 'XZz'); } roofGeo.crMech = g.build(); }
  { const g = new GB().set(L.METAL, [.5, .5, .52], .5, 1.3); g.tube([0, 0, 0], [0, .45, 0], .55, .38, 8).tube([0, .45, 0], [0, .75, 0], .3, .2, 8).tube([0, .75, 0], [0, 1, 0], .12, .05, 6); roofGeo.crMast = g.build(); }

  // ---------------------------------------------------------------- assemble
  const cube = new THREE.BoxGeometry(1, 1, 1); group.add(core.mesh(cube, far, 'core')); const fm = core2.mesh(cube, far, 'far'); fm.frustumCulled = false; group.add(fm);
  for (const [st, A] of faces) { group.add(A.mesh(S[st].geo, solid, 'bay-' + st)); group.add(A.mesh(S[st].pg, glass, 'glass-' + st)); }
  group.add(new THREE.Mesh(solids.build(), solid)); const dbl = solidMat({ side: THREE.DoubleSide });
  for (const k in props) { const m = props[k].mesh(roofGeo[k], k.startsWith('fire') || k === 'rig' ? dbl : solid, k); group.add(m); }

  { const river = new GB(); const X = 2785, Z0 = 640, Z1 = -4945, F = 15000, y = .35; for (const [a, b, c, d] of [[-F, F, -F, Z1], [-F, F, Z0, F], [-F, -X, Z1, Z0], [X, F, Z1, Z0]]) river.quad([a, y, d], [b, y, d], [b, y, c], [a, y, c], [0, 1, 0]); const m = new THREE.Mesh(river.build(), riverMat()); m.frustumCulled = false; group.add(m); }
  const hero = boxes.slice(); hero.forEach((b) => { b.rim = b.style < .5 ? 1.5 : 1.22; }); /* height of the parapet above the roof, .38 m thick */ boxes.push(...nearBoxes.sort((a, b) => a.d - b.d).slice(0, MAX_BOX - boxes.length)); // hero volumes first, then nearest massing
  const list = setBoxes(boxes);
  return { group, boxes: list, solids: hero.concat(massing, crowns), steam, roofs, ledge: ledges[0], plan, solid, dbl };
}
const core2 = new Inst();
