import { rng } from '../engine/core.js';
import { COL, BLOCK, HALF, SIDE_HALF, EXTENT } from './layout.js';

// What stands where. Plain data, no geometry: this is the file a map importer would replace.
//
//   lotsOf(i, j) → [{ x0, x1, z0, z1, h, tiers, style, seed }]
//
// Block (i, j) lies between the parallel streets i and i + 1 (x) and between the cross streets j and j + 1 (z = -j * BLOCK).
//   x0..z1   the lot in metres, never beyond the building lines of blockRect(i, j)
//   h        height of the main roof in metres
//   tiers    [[y0, y1, x0, x1, z0, z1], ...] boxes from the ground up, each inside or on top of the one before; null = massing(lot) makes them up
//   style    name of a facade module in kit.js (deco, brick, loft, iron, white, balcony, brown, bronze, ribbon, pomo, blue, garage, walkup, curtain, steel, granite)
//   seed     0..1, decides colour, details and which windows are lit
// Everything else (which walls are fronts, party walls or rear walls, shops, cornices, roof furniture) is derived in blocks.js.
export const HERO_ROWS = [-1, 6], HERO_BACK = 61.6; // the main street from the start of the shot to z = -826 is placed by hand (city.js) as deep as x = 60
export function blockRect(i, j) { const m = i < 0 ? -1 - i : i; let a = m ? COL * m + SIDE_HALF : HALF, b = COL * (m + 1) - SIDE_HALF; if (m === EXTENT.x) b = 2776; if (m === 0 && j >= HERO_ROWS[0] && j <= HERO_ROWS[1]) a = HERO_BACK; const z0 = -(j + 1) * BLOCK + HALF, z1 = -j * BLOCK - HALF; return i < 0 ? { x0: -b, x1: -a, z0, z1 } : { x0: a, x1: b, z0, z1 }; }
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return (h ^ (h >>> 16)) >>> 0; };

// ---------------------------------------------------------------- districts
const CORES = [[0, -60, 900, 1], [-1450, -760, 380, .74], [240, -4150, 560, .95], [1780, -1980, 330, .56], [-900, 420, 260, .42], [1250, 250, 300, .45], [-1900, -3300, 280, .42], [-460, -1700, 420, .86], [640, -2300, 380, .84], [-780, -3000, 320, .72], [1180, -900, 330, .74], [-1350, -1750, 260, .6]];
const g2 = (x, z, [a, b, s, k]) => k * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (s * s));
const noise = (x, z) => { const f = (a, b) => (hash(a, b, 77) & 65535) / 65535, X = Math.floor(x), Z = Math.floor(z), u = x - X, v = z - Z, s = (t) => t * t * (3 - 2 * t); const a = f(X, Z) + (f(X + 1, Z) - f(X, Z)) * s(u), b = f(X, Z + 1) + (f(X + 1, Z + 1) - f(X, Z + 1)) * s(u); return a + (b - a) * s(v); };
export function district(x, z) { let d = 0; for (const c of CORES) d = Math.max(d, g2(x, z, c)); const n = noise(x / 420 + 9, z / 420); d = Math.min(1, d * (.72 + .56 * n) + .10 * n); const shore = Math.max(0, (Math.abs(x) - 2250) / 500), loft = Math.max(g2(x, z, [-900, -1900, 620, 1]), g2(x, z, [700, -2900, 420, .9])), res = Math.max(g2(x, z, [900, -1250, 620, 1]), g2(x, z, [-1500, -2500, 700, .8]), g2(x, z, [1500, -3300, 700, .9])); return { d, shore, loft, res }; }
// The sun stands 3.6 degrees high at the end of the main street and half a degree to the right. Nothing on the main street beyond the
// shot may rise into its path, or the street and the whole intro would lose their light.
const sunCap = (i, z) => i === 0 ? Math.max(17, .052 * (-430 - z)) : i === -1 ? Math.max(24, 40 + .075 * (-850 - z)) : 1e9;

const pick = (R, w) => { let s = 0; for (const k in w) s += w[k]; s *= R(); for (const k in w) { s -= w[k]; if (s <= 0) return k; } return Object.keys(w)[0]; };
export const TALL = new Set(['curtain', 'steel', 'bronze', 'blue', 'deco', 'granite', 'pomo', 'ribbon']), GLASS_STYLE = new Set(['curtain', 'steel', 'bronze', 'blue']);
// storeys times storey height plus the ground floor, so that rows of windows are never squeezed
const FLOOR = { curtain: 3.9, steel: 4, deco: 3.7, brick: 3.3, granite: 4, loft: 4.3, iron: 4.5, white: 2.92, balcony: 2.92, brown: 3.65, bronze: 3.75, ribbon: 3.6, pomo: 3.95, blue: 4.15, garage: 3.05, walkup: 3.15 };
export const snap = (st, h, gh = 5.2) => gh + Math.max(1, Math.round((h - gh) / FLOOR[st])) * FLOOR[st];

