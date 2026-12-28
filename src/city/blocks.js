import { M4 } from './geo.js';
import { rng } from '../engine/core.js';
import { L } from './textures.js';
import { EXTENT } from './layout.js';
import { ID, BLANK, mirror } from './kit.js';
import { RIMS } from './parts.js';
import { crownBoxes } from './crowns.js';
import { LANDMARK } from './landmarks.js';
import { addHits } from './hits.js';
import { lotsOf, massing, blockRect, hash, GLASS_STYLE, HERO_BACK, HERO_ROWS } from './lots.js';

// Turns the lots of lots.js into buildings: works out which walls are fronts, party walls or rear walls, chooses materials, and dresses
// roofs and fronts. Tiers (what the player can hit) are made at once for the whole city, trim and furniture only when a block comes near.
const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]], ANG = [Math.PI / 2, -Math.PI / 2, 0, Math.PI];
const pickOf = (R, a) => a[Math.floor(R() * a.length)], jit = (R, c, k = .08) => { const v = 1 + (R() - .5) * 2 * k; return c.map((x) => x * v * (1 + (R() - .5) * k * .6)); };
const RED = [[.95, .9, .86], [1.05, .92, .84], [.80, .68, .64], [1.0, .82, .72], [.86, .74, .68], [.66, .56, .54], [1.18, 1.0, .9]], BUFF = [[.86, .70, .46], [.92, .80, .58], [.78, .62, .42], [.95, .86, .70], [.70, .52, .38]], WHITE = [[1.15, 1.14, 1.10], [1.02, 1.03, 1.02], [1.12, 1.07, .96]], GREYB = [[.50, .48, .46], [.40, .38, .37]];
const GLASS = { curtain: [[.42, .62, .80], [.38, .66, .66], [.60, .66, .72], [.62, .74, .78], [.80, .68, .54]], steel: [[.60, .66, .72], [.80, .68, .54], [.40, .46, .52]], bronze: [[.62, .46, .30], [.50, .40, .30], [.42, .40, .38]], blue: [[.42, .78, .92], [.46, .86, .84], [.52, .72, .98], [.70, .88, .96]] };
const IRON = [[1.15, 1.10, .98], [.98, .92, .78], [.62, .66, .68], [1.2, 1.2, 1.18], [.36, .46, .42], [.80, .66, .56]], BROWN = [[.62, .42, .32], [.54, .38, .30], [.70, .50, .38], [.60, .47, .40]];
function palette(st, R) {
  let layer, tint, trim = [L.LIME, .84, .82, .78], cor = null; const k = R();
  switch (st) {
    case 'deco': k < .62 ? (layer = L.LIME, tint = jit(R, [[1, .98, .94], [.96, .95, .93], [.98, .93, .86], [.86, .84, .80]][Math.floor(R() * 4)])) : (layer = L.PALE, tint = jit(R, pickOf(R, BUFF))); break;
    case 'brick': k < .66 ? (layer = L.BRICK, tint = jit(R, pickOf(R, RED))) : (layer = L.PALE, tint = jit(R, pickOf(R, k < .9 ? BUFF : GREYB))); break;
    case 'loft': k < .5 ? (layer = L.BRICK, tint = jit(R, pickOf(R, RED))) : k < .85 ? (layer = L.PALE, tint = jit(R, pickOf(R, BUFF))) : (layer = L.LIME, tint = [.9, .88, .84]); break;
    case 'iron': layer = L.STONE; tint = jit(R, pickOf(R, IRON)); trim = [L.STONE, ...tint]; break;
    case 'white': layer = L.PALE; tint = jit(R, pickOf(R, WHITE), .05); break;
    case 'balcony': k < .5 ? (layer = L.PALE, tint = jit(R, pickOf(R, WHITE), .05)) : k < .8 ? (layer = L.PALE, tint = jit(R, pickOf(R, BUFF))) : (layer = L.CONCRETE, tint = [1.1, 1.08, 1.02]); break;
    case 'brown': layer = L.STONE; tint = jit(R, pickOf(R, BROWN)); trim = [L.STONE, ...tint]; break;
    case 'granite': k < .22 ? (layer = L.GRANITE, tint = jit(R, [.94, .92, .92])) : (layer = L.LIME, tint = jit(R, [.92, .92, .92])); break;
    case 'pomo': k < .7 ? (layer = L.LIME, tint = jit(R, pickOf(R, [[1.0, .74, .64], [.92, .88, .84], [.62, .64, .68], [1.04, .86, .68]]))) : (layer = L.STONE, tint = jit(R, [.86, .74, .60])); break;
    case 'ribbon': k < .55 ? (layer = L.PALE, tint = jit(R, pickOf(R, k < .3 ? WHITE : BUFF))) : (layer = L.LIME, tint = jit(R, [.98, .97, .94])); break;
    case 'garage': layer = L.CONCRETE; tint = jit(R, [.95, .93, .9]); break;
    case 'walkup': k < .7 ? (layer = L.BRICK, tint = jit(R, pickOf(R, RED), .1)) : (layer = L.PALE, tint = jit(R, pickOf(R, k < .88 ? BUFF : [[.62, .66, .70], [.86, .84, .78], [.58, .30, .24]]))); break;
    default: layer = L.METAL; tint = pickOf(R, GLASS[st]).slice(); }
  const q = R(); cor = q < .34 ? [L.COPPER, 1, 1, 1] : q < .62 ? [L.LIME, .8, .78, .74] : q < .8 ? [L.STONE, .30, .34, .30] : q < .9 ? [L.STONE, .42, .26, .20] : [L.STONE, .85, .80, .68];
  const r2 = R(), rear = r2 < .46 ? [...jit(R, [.92, .80, .72]), L.BRICK] : r2 < .82 ? [...jit(R, [.62, .54, .44]), L.PALE] : [...jit(R, [.70, .68, .66]), L.CONCRETE]; return { layer, tint, trim, cor, rear }; }