// buildings to steer by: a whole block each, built in landmarks.js
export const LANDMARKS = { '2,4': ['spire', 'deco', 342], '-3,7': ['mast', 'deco', 457], '3,12': ['slope', 'ribbon', 281], '0,9': ['terminal', 'granite', 34] };
export function lotsOf(i, j) {
  { const m = LANDMARKS[i + ',' + j], B = m && blockRect(i, j); if (m) return [{ x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, h: m[2], tiers: null, style: m[1], seed: (hash(i, j, 9) & 4095) / 4096 + 1 / 9000, landmark: m[0] }]; }
  const B = blockRect(i, j), R = rng(hash(i, j, 5)), w = B.x1 - B.x0, d = B.z1 - B.z0, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, D = district(cx, cz), out = [], cap = B.x0 > 0 || i < 0 ? sunCap(cz < -840 ? i : 9, cz) : 1e9; if (w < 12) return out;
  let last = '', lastH = 0;
  const lot = (x0, x1, z0, z1, o = {}) => { const W = Math.min(x1 - x0, z1 - z0), area = (x1 - x0) * (z1 - z0), hot = D.d * (o.avenue ? 1.12 : .82), small = W < 11.5; let st, h, n = 0;
    do {
      const tower = !small && W > 19 && (o.tower || R() < hot * hot * .95 + .038);
      if (o.style) st = o.style; else if (tower) st = pick(R, { curtain: 1.5, steel: .9, bronze: 1.15, blue: 1 + D.d * .5, deco: 1.7, granite: .8, pomo: 1, ribbon: .5, white: D.d < .5 ? .9 : .15, balcony: D.d < .5 ? .9 : .1 });
      else if (small) st = pick(R, { walkup: 2.2, brown: o.avenue ? .3 : 1.6 + D.res * 3, iron: .3 + D.loft * 2.2, brick: .7, loft: .15 });
      else st = pick(R, { brick: 1.9, loft: 1 + D.loft * 3.2, iron: .35 + D.loft * 1.6, white: .8 + D.res * .8, balcony: .5 + D.res * .5, deco: 1.2 * (.5 + D.d), granite: .5 + D.d * .5, ribbon: .75, walkup: W < 18 ? 1.1 : .2, garage: area > 420 ? .22 + D.shore * .8 : .0, pomo: .25 + D.d * .3, bronze: D.d * .4 });
      const r = R(), r2 = R();
      if (tower) h = st === 'white' || st === 'balcony' ? 58 + r * 60 : 74 + 52 * r + (30 + 300 * D.d) * Math.pow(r2, 1.55);
      else h = { walkup: 15 + 7 * r, brown: 13 + 4.5 * r, iron: 19 + 13 * r, garage: 14 + 14 * r, loft: 26 + 34 * r * (.6 + D.d), brick: 20 + 40 * r * r2 + 26 * D.d * r, white: 34 + 34 * r, balcony: 36 + 34 * r, ribbon: 24 + 44 * r * (.5 + D.d), deco: 32 + 44 * r + 34 * D.d * r2, granite: 30 + 50 * r * (.5 + D.d), pomo: 34 + 60 * r * (.4 + D.d), bronze: 46 + 60 * r }[st];
      const giant = tower && W > 21 && !o.max && (hash(Math.round(x0), Math.round(z0), 31) & 1023) < 175; /* the few that stand out of the haze and draw the skyline */ if (giant) { h = 215 + (hash(Math.round(x0), Math.round(z0), 32) & 255) / 255 * 165; if (!TALL.has(st) || st === 'ribbon') st = 'deco'; }
      if (o.max) h = Math.min(h, o.max * (.8 + .2 * R())); h = Math.min(h, Math.max(4.2, W) * (giant ? 13.5 : tower ? 11.5 : 6)); if (h > cap) { h = cap * (.72 + .28 * R()); if (GLASS_STYLE.has(st) || st === 'pomo') st = 'ribbon'; }
      h = snap(st, h, st === 'brown' ? 0 : 5.2);
    } while (++n < 7 && ((st === last && !(st === 'brown' && R() < .75)) || Math.abs(h - lastH) < 2.6 && st !== 'brown'));
    if (h > 120 && !TALL.has(st) && st !== 'white' && st !== 'balcony') st = 'deco'; last = st; lastH = h; const L = { x0, x1, z0, z1, h, tiers: null, style: st, seed: Math.floor(R() * 4096) / 4096 + 1 / 9000 }; out.push(L); return L; };
  // cut a strip into lots. dir 'z': side by side along z
  const strip = (dir, x0, x1, z0, z1, lo, hi, o) => { let a = dir === 'z' ? z0 : x0; const e = dir === 'z' ? z1 : x1; while (a < e - .5) { let s = lo + (hi - lo) * R(); if (e - a - s < lo * .8) s = e - a; const c = a + .03, f = a + s - .03; dir === 'z' ? lot(x0, x1, c, f, o) : lot(c, f, z0, z1, o); a += s; } };

  const hero = i >= -1 && i <= 0 && j >= HERO_ROWS[0] && j <= HERO_ROWS[1], k = R(), heroMax = hero && j >= 0 ? (j < 1 ? 330 : 190) : 0;
  if (hero || w < 40) { strip('z', B.x0, B.x1, B.z0, B.z1, 18, 44, { avenue: 1, max: heroMax || (w < 40 ? 60 : 0) }); return out; }
  const P = D.shore > .25 && k < .55 ? 'yard' : D.d > .5 ? (k < .22 ? 'podium' : k < .40 ? 'slab' : k < .62 ? 'pair' : 'columns') : D.d > .22 ? (k < .10 ? 'slab' : k < .18 ? 'podium' : k < .55 ? 'columns' : 'rows') : k < .10 ? 'slab' : k < .22 ? 'columns' : 'rows';
  if (P === 'podium' && cap > 90) { const t = 4 + 5 * R(), q = 17 + 14 * R(), L = lot(B.x0, B.x1, B.z0, B.z1, { tower: 1 }), y = snap(L.style, Math.min(q, L.h * .4)), a = 8 + R() * 16, b = 8 + R() * 16, c = 8 + R() * 20, e = 10 + R() * 22; if (L.h < 100) L.h = snap(L.style, 100 + 130 * R()); L.tiers = [[0, y, B.x0, B.x1, B.z0, B.z1]]; massing(L, R, [B.x0 + a, B.x1 - b, B.z0 + c, B.z1 - e], y, t); return out; }
  if (P === 'slab' && cap > 60) { // a slab in the open, low building behind it
    const al = R() < .5, th = 19 + 8 * R(), pad = 7 + 7 * R(), rest = 26 + 10 * R(); if (al) { const L = lot(B.x0 + pad, B.x1 - rest - 6, B.z1 - pad - th, B.z1 - pad, { tower: 1, avenue: 1 }); void L; strip('z', B.x1 - rest, B.x1, B.z0, B.z1, 16, 34, { avenue: 1 }); strip('x', B.x0, B.x1 - rest - .06, B.z0, B.z0 + 26, 14, 30, {}); }
    else { lot(B.x0 + pad, B.x0 + pad + th, B.z0 + pad, B.z1 - pad, { tower: 1, avenue: 1 }); strip('z', B.x1 - 40, B.x1, B.z0, B.z1, 16, 34, { avenue: 1 }); } return out; }
  if (P === 'pair') { const g = 7 + 6 * R(), m = B.x0 + w * (.42 + .16 * R()); lot(B.x0, m - g / 2, B.z0, B.z1, { tower: 1, avenue: 1 }); strip('z', m + g / 2, B.x1, B.z0, B.z1, 26, 48, { avenue: 1 }); return out; }
  if (P === 'yard') { strip('z', B.x0, B.x0 + w * .55, B.z0, B.z1, 26, 60, { max: 34 }); strip('z', B.x0 + w * .55 + 9, B.x1, B.z0, B.z1, 22, 40, { max: 26 }); return out; }
  const big = D.d > .3; if (P === 'columns') { const g = big ? 3 + 4 * R() : 8 + 6 * R(), m = cx + (R() - .5) * 8; strip('z', B.x0, m - g / 2, B.z0, B.z1, big ? 17 : 8, big ? 42 : 24, { avenue: 1 }); last = ''; strip('z', m + g / 2, B.x1, B.z0, B.z1, big ? 17 : 8, big ? 42 : 24, { avenue: 1 }); return out; }
  { // rows: shops and flats on the avenues, narrow houses along the cross streets, yards between their backs
    const a = 19 + 6 * R(), b = 19 + 6 * R(), nar = R() < .45 + D.res * .4 - D.loft * .4, dp = nar ? 17 + 3 * R() : 33 + 7 * R(), dq = nar ? 17 + 3 * R() : 33 + 7 * R(); strip('z', B.x0, B.x0 + a, B.z0, B.z1, 7.6, big ? 30 : 19, { avenue: 1 }); last = ''; strip('z', B.x1 - b, B.x1, B.z0, B.z1, 7.6, big ? 30 : 19, { avenue: 1 });
    const y = [B.x0 + a + (nar ? 3 : .06), B.x1 - b - (nar ? 3 : .06)], br = nar && R() < .62; last = ''; strip('x', y[0], y[1], B.z1 - dp, B.z1, nar ? 6 : 12, nar ? 9 : 26, br ? { style: 'brown' } : {}); last = ''; strip('x', y[0], y[1], B.z0, B.z0 + dq, nar ? 6 : 12, nar ? 9 : 26, br ? { style: R() < .7 ? 'brown' : 'walkup' } : {}); }
  return out;
}

// Setbacks. Appends to L.tiers from height y on, starting with the footprint f = [x0, x1, z0, z1]
export function massing(L, R = rng(Math.floor(L.seed * 1e6)), f = [L.x0, L.x1, L.z0, L.z1], y = 0, edge = 0) {
  const T = L.tiers || (L.tiers = []), st = L.style, h = L.h, add = (y1, g) => { y1 = y1 >= h - 4 ? h : y + snap(st, y1 - y, y > 0 ? 0 : st === 'brown' ? 0 : 5.2); T.push([y, Math.min(y1, h), ...g]); y = Math.min(y1, h); }, inset = (g, a, b, c, d) => { const w = g[1] - g[0], e = g[3] - g[2], k = Math.min(1, (w - 9) / Math.max(a + b, .1), (e - 9) / Math.max(c + d, .1)); return k <= .05 ? g : [g[0] + a * k, g[1] - b * k, g[2] + c * k, g[3] - d * k]; }; void edge;
  const s = (a, b) => a + (b - a) * R();
  if (st === 'deco' || (st === 'granite' && h > 70) || (st === 'brick' && h > 62)) { // the 1916 zoning profile: a street wall, then steps, then a shaft
    let g = f; const n = h > 170 ? 4 : h > 95 ? 3 : h > 50 ? 2 : 1; const marks = n === 1 ? [] : n === 2 ? [s(.68, .82)] : n === 3 ? [s(.34, .5), s(.74, .86)] : [s(.22, .34), s(.42, .56), s(.82, .9)]; for (const m of marks) { add(y + (h - y) * m * (y > 0 ? .8 : 1), g); const a = h > 95 ? s(3, 8) : s(2.4, 4.5); g = inset(g, R() < .85 ? a : 0, R() < .85 ? a * s(.7, 1.3) : 0, R() < .85 ? a * s(.7, 1.4) : 0, R() < .85 ? a * s(.7, 1.4) : 0); } if (y < h - 1) add(h, g); }
  else if (st === 'ribbon' && h > 34) { let g = f; const n = h > 60 ? 3 : 2; for (let i = 0; i < n - 1; i++) { add(y + (h - y) * s(.5, .7), g); g = inset(g, s(0, 4), s(0, 4), s(2, 5), s(2, 5)); } add(h, g); }
  else if (st === 'pomo' && h > 90) { add(h * s(.1, .2), f); const g = inset(f, s(1.5, 4), s(1.5, 4), s(1.5, 4), s(1.5, 4)); add(h * .9, g); add(h, inset(g, 2.6, 2.6, 2.6, 2.6)); }
  else if ((st === 'curtain' || st === 'blue') && h > 110 && R() < .6) { if (R() < .5) { add(h * s(.12, .25), f); const g = inset(f, s(1, 9), s(1, 9), s(1, 9), s(1, 9)); if (R() < .5) { add(h * s(.62, .84), g); add(h, inset(g, s(0, 7), s(0, 7), s(0, 9), s(0, 9))); } else add(h, g); } else { add(h * s(.55, .8), f); add(h, inset(f, s(0, 8), s(0, 8), s(0, 10), s(0, 10))); } }
  else if ((st === 'white' || st === 'balcony') && h > 40) { add(h - 2.92 * (2 + Math.floor(3 * R())), f); add(h, inset(f, s(1.5, 4), s(1.5, 4), s(1.5, 4), s(1.5, 4))); }
  else if (st === 'loft' && h > 44) { add(h - 4.3 * (1 + Math.floor(3 * R())), f); add(h, inset(f, s(0, 5), s(0, 5), s(2, 5), s(2, 5))); }
  else add(h, f);
  return L;
}