// Streets have their colours: one block is mostly pale stone, the next sand, brown or soot. Brick keeps its red. Works on the finished palette, so that the dice of the layout fall as before
const HUES = [[1, 1, 1], [1.02, .84, .62], [.60, .49, .41], [.46, .45, .47], [.84, .56, .45], [.74, .72, .66]];
function recolour(P, seed, i, j) { if (P.layer === L.METAL || P.layer === L.BRICK || P.layer === L.CONCRETE) return P; const h = hash(i * 3 + 1, j * 5 + 2, 7), a = seed * 977.13 % 1, c = HUES[Math.floor((a < .5 ? h : seed * 391.7 % 1) * 6) % 6], k = .78 + .44 * (seed * 157.3 % 1); P.tint = P.tint.map((v, q) => v * (1 + (c[q] - 1) * k)); return P; }
const FRONT_BASE = { deco: ['arcade', 'shop', 'lobby'], brick: ['shop', 'store', 'arcade'], loft: ['shop', 'ironbase', 'service'], iron: ['ironbase'], white: ['arcade', 'store', 'lobby'], balcony: ['lobby', 'store', 'arcade'], granite: ['lobby', 'shop', 'arcade'], pomo: ['arcade', 'lobby', 'shop'], ribbon: ['shop', 'lobby'], garage: ['service'], walkup: ['store', 'store', 'shop'], curtain: ['lobby', 'shop'], steel: ['lobby', 'lobby', 'shop'], bronze: ['lobby'], blue: ['lobby', 'shop'] };
const PIER = new Set(['deco', 'granite', 'loft', 'iron', 'garage', 'curtain', 'steel', 'bronze']), CORNICE = { brick: 'corB', loft: 'corB', iron: 'corB', walkup: 'corT', brown: 'corT', granite: 'corB', deco: 'corS' };

export class Builder {
  constructor(stream, solids, crowns) { this.s = stream; this.solids = solids; this.crowns = crowns; this.count = 0; this.props = []; /* solid roof furniture, grows as blocks are dressed */ }
  // one tier: drawn, streamed and collided with
  tier(b, x0, x1, y0, y1, z0, z1, o) { const t = this.s.tier({ x0, x1, y0, y1, z0, z1, seed: o.seed, layer: o.layer, tint: o.tint, glass: o.glass ? 1 : 0, sides: o.sides, base: o.base || [-1, -1, -1, -1], gh: o.gh || 0, roof: o.roof ?? 1, rear: o.rear, par: o.par || null }); this.solids.push({ min: [x0, y0, z0], max: [x1, y1, z1], style: o.glass ? 0 : 1, look: mirror(o.glass, o.layer, o.tint, o.sides), seed: o.seed, rim: o.par ? RIMS[o.par] : 0 }); b.fit({ x0, x1, y0, y1: y1 + 8, z0, z1 }); return t; }
  block(i, j) { const lots = lotsOf(i, j), B = blockRect(i, j), b = this.s.block((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2); if (!lots.length) return; const made = lots.map((l) => this.house(b, l, lots, B, i, j)); b.jobs = made; b.make = (q, m) => this.dress(q, m); }

  // a building with its own plan (landmarks.js), dressed like the others
  landmark(b, l) { const s = this, m = { l, st: l.style, glass: false, P: null, face: [2, 2, 2, 2], nh: [0, 0, 0, 0], T: [], roof: 4, tower: true, R: Math.floor(l.seed * 1e9), front: ID[l.style], landmark: 1 }; this.count++;
    LANDMARK[l.landmark](l, { set mat(q) { m.st = q.st; m.front = ID[q.st]; m.P = { layer: q.layer, tint: q.tint, trim: q.trim, cor: q.trim, rear: [...q.tint, q.layer] }; },
      add(x0, x1, y0, y1, z0, z1, sides, base, par) { s.tier(b, x0, x1, y0, y1, z0, z1, { seed: l.seed, layer: m.P.layer, tint: m.P.tint, rear: m.P.rear, glass: 0, sides, base, gh: base[0] >= 0 || base[1] >= 0 ? 5.2 : 0, roof: 4, par }); m.T.push({ y0, y1, x0, x1, z0, z1, sides, base, last: false, par }); },
      top(kind, x, y, z, a) { s.s.sky(kind, M4(x, y, z, a), [7, 3, l.seed, 1], [1, 1, 1, 0]); }, hit(q) { s.crowns.push(q); }, solid(x0, x1, y0, y1, z0, z1, rim) { s.solids.push({ min: [x0, y0, z0], max: [x1, y1, z1], style: 1, seed: l.seed, rim }); },
      hip(x, y, z, w, h, d) { s.s.sky('crPyr', M4(x, y, z, 0, w, h, d), [L.COPPER, 1, l.seed, 0], [1, 1, 1, 0]); crownBoxes('crPyr', x, y, z, w, h, d, { seed: l.seed }, s.crowns); }, wedge(x, y, z, w, h, d, c, layer) { s.s.sky('crWedge', M4(x, y, z, 0, w, h, d), [layer, 1, l.seed, 0], [...c, 0]); crownBoxes('crWedge', x, y, z, w, h, d, { seed: l.seed }, s.crowns); } }); return m; }

  house(b, l, lots, B, i, j) {
    if (l.landmark) return this.landmark(b, l);
    const R = rng(Math.floor(l.seed * 9e6) + 17), st = l.style, glass = GLASS_STYLE.has(st), P = recolour(palette(st, R), l.seed, i, j), T = l.tiers || massing(l).tiers, top = T[T.length - 1], N = [l.x1, l.x0, l.z1, l.z0], E = [B.x1, B.x0, B.z1, B.z0], hero = i >= -1 && i <= 0 && j >= HERO_ROWS[0] && j <= HERO_ROWS[1]; this.count++;
    // what each side of the lot looks at: 2 street, 1 yard or gap, 0 a neighbour standing right against it (nh = its height)
    const nh = [0, 0, 0, 0], face = DIR.map(([dx], s) => { if (Math.abs(N[s] - E[s]) < .5 && !(hero && Math.abs(E[s]) === HERO_BACK)) return 2; let k = 1; for (const o of lots) { if (o === l) continue; const gap = s === 0 ? o.x0 - l.x1 : s === 1 ? l.x0 - o.x1 : s === 2 ? o.z0 - l.z1 : l.z0 - o.z1, ov = dx ? Math.min(o.z1, l.z1) - Math.max(o.z0, l.z0) : Math.min(o.x1, l.x1) - Math.max(o.x0, l.x0); if (gap > -.2 && gap < .6 && ov > 2) { k = 0; nh[s] = Math.max(nh[s], o.h); } } return k; });
    const tower = l.h > 110 || glass || (l.h > 62 && (st === 'white' || st === 'balcony' || st === 'pomo')), front = ID[st], bs = FRONT_BASE[st], b0 = bs && bs[Math.floor(R() * bs.length)], gh = st === 'brown' ? 0 : 5.2, roofKind = glass || st === 'pomo' || st === 'ribbon' ? (R() < .6 ? 0 : 3) : st === 'walkup' || st === 'brown' || st === 'brick' ? (R() < .42 ? 2 : R() < .7 ? 1 : 0) : R() < .45 ? 0 : R() < .75 ? 1 : 4;
    const rearSt = st === 'garage' ? ID.garage : ID.rear, m = { l, st, glass, P, face, nh, T: [], roof: roofKind, tower, R: Math.floor(R() * 1e9), i, j, front }, par = glass ? 'parG' : st === 'brown' || st === 'garage' ? 'parS' : 'parM';
    T.forEach((t, k) => { const [y0, y1, x0, x1, z0, z1] = t, C = [x1, x0, z1, z0], sides = [], base = [], last = k === T.length - 1; for (let s = 0; s < 4; s++) { const flush = Math.abs(C[s] - N[s]) < .3, f = flush ? face[s] : tower || face[s] === 2 ? 2 : 1; let id;
          if (f === 2) id = front; else if (f === 1) id = tower ? front : rearSt; else { const over = y1 - Math.max(y0, nh[s]), w = s < 2 ? z1 - z0 : x1 - x0; id = tower && over > 6 ? front : over > 16 && R() < .42 ? rearSt : BLANK + (over > 15 && w > 9 && R() < .5 ? (1 + Math.floor(R() * 8)) / 64 : 0); }
          sides.push(id); base.push(k ? -1 : f === 2 ? ID[st === 'garage' ? 'service' : b0] ?? -1 : f === 1 ? (tower && glass ? ID.lobby : ID.service) : BLANK); }
      const q = { seed: l.seed, layer: P.layer, tint: P.tint, rear: P.rear, glass, sides, base, gh: k ? 0 : gh, roof: roofKind, par }; this.tier(b, x0, x1, y0, y1, z0, z1, q); m.T.push({ y0, y1, x0, x1, z0, z1, sides, base, last, par }); });
    // plant rooms, stair and lift bulkheads: small tiers of their own, so that they can be hit and landed on
    const [, y, x0, x1, z0, z1] = top, w = x1 - x0, d = z1 - z0, add = (a, b_, c, e, h, sd, par2 = 'parS', o = {}) => { this.tier(b, a, b_, y, y + h, c, e, { seed: l.seed, layer: o.layer ?? L.METAL, tint: o.tint || [.52, .52, .51], rear: P.rear, glass: 0, sides: [sd, sd, sd, sd], roof: 1, par: par2 }); m.T.push({ y0: y, y1: y + h, x0: a, x1: b_, z0: c, z1: e, sides: [sd, sd, sd, sd], base: [-1, -1, -1, -1], last: false, par: par2, box: 1 }); };
    m.top = { x0, x1, z0, z1, y }; m.keep = []; const crown = l.h > 118 && w > 12 && d > 12 ? this.crown(b, m, R) : 0;
    if (!crown && w > 11 && d > 11) { if (glass || st === 'pomo' || st === 'ribbon' || l.h > 90) { const a = w * (.16 + .16 * R()), c = d * (.16 + .16 * R()), sh = (R() - .5) * .5, H = l.h > 140 ? 8.4 : 4.2; add(x0 + a * (1 + sh), x1 - a * (1 - sh), z0 + c, z1 - c, H, ID.louver, 'parS', { tint: glass ? [.55, .56, .58] : [.6, .58, .54] }); m.keep.push([x0 + a * (1 + sh), x1 - a * (1 - sh), z0 + c, z1 - c, H]); }
      else { const n = l.h > 34 && w * d > 330 ? 2 : 1; for (let k = 0; k < n; k++) { const bw = 3 + 2.4 * R(), bd = 3.4 + 3.4 * R(), px = x0 + 1.6 + (w - bw - 3.2) * (n > 1 ? (k ? .62 + .3 * R() : .05 + .3 * R()) : .2 + .6 * R()), pz = z0 + 1.6 + (d - bd - 3.2) * (.25 + .5 * R()), H = 2.9 + (k ? 2.2 : 0) * R(); add(px, px + bw, pz, pz + bd, H, BLANK, 'parS', { layer: P.rear[3], tint: P.rear }); m.keep.push([px, px + bw, pz, pz + bd, H]); } } }
    return m; }

  // tops of the tall ones
  crown(b, m, R) { const { l, st, glass, P, top } = m, w = top.x1 - top.x0, d = top.z1 - top.z0, cx = (top.x0 + top.x1) / 2, cz = (top.z0 + top.z1) / 2, k = R(), q = { seed: l.seed, layer: P.layer, tint: P.tint, rear: P.rear, glass, roof: 1 }; 
    const step = (n, k0, f, sid, par) => { let a = top.x0, c = top.x1, e = top.z0, g = top.z1, y = top.y; for (let i = 0; i < n; i++) { const s = Math.min(c - a, g - e), o = Math.max(1.2, s * k0); if (s - 2 * o < 5) break; a += o; c -= o; e += o; g -= o; const h = f * (n - i > 1 ? 3 : 2); this.tier(b, a, c, y, y + h, e, g, { ...q, sides: [sid, sid, sid, sid], par }); m.T.push({ y0: y, y1: y + h, x0: a, x1: c, z0: e, z1: g, sides: [sid, sid, sid, sid], base: [-1, -1, -1, -1], last: true, par }); y += h; } return { a, c, e, g, y }; };
    const put = (kind, x, y, z, sx, sy, sz, col, layer = L.COPPER) => { crownBoxes(kind, x, y, z, sx, sy, sz, { seed: l.seed, style: glass ? 0 : 1 }, this.crowns); this.s.sky(kind, M4(x, y, z, 0, sx, sy, sz), [layer, 1, l.seed, 0], [...col, 0]); b.fit({ x0: x - sx / 2, x1: x + sx / 2, y0: y, y1: y + sy, z0: z - sz / 2, z1: z + sz / 2 }); };
    if (glass) { if (k < .30) { put('crWedge', cx, top.y, cz, w - .1, 12 + R() * 22, d - .1, [[.62, .64, .67], [.40, .42, .46], [.56, .47, .38], [.74, .75, .76]][Math.floor(l.seed * 631.7 % 1 * 4)], L.METAL); return 1; } if (k < .42) { const h = 40 + 50 * R(); put('crMast', cx + (R() - .5) * w * .2, top.y + 4, cz, 1.6, h, 1.6, [1, 1, 1], L.METAL); } return 0; }
    if (st === 'deco' || st === 'granite' || st === 'pomo') { const s = k < .8 ? step(2 + Math.floor(R() * 2), .13 + .07 * R(), l.h > 60 ? (st === 'deco' ? 3.7 : st === 'pomo' ? 3.95 : 4) : 3.7, m.front, 'parM') : { a: top.x0 + 1, c: top.x1 - 1, e: top.z0 + 1, g: top.z1 - 1, y: top.y }, sw = s.c - s.a, sd = s.g - s.e, q2 = R();
      if (q2 < .52 || k >= .8) put('crPyr', (s.a + s.c) / 2, s.y, (s.e + s.g) / 2, sw - .9, Math.min(sw, sd) * (.75 + R() * .9), sd - .9, R() < .6 ? [1, 1, 1] : [.42, .44, .48], R() < .75 ? L.COPPER : L.TAR); if (q2 > .70 && l.h > 170) put('crMast', (s.a + s.c) / 2, s.y + (q2 < .52 ? Math.min(sw, sd) * .8 : 0), (s.e + s.g) / 2, 1.5, 26 + R() * 40, 1.5, [1, 1, 1], L.METAL); return 1; }
    return 0; }

  // ---------------------------------------------------------------- trim and furniture, when the block comes near
  dress(b, m) {
    const R = rng(m.R), { l, st, glass, P, face } = m, seed = l.seed, white = [1, 1, 1, 1], cor = CORNICE[st];
    for (const t of m.T) { const w = t.x1 - t.x0, d = t.z1 - t.z0, corner = [[t.x1, t.z1], [t.x0, t.z0], [t.x0, t.z1], [t.x1, t.z0]], len = [d, d, w, w], up = m.T.filter((o) => o.y0 > t.y1 - .1 && o.y0 < t.y1 + .1), aT = [...P.tint, -P.layer];
      const flushUp = [0, 1, 2, 3].map((s) => up.some((o) => Math.abs([o.x1, o.x0, o.z1, o.z0][s] - [t.x1, t.x0, t.z1, t.z0][s]) < .25)), street = [0, 1, 2, 3].map((s) => t.sides[s] === m.front && !t.box);
      for (let s = 0; s < 4; s++) { const M = (y, sy = 1) => M4(corner[s][0], y, corner[s][1], ANG[s], len[s], sy, 1); if (t.par && !flushUp[s]) b.put(t.par, M(t.y1), [0, 0, seed, 0], t.par === 'parG' ? white : t.box ? [...(t.sides[0] === ID.louver ? [.55, .55, .54] : P.rear.slice(0, 3)), -(t.sides[0] === ID.louver ? L.METAL : P.rear[3])] : street[s] ? aT : [...P.rear.slice(0, 3), -P.rear[3]]);
        if (street[s] && !flushUp[s] && cor && (t.last || st === 'deco' || st === 'granite')) { const big = t.last && cor !== 'corS', kind = big ? cor : 'corS', c = kind === 'corS' ? P.trim : P.cor, sq = !(street[s < 2 ? 2 : 0] || street[s < 2 ? 3 : 1]); b.put(kind + (sq ? 'q' : ''), M(t.y1), [c[0], 1, seed, 0], [c[1], c[2], c[3], 0]); if (big) { const n = Math.round(len[s] / (cor === 'corT' ? 1.5 : .9)), T = [[0, -1], [0, 1], [1, 0], [-1, 0]][s]; for (let i = 0; i < n; i++) { const u = (i + .5) * len[s] / n; b.put(cor === 'corT' ? 'bracket' : 'dentil', M4(corner[s][0] + T[0] * u, t.y1 - .1, corner[s][1] + T[1] * u, ANG[s]), [c[0], 1, seed, 0], [c[1], c[2], c[3], 0]); } } }
        if (t.base[s] >= 0 && t.base[s] < BLANK && face[s] === 2 && st !== 'garage') b.put(glass ? 'bandG' : 'bandM', M(5.05), [P.trim[0], 1, seed, 0], glass ? white : [P.trim[1], P.trim[2], P.trim[3], 0]);
        const left = [3, 2, 0, 1][s]; /* the side around the left end of this one */ if (!t.box && PIER.has(st) && (street[s] || street[left])) b.put(glass ? 'pierG' : 'pierM', M4(corner[s][0], t.y0, corner[s][1], ANG[s], 1, t.y1 - t.y0 - (glass ? 0 : .05), 1), [0, 0, seed, 0], glass ? white : aT); }
      if (!t.box) this.roof(b, m, t, up, R); }
    m.hit = true; if (!m.landmark) this.street(b, m, R); }
  // roof furniture: never through a bulkhead or an upper tier
  roof(b, m, t, up, R) {
    const { st, glass } = m, w = t.x1 - t.x0, d = t.z1 - t.z0, y = t.y1, used = up.map((o) => [o.x0, o.x1, o.z0, o.z1]), Q4 = () => Math.floor(R() * 4) * Math.PI / 2, free = (x, z, r) => { if (x - r < t.x0 + .7 || x + r > t.x1 - .7 || z - r < t.z0 + .7 || z + r > t.z1 - .7) return false; for (const u of used) if (x + r > u[0] && x - r < u[1] && z + r > u[2] && z - r < u[3]) return false; return true; };
    const place = (kind, r, n = 1, o = {}) => { for (let k = 0; k < n; k++) for (let tr = 0; tr < 7; tr++) { const x = t.x0 + r + .8 + R() * (w - 2 * r - 1.6), z = t.z0 + r + .8 + R() * (d - 2 * r - 1.6); if (!free(x, z, r)) continue; const s = o.s ? o.s[0] + (o.s[1] - o.s[0]) * R() : 1; const M = M4(x, y, z, o.free ? R() * 6.28 : Q4(), s, s, s); if (!m.hit) addHits(kind, M, this.props); b.put(kind, M, [0, 0, R(), 0], o.t || [.8 + .4 * R(), .8 + .35 * R(), .8 + .3 * R(), 1]); used.push([x - r * .8, x + r * .8, z - r * .8, z + r * .8]); break; } }, area = w * d - used.reduce((a, u) => a + (u[1] - u[0]) * (u[3] - u[2]), 0), W1 = [1, 1, 1, 1];
    /* pipes, pads and gangways lie flat, so they fill the big empty roofs without being in anybody's way. Dice of their own: the solid things stay where they are */
    const flat = () => { const Q = rng(m.R + Math.floor(t.y0 * 7) + 5), n = Math.min(9, Math.floor(area / 170)); for (let k = 0; k < n; k++) { const [kind, r] = Q() < .55 ? ['pipes', 3.6] : ['walk', 3.5]; for (let tr = 0; tr < 6; tr++) { const x = t.x0 + r + .8 + Q() * (w - 2 * r - 1.6), z = t.z0 + r + .8 + Q() * (d - 2 * r - 1.6); if (!free(x, z, r)) continue; b.put(kind, M4(x, y, z, Math.floor(Q() * 4) * Math.PI / 2), [0, 0, Q(), 0], W1); used.push([x - r, x + r, z - r, z + r]); break; } } };
    if (!t.last) { if (area > 60) { place('vent', .6, 1 + Math.floor(area / 160)); if (R() < .5) place('cond', .8, 1 + Math.floor(3 * R())); } if (area > 220) flat(); return; }
    if (w < 6 || d < 6) return; const old = st === 'brick' || st === 'walkup' || st === 'loft' || st === 'iron' || st === 'deco' || st === 'granite';
    if (old && t.y1 > 19 && R() < (st === 'loft' || st === 'iron' ? .85 : .6)) place('tower', 2.7, area > 700 && R() < .5 ? 2 : 1, { free: 1, s: [.82, 1.12] });
    if (glass || st === 'ribbon' || st === 'pomo' || st === 'white' || st === 'balcony') { place('cooling', 2.4, area > 260 ? 1 + Math.floor(R() * 3) : R() < .5 ? 1 : 0, { t: W1 }); place('hvac', 2.2, Math.min(5, Math.floor(area / 130))); place('duct', 4.2, area > 240 ? 1 + Math.floor(R() * 2) : 0, { t: W1 }); }
    else { place('hvac', 2.2, area > 220 ? 1 + Math.floor(R() * 3) : R() < .4 ? 1 : 0); place('chimney', 1, 1 + Math.floor(R() * 2.4)); if (area > 120) place('skylight', 2.3, 1 + Math.floor(R() * 2), { t: W1 }); if (area > 300) place('duct', 4.2, R() < .6 ? 1 : 0, { t: W1 }); }
    place('cond', .8, 1 + Math.floor(R() * 4)); place('pipes', 3.6, Math.min(3, Math.floor(area / 110)), { t: W1 }); place('walk', 3.5, Math.min(3, Math.floor(area / 120)), { t: W1 }); place('vent', .5, 2 + Math.floor(area / 90)); if (R() < .4) place('antenna', 1, 1, { free: 1, t: W1, s: [.6, 1.05] }); }
  // fire escapes, window units, steps, canopies
  street(b, m, R) {
    const { l, st, face, P } = m, t = m.T[0]; if (!t) return; const ang = ANG, corner = [[t.x1, t.z1], [t.x0, t.z0], [t.x0, t.z1], [t.x1, t.z0]], T = [[0, -1], [0, 1], [1, 0], [-1, 0]], len = [t.z1 - t.z0, t.z1 - t.z0, t.x1 - t.x0, t.x1 - t.x0]; const at = (s, u, y, o = 0) => M4(corner[s][0] + T[s][0] * u + DIR[s][0] * o, y, corner[s][1] + T[s][1] * u + DIR[s][1] * o, ang[s]);
    const FL = { walkup: 3.15, brick: 3.3, loft: 4.3, iron: 4.5, rear: 3.2, white: 2.92 }, rows = (H, gh) => { const n = Math.max(1, Math.round((t.y1 - gh) / H)); return [n, (t.y1 - gh) / n]; };
    for (let s = 0; s < 4; s++) { const isRear = t.sides[s] === ID.rear, front = t.sides[s] === m.front && face[s] === 2; if (t.y1 > 90) break;
      if ((front && (st === 'walkup' || (st === 'brick' && t.y1 < 34 && R() < .6) || (st === 'loft' && R() < .3) || (st === 'iron' && R() < .4))) || (isRear && t.y1 < 60 && R() < .45)) { const H = isRear ? 3.2 : FL[st], gh = t.base[s] >= 0 ? 5.2 : 0, [n, fh] = rows(H, gh), cols = len[s] > 24 ? 2 : 1, W = isRear ? 3.6 : { walkup: 2.7, brick: 2.8, loft: 5.4, iron: 2.9 }[st], nb = Math.max(1, Math.round(len[s] / W)), bw = len[s] / nb, sc = fh / 3.3;
        if (len[s] > 5.6) for (let c = 0; c < cols; c++) { const u0 = Math.max(.4, Math.min(len[s] - 5, Math.round((len[s] * (c + .5) / cols - 2.3) / bw) * bw + .1)); for (let f = 1; f < n; f++) { const fl = f % 2, M = at(s, u0 + (fl ? 4.6 : 0), gh + f * fh + .72 * sc); M.elements[4] = 0; for (let q = 0; q < 3; q++) { if (fl) M.elements[q] *= -1; M.elements[4 + q] *= sc; } b.put(fl ? 'fireF' : 'fire', M, [0, 0, R(), 0], P.cor[0] === L.COPPER ? [.55, .6, .55, 1] : [.8, .8, .8, 1]); } } }
      if ((front && (st === 'walkup' || st === 'brick')) || isRear) { const H = isRear ? 3.2 : FL[st], gh = t.base[s] >= 0 ? 5.2 : 0, [n, fh] = rows(H, gh), W = isRear ? 3.6 : st === 'walkup' ? 2.7 : 2.8, nb = Math.max(1, Math.round(len[s] / W)), bw = len[s] / nb, sill = isRear ? .95 : st === 'walkup' ? .8 : .95; for (let f = 0; f < n; f++) for (let c = 0; c < nb; c++) if (R() < .20) b.put('ac', at(s, (c + (isRear ? .486 : .5)) * bw, gh + f * fh + sill * fh / H + .03), [0, 0, R(), 0], [.7 + .4 * R(), .7 + .4 * R(), .7 + .4 * R(), 1]); }
      if (front && st === 'brown' && len[s] < 12) { const nb = Math.max(1, Math.round(len[s] / 2.5)), u = (R() < .5 ? .5 : nb - .5) * len[s] / nb; b.put('stoop', at(s, u, 0, 0), [L.STONE, 0, R(), 0], P.tint.map((v, i) => v / BROWN[0][i]).concat(1)); }
      if (front && len[s] > 16 && (st === 'white' || st === 'balcony' || (st === 'brick' && t.y1 > 34) || st === 'deco') && R() < .7) b.put('canopy', at(s, len[s] * (.35 + .3 * R()), 0, 0), [Math.floor(R() * 99), 0, R(), 0], [1, 1, 1, 1]); } }
}
export function buildBlocks(builder, skip = new Set()) { for (let i = -EXTENT.x - 1; i <= EXTENT.x; i++) for (let j = EXTENT.j0; j <= EXTENT.j1; j++) if (!skip.has(i + ',' + j)) builder.block(i, j); }
