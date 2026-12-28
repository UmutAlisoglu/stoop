import * as THREE from 'three';
import { mat, rng } from '../engine/core.js';
import { SHADE } from '../city/materials.js';
import { curve, rbox, Parts, canvasTex, calm, clamp, SUNSOFT, noisy, low, uNz } from './street-kit.js';

// ================================================================== body design
// Every shell is an implicit solid (side profile ∩ plan ∩ front view, filleted) sampled by casting rays from a spine,
// so normals are exact gradients and highlights run clean over the panels. Units metres, +z is the nose, +x the driver side.
// curves: deck/half/bot/roof/belt over z, side/gs over y (inset / half width), front/rear/ws/rw over y (setback / z)
export const TYPES = {
  sedan: { L: 4.9, W: 1.84, H: 1.45, zf: 2.45, zr: -2.45, ax: [1.49, -1.335], wr: .335, ww: .225, yc: .62, hw: .92, crown: .075, rf: .22, rr: .14, rt: .11,
    deck: [[-2.45, 1.05], [-2.28, 1.085], [-1.9, 1.075], [-1.2, 1.0], [0, .975], [.9, .985], [1.15, .975], [1.5, .945], [1.9, .885], [2.2, .80], [2.45, .68]],
    half: [[-2.45, .85], [-1.9, .905], [-1.3, .925], [-.6, .915], [0, .912], [.7, .915], [1.4, .925], [1.95, .90], [2.45, .85]],
    side: [[.15, .10], [.24, .06], [.34, .028], [.48, .010], [.62, 0], [.76, .004], [.88, .020], [.98, .05], [1.1, .10]],
    front: [[.10, .22], [.22, .10], [.34, .035], [.46, .006], [.56, 0], [.64, .02], [.70, .055], [.78, .15], [.88, .36]], pf: [.40, 2.6],
    rear: [[.15, .20], [.28, .09], [.42, .025], [.58, 0], [.68, .012], [.78, .05], [.92, .055], [1.02, .02], [1.1, .0]], pr: [.22, 2.8],
    bot: [[-2.45, .34], [-2.1, .24], [-1.7, .18], [0, .17], [2.0, .17], [2.45, .22]],
    roof: [[-1.6, 1.33], [-1.1, 1.40], [-.6, 1.437], [-.15, 1.45], [.25, 1.435], [.6, 1.38], [1, 1.3]], rc: .055,
    gs: [[.8, .83], [.96, .805], [1.08, .775], [1.2, .728], [1.32, .665], [1.42, .595], [1.5, .53]], gz: [[-2, -.10], [-1.3, -.035], [-.4, 0], [.5, 0], [1.1, -.03]],
    ws: [[.85, 1.24], [.96, 1.06], [1.08, .84], [1.2, .62], [1.32, .38], [1.42, .14], [1.5, -.1]], kw: .20, rw: [[.95, -2.12], [1.06, -1.96], [1.16, -1.70], [1.26, -1.42], [1.35, -1.12], [1.42, -.84]], kr: .12,
    belt: [[-2, 1.05], [-1.2, 1.01], [0, .975], [1, .955]], yh: 1.40, yhr: 1.375, yb: .985, ybr: 1.105, drop: .115, ap: .10, cp: .26 },
  csuv: { L: 4.62, W: 1.86, H: 1.70, zf: 2.31, zr: -2.31, ax: [1.385, -1.32], wr: .365, ww: .235, yc: .74, hw: .93, crown: .07, rf: .22, rr: .12, rt: .10,
    deck: [[-2.31, 1.08], [-1.6, 1.09], [0, 1.06], [.9, 1.09], [1.3, 1.075], [1.7, 1.03], [2.02, .955], [2.31, .84]],
    half: [[-2.31, .87], [-1.7, .92], [-1.25, .935], [-.5, .912], [.3, .912], [1.2, .935], [1.8, .905], [2.31, .855]],
    side: [[.18, .08], [.28, .045], [.40, .012], [.55, .012], [.72, 0], [.88, .006], [1.0, .024], [1.1, .06], [1.2, .11]],
    front: [[.15, .20], [.28, .08], [.42, .022], [.56, 0], [.72, .004], [.84, .03], [.92, .08], [1.0, .2], [1.1, .42]], pf: [.33, 2.8],
    rear: [[.2, .18], [.36, .06], [.5, .008], [.64, 0], [.78, .025], [.92, .05], [1.08, .06], [1.2, .08]], pr: [.17, 3],
    bot: [[-2.31, .36], [-1.95, .27], [-1.5, .21], [0, .20], [1.8, .20], [2.31, .27]],
    roof: [[-2.2, 1.60], [-1.8, 1.645], [-1.1, 1.685], [-.4, 1.70], [.15, 1.68], [.5, 1.63], [1, 1.5]], rc: .05,
    gs: [[.95, .85], [1.08, .83], [1.2, .80], [1.35, .755], [1.5, .69], [1.62, .62], [1.72, .55]], gz: [[-2.2, -.065], [-1.5, -.025], [-.4, 0], [.5, 0], [1.2, -.03]],
    ws: [[.95, 1.32], [1.07, 1.12], [1.2, .90], [1.35, .66], [1.5, .40], [1.62, .16], [1.72, -.08]], kw: .20, rw: [[1.0, -2.21], [1.15, -2.15], [1.3, -2.07], [1.45, -1.97], [1.58, -1.86], [1.7, -1.72]], kr: .10,
    belt: [[-2.3, 1.20], [-1.5, 1.155], [-.4, 1.10], [1.2, 1.065]], yh: 1.645, yhr: 1.555, yb: 1.095, ybr: 1.175, drop: .125, ap: .10, cp: .24, up: 1, rails: 1 },
  mini: { L: 5.17, W: 1.99, H: 1.77, zf: 2.585, zr: -2.585, ax: [1.62, -1.44], wr: .355, ww: .235, yc: .74, hw: .995, crown: .07, rf: .26, rr: .14, rt: .11,
    deck: [[-2.58, 1.04], [-1.6, 1.03], [0, 1.02], [1.0, 1.05], [1.5, 1.03], [1.95, .965], [2.3, .87], [2.58, .74]],
    half: [[-2.58, .92], [-1.9, .975], [-1.3, .995], [0, .98], [1.3, .99], [1.95, .96], [2.58, .89]],
    side: [[.15, .09], [.26, .045], [.40, .012], [.6, 0], [.8, .004], [.94, .022], [1.06, .06], [1.2, .12]],
    front: [[.12, .2], [.25, .08], [.38, .022], [.52, 0], [.66, .012], [.76, .05], [.85, .13], [.96, .34]], pf: [.42, 2.6],
    rear: [[.2, .15], [.36, .05], [.5, .006], [.66, 0], [.8, .02], [.95, .03], [1.1, .04], [1.2, .05]], pr: [.16, 3],
    bot: [[-2.58, .33], [-2.2, .23], [-1.7, .17], [0, .165], [2.1, .17], [2.58, .24]],
    roof: [[-2.45, 1.67], [-2, 1.71], [-1.2, 1.755], [-.3, 1.77], [.3, 1.75], [.75, 1.68], [1.2, 1.55]], rc: .05,
    gs: [[.95, .905], [1.08, .885], [1.25, .845], [1.42, .79], [1.58, .715], [1.7, .635], [1.8, .56]], gz: [[-2.5, -.05], [-1.7, -.015], [0, 0], [.9, -.01], [1.6, -.06]],
    ws: [[.95, 1.62], [1.05, 1.42], [1.2, 1.12], [1.35, .84], [1.5, .56], [1.64, .27], [1.76, -.02]], kw: .24, rw: [[1.0, -2.52], [1.2, -2.47], [1.4, -2.39], [1.55, -2.31], [1.68, -2.20], [1.78, -2.06]], kr: .09,
    belt: [[-2.6, 1.13], [-1.5, 1.08], [0, 1.045], [1.5, 1.02]], yh: 1.71, yhr: 1.60, yb: 1.06, ybr: 1.12, drop: .13, ap: .12, cp: .20, up: 1, rails: 1 },
  fsuv: { L: 5.73, W: 2.06, H: 1.93, zf: 2.865, zr: -2.865, ax: [1.92, -1.48], wr: .405, ww: .275, yc: .86, hw: 1.03, crown: .045, rf: .16, rr: .10, rt: .085,
    deck: [[-2.87, 1.17], [0, 1.17], [1.1, 1.215], [1.6, 1.205], [2.1, 1.185], [2.5, 1.15], [2.87, 1.08]],
    half: [[-2.87, .965], [-2.0, 1.015], [-1.4, 1.03], [-.6, 1.01], [.6, 1.01], [1.9, 1.03], [2.4, 1.01], [2.87, .965]],
    side: [[.22, .08], [.32, .045], [.46, .010], [.7, 0], [.9, .002], [1.04, .012], [1.14, .04], [1.25, .09]],
    front: [[.2, .16], [.32, .06], [.46, .012], [.62, 0], [.9, .0], [1.0, .012], [1.08, .05], [1.16, .14], [1.25, .3]], pf: [.24, 3],
    rear: [[.25, .14], [.42, .03], [.56, 0], [.7, .012], [.9, .03], [1.1, .035], [1.3, .05]], pr: [.10, 3.4],
    bot: [[-2.87, .42], [-2.4, .33], [-1.9, .27], [0, .26], [2.2, .27], [2.87, .33]],
    roof: [[-2.8, 1.85], [-2.3, 1.895], [-1.2, 1.925], [-.1, 1.93], [.4, 1.90], [.75, 1.83], [1.2, 1.7]], rc: .04,
    gs: [[1.05, .94], [1.2, .922], [1.4, .885], [1.6, .835], [1.75, .78], [1.86, .715], [1.96, .63]], gz: [[-2.8, -.05], [-1.8, -.01], [0, 0], [.7, 0], [1.4, -.03]],
    ws: [[1.05, 1.43], [1.2, 1.24], [1.35, 1.05], [1.5, .86], [1.65, .66], [1.8, .44], [1.92, .20]], kw: .17, rw: [[1.1, -2.80], [1.3, -2.76], [1.5, -2.70], [1.7, -2.62], [1.82, -2.54], [1.93, -2.40]], kr: .07,
    belt: [[-2.9, 1.235], [0, 1.215], [1.4, 1.205]], yh: 1.86, yhr: 1.76, yb: 1.235, ybr: 1.26, drop: .12, ap: .10, cp: .16, up: 1, rails: 1 },
  van: { L: 5.95, W: 2.06, H: 2.72, zf: 2.975, zr: -2.975, ax: [1.97, -1.70], wr: .355, ww: .235, yc: 1.05, hw: 1.03, crown: .06, rf: .22, rr: .07, rt: .10,
    deck: [[-2.98, 1.2], [1.2, 1.2], [1.8, 1.19], [2.2, 1.14], [2.55, 1.05], [2.8, .95], [2.98, .84]],
    half: [[-2.98, .985], [-2, 1.02], [0, 1.03], [1.6, 1.02], [2.2, .985], [2.98, .90]],
    side: [[.2, .06], [.32, .03], [.5, .008], [.8, 0], [1.05, .01], [1.2, .03], [1.3, .06]],
    front: [[.2, .16], [.34, .06], [.48, .01], [.62, 0], [.78, .02], [.9, .07], [1.0, .17], [1.1, .34]], pf: [.34, 2.8],
    rear: [[.2, .06], [.4, .01], [.6, 0], [1.0, .012], [1.4, .02]], pr: [.05, 5],
    bot: [[-2.98, .42], [-2, .3], [0, .27], [2.2, .25], [2.98, .30]],
    roof: [[-2.98, 2.68], [-2.4, 2.715], [0, 2.72], [.6, 2.70], [1.0, 2.60], [1.3, 2.44], [1.7, 2.2]], rc: .06,
    gs: [[1.0, .99], [1.4, .985], [1.8, .955], [2.2, .905], [2.45, .86], [2.6, .81], [2.75, .73]], gz: [[-3, -.02], [-2, 0], [.8, 0], [1.6, -.02], [2.3, -.09]],
    ws: [[1.0, 2.38], [1.15, 2.20], [1.35, 1.99], [1.6, 1.74], [1.85, 1.50], [2.05, 1.32], [2.3, 1.12], [2.6, .85], [2.75, .7]], kw: .24, rw: [[1, -2.965], [1.8, -2.955], [2.4, -2.93], [2.72, -2.86]], kr: .02,
    belt: [[-3, 1.25], [1, 1.25], [1.9, 1.2]], yh: 2.03, yhr: 2.05, yb: 1.2, ybr: 1.4, drop: .72, ap: .13, cp: 3.62, up: 1 },
  bus: { L: 12.2, W: 2.6, H: 3.05, zf: 6.1, zr: -6.1, ax: [3.95, -3.05], wr: .48, ww: .30, yc: 1.6, hw: 1.3, crown: .07, rf: .22, rr: .14, rt: .16,
    deck: [[-6.1, 2.98], [-5.6, 3.03], [0, 3.05], [5.4, 3.04], [6.1, 2.96]], half: [[-6.1, 1.27], [-5, 1.295], [0, 1.3], [5, 1.295], [6.1, 1.24]],
    side: [[.2, .05], [.32, .018], [.5, 0], [1.1, 0], [1.6, .006], [2.3, .022], [2.8, .05], [3.1, .10]],
    front: [[.2, .12], [.36, .03], [.55, 0], [1.0, .015], [1.6, .07], [2.2, .15], [2.7, .24], [3.05, .36]], pf: [.24, 3], rear: [[.2, .1], [.45, .02], [.7, 0], [1.6, .01], [2.6, .05], [3.0, .10]], pr: [.10, 4],
    bot: [[-6.1, .42], [-5, .30], [0, .26], [5, .28], [6.1, .36]] },
  cab: { L: 7.5, W: 2.06, H: 2.28, zf: 3.75, zr: 2.0, ax: [3.05, -1.55], wr: .385, ww: .25, yc: 1.15, hw: 1.0, crown: .05, rf: .16, rr: .05, rt: .09,
    deck: [[2.0, 1.24], [3.4, 1.24], [3.75, 1.2]], half: [[2.0, .99], [3.0, 1.0], [3.75, .97]], side: [[.3, .03], [.5, .008], [.8, 0], [1.1, .01], [1.3, .05]],
    front: [[.3, .08], [.45, .01], [.6, 0], [.85, .012], [1.05, .035], [1.2, .07], [1.35, .12]], pf: [.16, 3.2], rear: [[.3, 0], [2, 0]], pr: [.01, 2], bot: [[2, .42], [3.75, .36]],
    roof: [[2.0, 2.24], [2.5, 2.28], [3.0, 2.25], [3.4, 2.1]], rc: .05, gs: [[1.1, .965], [1.4, .95], [1.7, .92], [2.0, .87], [2.2, .80], [2.3, .74]], gz: [[2, 0], [3.75, -.03]],
    ws: [[1.0, 3.72], [1.25, 3.655], [1.5, 3.57], [1.75, 3.47], [2.0, 3.35], [2.15, 3.22], [2.3, 3.0]], kw: .12, rw: [[1, 2.02], [2.3, 2.06]], kr: 0, belt: [[2, 1.27], [3.75, 1.22]], yh: 2.05, yhr: 1.95, yb: 1.27, ybr: 1.4, drop: .20, ap: .14, cp: .42, up: 1 },
};

const smax = (a, b, r) => { const h = Math.max(r - Math.abs(a - b), 0) / r; return Math.max(a, b) + h * h * r * .25; };
function model(T) {
  if (T.M) return T.M; const C = {}; for (const k of ['deck', 'half', 'side', 'front', 'rear', 'bot', 'roof', 'gs', 'gz', 'ws', 'rw', 'belt']) if (T[k]) C[k] = curve(T[k]);
  const body = (x, y, z) => { const q = x / T.hw; const d1 = x - (C.half(z) - C.side(y)), d2 = y - (C.deck(z) - T.crown * q * q), d3 = C.bot(z) - y, d4 = z - (T.zf - C.front(y) - T.pf[0] * Math.pow(Math.abs(q), T.pf[1])), d5 = (T.zr + C.rear(y) + T.pr[0] * Math.pow(Math.abs(q), T.pr[1])) - z; return smax(smax(smax(smax(d1, d4, T.rf), d5, T.rr), d2, T.rt), d3, .07); };
  const parts = (x, y, z) => { const q = x / .8; return [x - (C.gs(y) + C.gz(z)), y - (C.roof(z) - T.rc * q * q), (z - (C.ws(y) - T.kw * q * q)) * .62, ((C.rw(y) + T.kr * q * q) - z) * (T.up ? .95 : .5)]; };
  const gh = (x, y, z) => { if (!C.roof) return 9; const [a, b, c, d] = parts(x, y, z); return smax(smax(smax(smax(a, b, .13), c, .07), d, .09), T.yc - y, .01); };
  const f = (x, y, z) => { x = Math.abs(x); return -smax(-body(x, y, z), -gh(x, y, z), .035); };
  // signed distance to the glazing outline, negative on glass
  const glass = (x, y, z, n) => { x = Math.abs(x); const q = x / .8;
    if (!C.roof) { // bus: ribbon windows, deep windscreen
      if (n[2] > .5 && z > T.zf - .9) return Math.max(1.02 - y, y - 2.52, x - 1.10); return Math.max(1.22 - y, y - 2.36, z - 5.25, -5.0 - z, .4 - Math.abs(n[0])); }
    const b = body(x, y, z), g = gh(x, y, z); const wb = C.ws(T.yb) - T.kw * q * q - .03, wh = C.ws(T.yh) - T.kw * q * q; const wsD = Math.max(z - wb, wh - z, x - (C.gs(y) + C.gz(z) - .085)); const rwD = T.up ? Math.max(T.ybr - y, y - T.yhr, x - (C.gs(y) + C.gz(z) - .105)) : Math.max(C.rw(T.ybr) + T.kr * q * q - z, z - (C.rw(T.yhr) + T.kr * q * q), x - (C.gs(y) + C.gz(z) - .085));
    const sd = Math.max(C.belt(z) + .028 - y, y - (C.roof(z) - T.drop), z - (C.ws(y) - T.kw * q * q - T.ap), C.rw(y) + T.kr * q * q + T.cp - z);
    if (b < g + .004) return n[1] > .6 ? Math.max(.02, z > 0 ? z - wb : .1) : Math.max(.004, C.belt(z) + .028 - y); const [a, r, c, d] = parts(x, y, z); const mx = Math.max(a, r, c, d); return mx === a ? sd : mx === c ? wsD : mx === d ? rwD : Math.max(.004, Math.min(z > 0 ? wsD : 9, z < 0 ? rwD : 9)); };
  const grad = (x, y, z) => { const e = .009; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  return (T.M = { f, grad, glass, C });
}

// ray-cast shell: straight rings along the body, hemispherical fans over nose and tail
function shell(P, T, nm, nc, m, fine) {
  const { f, grad, glass } = model(T); const cap = Math.min(.8, (T.zf - T.zr) * .42), z1 = T.zf - cap, z0 = T.zr + cap; const rings = [];
  for (let i = nc; i >= 1; i--) rings.push([z0, -i / nc]); for (let i = 0; i <= nm; i++) rings.push([z0 + (z1 - z0) * i / nm, 0]); for (let i = 1; i <= nc; i++) rings.push([z1, i / nc]);
  const R = rings.map(([zo, h]) => { const ph = h * Math.PI / 2 * (.72 + .28 * Math.abs(h)), cp = Math.cos(ph), s = Math.sin(ph); const at = (th, r) => [Math.cos(th) * cp * r, T.yc + Math.sin(th) * cp * r, zo + s * r];
    let r = .8; const cast = (th) => { const g = (q) => { const p = at(th, q); return f(p[0], p[1], p[2]); }; let a = r, st = .04; if (g(a) < 0) { while (g(a) < 0 && a < 4) a += st; var lo = a - st, hi = a; } else { while (g(a) >= 0 && a > .02) a -= st; var lo = a, hi = a + st; } for (let k = 0; k < 12; k++) { const q = (lo + hi) / 2; g(q) < 0 ? lo = q : hi = q; } r = (lo + hi) / 2; return at(th, r); };
    const pts = [], ns = []; for (let k = 0; k <= fine; k++) { const p = cast(-Math.PI / 2 + Math.PI * k / fine); pts.push(p); ns.push(grad(p[0], p[1], p[2])); }
    const cum = [0]; for (let k = 1; k <= fine; k++) { const a = pts[k - 1], b = pts[k]; const ds = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), c = clamp(ns[k][0] * ns[k - 1][0] + ns[k][1] * ns[k - 1][1] + ns[k][2] * ns[k - 1][2], -1, 1); const yy = (a[1] + b[1]) / 2; cum.push(cum[k - 1] + ds * (yy < T.yc * .45 ? .4 : 1) + .16 * Math.acos(c)); }
    const out = []; let k = 0; for (let q = 0; q < m; q++) { const w = cum[fine] * q / (m - 1); while (k < fine - 1 && cum[k + 1] < w) k++; const u = (w - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]); const th = -Math.PI / 2 + Math.PI * (k + clamp(u)) / fine; r = Math.hypot(pts[k][0], pts[k][1] - T.yc, pts[k][2] - zo); out.push(cast(th)); } return out; });
  for (const s of [1, -1]) { const b = P.P.length / 3; for (const ring of R) for (const p of ring) { const n = grad(Math.max(p[0], .0005), p[1], p[2]); if (p[0] < .002) n[0] = 0; P.raw([p[0] * s, p[1], p[2]], [n[0] * s, n[1], n[2]], [0, glass(p[0], p[1], p[2], n), 0, 0]); }
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < m - 1; k++) { const a = b + i * m + k, d = a + m; s > 0 ? P.I.push(a, a + 1, d + 1, a, d + 1, d) : P.I.push(a, d + 1, a + 1, a, d, d + 1); } }
}

// ------------------------------------------------------------------ fittings
const K = { SHELL: 0, BLACK: 1, TYRE: 2, RIM: 3, CHROME: 4, PAINT: 5, TLIGHT: 6, AD: 7, PANEL: 8, ALU: 9, AMBER: 10, RED: 11, LED: 12, LADDER: 13, WELL: 14, DOOR: 15, MIRROR: 16, WHITE: 17 };
function wheels(P, T, lod) {
  const dual = T === TYPES.cab; for (const wz of T.ax) for (const s of [-1, 1]) { const R = T.wr, xo = T.W / 2 - (dual ? .02 : .035), w = dual && wz < 0 ? .5 : T.ww, seg = lod ? 12 : 26; const M = new THREE.Matrix4().makeRotationZ(-s * Math.PI / 2).setPosition(s * xo, R, wz);
    P.gb(K.TYRE, (g) => { const a = g.count; g.lathe(0, 0, 0, lod ? [[R * .5, -w], [R, -w + .02], [R, -.02], [R * .7, 0]] : [[R * .62, -w], [R * .93, -w], [R * .985, -w + .03], [R, -w + .06], [R, -.055], [R * .985, -.025], [R * .94, -.004], [R * .80, .004], [R * .70, -.004], [R * .67, -.012]], seg); g.xform(a, M); });
    P.gb(K.RIM, (g) => { const a = g.count; g.lathe(0, 0, 0, lod ? [[R * .7, -.004], [.001, -.02]] : [[R * .68, -.006], [R * .655, -.012], [R * .63, -.055], [R * .40, -.050], [R * .16, -.028], [.001, -.026]], seg); g.xform(a, M); for (let i = a; i < g.count; i++) { g.u[i * 2] = (g.p[i * 3 + 2] - wz) / R; g.u[i * 2 + 1] = (g.p[i * 3 + 1] - R) / R; } }, lod ? 0 : 1);
    if (!lod) P.gb(K.WELL, (g) => { const Ro = R + .075, x1 = s * (T.W / 2 - .012), x0 = s * (T.W / 2 - .46), n = 14; for (let i = 0; i < n; i++) { const a = -.25 + (Math.PI + .5) * i / n, b = -.25 + (Math.PI + .5) * (i + 1) / n; const p = (x, t) => [x, R + Math.sin(t) * Ro, wz + Math.cos(t) * Ro], N = [0, -Math.sin((a + b) / 2), -Math.cos((a + b) / 2)]; s > 0 ? g.quad(p(x1, a), p(x0, a), p(x0, b), p(x1, b), N) : g.quad(p(x0, a), p(x1, a), p(x1, b), p(x0, b), N); } s > 0 ? g.quad([x0, .15, wz + Ro], [x0, .15, wz - Ro], [x0, R + Ro, wz - Ro], [x0, R + Ro, wz + Ro], [1, 0, 0]) : g.quad([x0, .15, wz - Ro], [x0, .15, wz + Ro], [x0, R + Ro, wz + Ro], [x0, R + Ro, wz - Ro], [-1, 0, 0]); }); }
}
const surf = (T, x, z, y0 = 3.4) => { const { f } = model(T); let y = y0; while (y > .3 && f(x, y, z) > 0) y -= .01; return y; };
function fittings(P, T, name, lod) {
  const { C } = model(T); wheels(P, T, lod); const car = !!T.roof && name !== 'cab';
  if (car && lod < 2) { const my = T.yb + .055, mz = C.ws(my) - T.kw * 1.0 - .10, mx = T.W / 2 + .005; for (const s of [-1, 1]) { P.gb(K.PAINT, (g) => { const a = g.count; rbox(g, .05, -.03, -.055, .05 + (name === 'van' ? .20 : .185), name === 'van' ? .34 : .115, .07, .045, 'xXyYzZ', lod ? 1 : 3); g.xform(a, new THREE.Matrix4().makeScale(s, 1, 1).setPosition(s * (mx - .02), my, mz)); if (s < 0) for (let i = 0; i < g.i.length; i += 3) { const t = g.i[i + 1]; g.i[i + 1] = g.i[i + 2]; g.i[i + 2] = t; } });
      P.gb(K.BLACK, (g) => g.tube([s * (mx - .12), my - .03, mz + .035], [s * (mx + .06), my + .0, mz + .01], .022, .018, 6, false)); P.gb(K.MIRROR, (g) => { const a = mx + .045, b = mx + .20 - .02, h = name === 'van' ? .31 : .095; s > 0 ? g.quad([b, my - .01, mz - .0565], [a, my - .01, mz - .0565], [a, my + h, mz - .0565], [b, my + h, mz - .0565], [0, 0, -1]) : g.quad([-a, my - .01, mz - .0565], [-b, my - .01, mz - .0565], [-b, my + h, mz - .0565], [-a, my + h, mz - .0565], [0, 0, -1]); }); } }
  if (car && !lod) {
    // wipers resting on the glass, shark fin, roof rails, spoiler blade
    P.gb(K.BLACK, (g) => { for (const [xa, xb] of [[.62, .04], [-.02, -.60]]) { const pt = (x, up) => { const q = x / .8, y = T.yb + up; const z = C.ws(y) - T.kw * q * q; return [x, y + .022, z + .012]; }; const A = pt(xa, .012), B = pt(xb, .062), D = pt((xa + xb) / 2 - .06, .0); g.tube(A, B, .009, .007, 5).tube(D, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + .012, (A[2] + B[2]) / 2 + .01], .010, .007, 5); }
      const zf = T.up ? C.rw(T.yhr) + .34 : -.86, y = surf(T, 0, zf, T.H + .1); g.quad([.022, y - .01, zf + .07], [.016, y - .01, zf - .08], [.003, y + .055, zf - .085], [.003, y + .05, zf - .055]).quad([-.016, y - .01, zf - .08], [-.022, y - .01, zf + .07], [-.003, y + .05, zf - .055], [-.003, y + .055, zf - .085]).quad([-.016, y - .01, zf - .08], [-.003, y + .055, zf - .085], [.003, y + .055, zf - .085], [.016, y - .01, zf - .08]); });
    if (T.rails) P.gb(name === 'fsuv' ? K.CHROME : K.BLACK, (g) => { const n = 10, a = C.ws(T.yh) - .32, b = C.rw(T.yhr) + .22; for (const s of [-1, 1]) { let p = null; for (let i = 0; i <= n; i++) { const z = a + (b - a) * i / n, x = C.gs(T.H - .05) - .012 + (i === 0 || i === n ? .012 : 0), y = surf(T, x, z, T.H + .1) + (i === 0 || i === n ? -.005 : .042); const q = [s * x, y, z]; if (p) g.tube(p, q, .014, .014, 6, false); p = q; } for (const u of [.33, .66]) { const z = a + (b - a) * u, x = C.gs(T.H - .05) - .012, y = surf(T, x, z, T.H + .1); g.tube([s * x, y - .01, z], [s * x, y + .042, z], .016, .013, 5, false); } } });
    if (T.up && name !== 'van') P.gb(K.PAINT, (g) => { const y = T.yhr + .045, z = C.rw(y); const a = g.count; rbox(g, -.60, y - .012, z - .10, .60, y + .028, z + .10, .018, 'xXyYzZ', 2); for (let i = a; i < g.count; i++) { const q = g.p[i * 3] / .8; g.p[i * 3 + 2] += T.kr * q * q; g.p[i * 3 + 1] -= q * q * .03 - (g.p[i * 3 + 2] - z) * .12; } });
    if (T.up && name !== 'van') P.gb(K.BLACK, (g) => { const y = T.ybr + .02, z = C.rw(y) - .018; g.tube([.02, y, z], [-.34, y + .05, C.rw(y + .05) - .012], .008, .006, 5); rbox(g, -.03, y - .02, z - .015, .05, y + .02, z + .02, .012); });
    if (name === 'sedan' || name === 'mini') P.gb(K.CHROME, (g) => { for (const s of name === 'sedan' ? [-1, 1] : [1]) { const a = g.count; g.lathe(0, 0, 0, [[.032, 0], [.034, .10], [.028, .10], [.026, .02]], 12); g.xform(a, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(s * .58, T.bot[0][1] + .02, T.zr + .16)); } });
  }
  if (name === 'van' && lod < 2) { // contractor rack: bars, ladders, conduit tube
    const y = T.H + .01; P.gb(K.BLACK, (g) => { for (const z of [-2.3, -1.1, .1]) { g.box(-.86, y + .10, z - .025, .86, y + .14, z + .025); for (const s of [-1, 1]) g.box(s * .84 - .02, y - .05, z - .02, s * .84 + .02, y + .12, z + .02); } }); P.gb(K.LADDER, (g) => { for (const x of [.30, .66]) g.box(x - .015, y + .15, -2.7, x + .015, y + .24, .5); for (let i = 0; i < 11; i++) g.box(.30, y + .18, -2.6 + i * .3, .66, y + .205, -2.57 + i * .3); }); P.gb(K.WHITE, (g) => g.tube([-.5, y + .23, -2.6], [-.5, y + .23, .3], .085, .085, lod ? 6 : 12)); P.gb(K.LADDER, (g) => { for (const x of [-.24, .06]) g.box(x - .014, y + .15, -2.4, x + .014, y + .22, .3); for (let i = 0; i < 9; i++) g.box(-.24, y + .17, -2.3 + i * .3, .06, y + .195, -2.27 + i * .3); }, 1); }
  if (name === 'cab') { // fibreglass box body on a steel frame
    const x = 1.16, y0 = .92, y1 = 3.28, a = -3.75, b = 1.86, sg = lod ? 1 : 2; P.gb(K.PANEL, (g) => rbox(g, -x, y0, a, x, y1, b, .035, 'xXyYZ', sg)); P.gb(K.DOOR, (g) => g.quad([x - .03, y0 + .03, a - .002], [-x + .03, y0 + .03, a - .002], [-x + .03, y1 - .03, a - .002], [x - .03, y1 - .03, a - .002], [0, 0, -1], [[1, 0], [0, 0], [0, 1], [1, 1]]));
    if (lod < 2) { P.gb(K.ALU, (g) => { const e = .055; for (const s of [-1, 1]) { rbox(g, Math.min(s * (x - .05), s * (x + .012)), y0 - .02, a - .012, Math.max(s * (x - .05), s * (x + .012)), y1 + .012, a + e, .012); rbox(g, Math.min(s * (x - .05), s * (x + .012)), y0 - .02, b - e, Math.max(s * (x - .05), s * (x + .012)), y1 + .012, b + .012, .012); rbox(g, Math.min(s * (x - .05), s * (x + .012)), y1 - .05, a, Math.max(s * (x - .05), s * (x + .012)), y1 + .014, b, .012); rbox(g, Math.min(s * (x - .05), s * (x + .012)), y0 - .03, a, Math.max(s * (x - .05), s * (x + .012)), y0 + .07, b, .012); } rbox(g, -x, y1 - .07, a - .014, x, y1 + .014, a + .05, .012); rbox(g, -x, y1 - .06, b - .05, x, y1 + .014, b + .014, .012); });
      P.gb(K.BLACK, (g) => { for (const s of [-1, 1]) { g.box(s * .42 - .05, .62, a + .05, s * .42 + .05, .92, 2.6); for (const z of [-.92, -2.2]) g.box(s * .9 - .26, .22, z - .01, s * .9 + .26, .86, z + .01); } for (let z = a + .3; z < b; z += .45) g.box(-1.1, .82, z - .03, 1.1, .92, z + .03); }); P.gb(K.ALU, (g) => { rbox(g, -1.1, .42, a - .06, 1.1, .54, a + .06, .015); g.box(-.95, .5, a, -.88, .92, a + .05).box(.88, .5, a, .95, .92, a + .05); rbox(g, -1.12, .84, a - .03, 1.12, .93, a + .03, .01); }); P.gb(K.RED, (g) => { for (const s of [-1, 1]) g.box(s * .98 - .11, .60, a - .035, s * .98 + .11, .76, a - .01, 'zxXyY'); for (const u of [-.18, 0, .18]) g.box(u - .035, y1 - .055, a - .03, u + .035, y1 - .02, a - .01, 'zxXyY'); for (const s of [-1, 1]) g.box(s * 1.07 - .035, y1 - .055, a - .03, s * 1.07 + .035, y1 - .02, a - .01, 'zxXyY'); }); P.gb(K.AMBER, (g) => { for (const u of [-1.05, -.18, 0, .18, 1.05]) g.box(u - .035, y1 - .055, b + .012, u + .035, y1 - .02, b + .03); }); }
    if (lod < 2) { // refrigeration unit on the bulkhead over the cab
      P.gb(K.WHITE, (g) => { rbox(g, -.88, 2.36, b + .01, .88, 3.12, b + .44, .06, 'xXyYZ', sg); rbox(g, -.80, 2.20, b + .01, .80, 2.36, b + .30, .03, 'xXyZ', 1); }); P.gb(K.BLACK, (g) => { for (let i = 0; i < 8; i++) g.box(-.74, 2.50 + i * .066, b + .44, .12, 2.535 + i * .066, b + .452, 'ZyY'); g.box(.24, 2.52, b + .44, .74, 2.98, b + .446, 'ZxXyY'); }); P.gb(K.ALU, (g) => { for (let i = 0; i < 5; i++) g.box(.27, 2.57 + i * .085, b + .446, .71, 2.585 + i * .085, b + .456, 'ZyY'); }); }
    if (lod < 2) for (const s of [-1, 1]) { P.gb(K.BLACK, (g) => { g.tube([s * .97, 1.35, 3.42], [s * 1.24, 1.38, 3.52], .016, .016, 5).tube([s * .93, 1.95, 3.30], [s * 1.24, 1.92, 3.52], .016, .016, 5); rbox(g, s * 1.24 - .11, 1.40, 3.47, s * 1.24 + .11, 1.90, 3.57, .03); }); P.gb(K.MIRROR, (g) => g.quad([s * 1.24 + .09, 1.43, 3.468], [s * 1.24 - .09, 1.43, 3.468], [s * 1.24 - .09, 1.87, 3.468], [s * 1.24 + .09, 1.87, 3.468], [0, 0, -1])); } }
  if (name === 'bus' && lod < 2) { // roof plant, hatches, mirrors, bike rack
    const y = 3.0, sg = lod ? 1 : 2; P.gb(K.WHITE, (g) => { rbox(g, -.98, y, -5.5, .98, y + .30, -3.2, .07, 'xXYzZ', sg); rbox(g, -.90, y, -2.6, .90, y + .24, -.2, .06, 'xXYzZ', sg); rbox(g, -.42, y, 1.15, .42, y + .13, 2.0, .04, 'xXYzZ', sg); rbox(g, -.42, y, 3.7, .42, y + .13, 4.55, .04, 'xXYzZ', sg); }); P.gb(K.BLACK, (g) => { for (let i = 0; i < 3; i++) { const z = -5.0 + i * .72; g.lathe(0, y + .30, z, [[.27, 0], [.27, .012], [.22, .016], [.05, .004]], lod ? 8 : 18); } for (const s of [-1, 1]) for (let i = 0; i < 9; i++) g.box(s * .985 - .004, y + .06, -5.3 + i * .23, s * .985 + .004, y + .22, -5.16 + i * .23); for (let i = 0; i < 12; i++) g.box(-.7, y + .24, -2.4 + i * .17, .7, y + .248, -2.31 + i * .17); });
    P.gb(K.BLACK, (g) => { for (const s of [-1, 1]) { g.tube([s * 1.12, 2.62, 5.86], [s * 1.46, 2.52, 6.22], .02, .02, 5).tube([s * 1.46, 2.52, 6.22], [s * 1.46, 2.32, 6.22], .02, .02, 5); rbox(g, s * 1.46 - .13, 1.86, 6.15, s * 1.46 + .13, 2.34, 6.28, .04, 'xXyYzZ', sg); } for (const y of [.55, .8]) g.tube([-.8, y, 6.18], [.8, y, 6.18], .02, .02, 5); for (const x of [-.6, 0, .6]) g.tube([x, .5, 6.12], [x, .95, 6.24], .016, .016, 5); g.tube([.3, y, 5.2], [.3, y + .28, 5.1], .008, .004, 4); }); P.gb(K.MIRROR, (g) => { for (const s of [-1, 1]) g.quad([s * 1.46 + .11, 1.89, 6.148], [s * 1.46 - .11, 1.89, 6.148], [s * 1.46 - .11, 2.31, 6.148], [s * 1.46 + .11, 2.31, 6.148], [0, 0, -1]); }); P.gb(K.LED, (g) => { g.quad([-.8, 2.60, 5.99], [.8, 2.60, 5.99], [.8, 2.84, 5.96], [-.8, 2.84, 5.96], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); g.quad([.45, 2.55, -6.09], [-.45, 2.55, -6.09], [-.45, 2.78, -6.075], [.45, 2.78, -6.075], [0, 0, -1], [[0, 0], [.42, 0], [.42, 1], [0, 1]]); g.quad([1.262, 2.42, 3.3], [1.262, 2.42, 2.1], [1.255, 2.62, 2.1], [1.255, 2.62, 3.3], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); g.quad([-1.262, 2.42, 2.1], [-1.262, 2.42, 3.3], [-1.255, 2.62, 3.3], [-1.255, 2.62, 2.1], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }); }
  if (name === 'cab' || name === 'bus') P.gb(K.BLACK, (g) => { const w = T.W / 2 - .3; g.box(-w, .3, T.ax[1] - .1, w, .5, T.ax[1] + .1); });
}
// roof gear for yellow cabs, separate geometry because only some cars carry it
export function taxiGear(T, ad, lod) { const P = new Parts(); const z = ad ? .10 : -.22; const y = surf(T, 0, z, T.H + .1) - .008;
  P.gb(K.BLACK, (g) => rbox(g, -.36, y, z - .07, .36, y + .03, z + .07, .01)); P.gb(K.TLIGHT, (g) => { const a = g.count; rbox(g, -.33, 0, -.062, .33, .145, .062, .028, 'xXYzZ', lod ? 1 : 3); for (let i = a; i < g.count; i++) { const h = g.p[i * 3 + 1] / .145; g.p[i * 3 + 2] *= 1 - .42 * h; g.p[i * 3] *= 1 - .10 * h; g.p[i * 3 + 1] += y + .028; } for (let i = a; i < g.count; i++) { const f = g.n[i * 3 + 2]; g.u[i * 2] = .5 + g.p[i * 3] / .62 * (f < 0 ? -1 : 1); g.u[i * 2 + 1] = (g.p[i * 3 + 1] - y - .028) / .145; } });
  if (ad) { const a = -.98, b = -.02, y1 = surf(T, 0, -.5, T.H + .1) + .02, h = .37; P.gb(K.BLACK, (g) => { const f = .30, t = .045; g.quad([-f, y1, b], [f, y1, b], [t, y1 + h, b - .05], [-t, y1 + h, b - .05]); g.quad([f, y1, a], [-f, y1, a], [-t, y1 + h, a + .05], [t, y1 + h, a + .05]); g.quad([t, y1 + h, b - .05], [t, y1 + h, a + .05], [-t, y1 + h, a + .05], [-t, y1 + h, b - .05], [0, 1, 0]); g.quad([f, y1, b], [f, y1, a], [t, y1 + h, a + .05], [t, y1 + h, b - .05]); g.quad([-f, y1, a], [-f, y1, b], [-t, y1 + h, b - .05], [-t, y1 + h, a + .05]); for (const zz of [a + .12, b - .12]) g.box(-.42, y1 - .03, zz - .03, .42, y1 + .0, zz + .03); });
    P.gb(K.AD, (g) => { const q = (s) => { const p = (u, v) => { const x = .285 + (.055 - .285) * v, e = .03 + .03 * v; return [s * (x + .012), y1 + .02 + (h - .035) * v, s > 0 ? b - e + (a - b + 2 * e) * u : a + e + (b - a - 2 * e) * u]; }; g.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), null, [[0, 0], [1, 0], [1, 1], [0, 1]]); }; q(1); q(-1); }); }
  return P.build(); }

const cache = new Map();
export function carGeo(name, lod) { const k = name + lod; if (cache.has(k)) return cache.get(k); const T = TYPES[name], P = new Parts(); const long = (T.zf - T.zr) / 4.9; const q = [[Math.round(50 * Math.min(1.5, long)) + 4, 14, 34, 84], [Math.round(20 * Math.min(1.5, long)), 7, 17, 48], [9, 3, 9, 30]][lod]; shell(P, T, q[0], q[1], q[2], q[3]); fittings(P, T, name, lod); const g = P.build(); cache.set(k, g); return g; }

// ================================================================== shader description per type
const seg = (a) => a.map((s) => new THREE.Vector4(...s)); const pad = (a, n) => { a = a.slice(0, n); while (a.length < n) a.push(new THREE.Vector4(9, 9, 9, 9)); return a; };
const poly = (...p) => { const o = []; for (let i = 0; i < p.length - 1; i++) o.push([...p[i], ...p[i + 1]]); return o; };
// H head lamp: s0,s1,ylo0,ylo1 / yup0,yup1,slant,style.  R tail lamp likewise. side segs are (z,y), top (|x|,z), rear (|x|,y)
const LOOK = {
  sedan: { H: [.44, 1.42, .600, .735, .672, .800, .9, 0], R: [.30, 1.16, .800, .800, .915, .945, -.6, 0], gr: [.40, .62, .33, .56], it: [.80, .24, .33, 0], pl: [.44, .665], cowl: [1.08, .20, .12, .93], ditch: [.535, .10, -.98, .011], rows: [.12, -.86, 99, 1.12], dash: [.50, .90, .42, 1.40], xs: [.80, .985, 1.36, .42], ch: [1.355, .20, 0, 0], trim: [.27, 0, 0, 0], hd: [.80, -.08, -.98, .03],
    side: [...poly([1.02, .955], [1.01, .72], [.93, .45], [.86, .26]), ...poly([-.10, .975], [-.09, .7], [-.14, .24]), ...poly([-1.13, 1.0], [-1.03, .82], [-.97, .70]), [.86, .245, -.92, .245], ...poly([1.92, .70], [1.84, .47]), ...poly([-1.80, .74], [-1.78, .47])], top: [...poly([.76, 1.1], [.80, 1.62], [.74, 2.06], [.60, 2.20]), ...poly([.60, 2.20], [.30, 2.285], [0, 2.30]), ...poly([.70, -1.90], [.74, -2.18], [.72, -2.40])], rear: [...poly([.73, 1.06], [.73, .93]), ...poly([.52, .80], [.52, .56], [0, .55])] },
  csuv: { H: [.50, 1.36, .795, .865, .870, .945, .7, 1], R: [.44, 1.10, .920, .90, 1.055, 1.075, -.5, 1], gr: [.50, .44, .56, .80], it: [.70, .30, .42, 1], pl: [.50, .755], cowl: [1.13, .20, .12, 1.0], ditch: [.565, .10, -1.7, .009], rows: [.10, -.86, 99, 1.28], dash: [.52, 1.02, .52, 1.64], xs: [.83, 1.10, 1.58, .55], ch: [1.60, .22, 0, 0], trim: [.40, 1, 0, 0], hd: [.90, -.10, -1.0, .03],
    side: [...poly([1.05, 1.06], [1.03, .8], [.95, .5], [.88, .32]), ...poly([-.12, 1.08], [-.11, .8], [-.15, .32]), ...poly([-1.16, 1.12], [-1.05, .92], [-.97, .80]), [.88, .30, -.90, .30], ...poly([1.80, .80], [1.76, .5]), ...poly([-1.80, .84], [-1.76, .52])], top: [...poly([.78, 1.12], [.80, 1.6], [.72, 2.0]), ...poly([.72, 2.0], [.4, 2.14], [0, 2.17])], rear: [...poly([.78, 1.5], [.76, 1.12], [.72, .92], [.70, .62]), ...poly([.70, .60], [0, .595])] },
  mini: { H: [.50, 1.50, .665, .80, .735, .875, .9, 0], R: [.42, 1.22, .885, .87, 1.02, 1.05, -.5, 0], gr: [.66, .74, .33, .60], it: [.84, .22, .31, 0], pl: [.44, .72], cowl: [1.40, .24, .16, 1.0], ditch: [.60, .25, -2.1, .010], rows: [.42, -.56, -1.55, 1.30], dash: [.86, .98, .42, 1.70], xs: [.88, 1.06, 1.63, .45], ch: [1.645, .22, 0, 0], trim: [.27, 0, 0, 0], hd: [.88, .18, -.86, .03],
    side: [...poly([1.30, 1.03], [1.27, .8], [1.17, .45], [1.12, .26]), ...poly([.14, 1.05], [.15, .7], [.10, .25]), ...poly([-1.08, 1.08], [-1.0, .85], [-.94, .75]), [-1.05, .995, -2.36, 1.03], [1.12, .245, -1.02, .245], ...poly([2.02, .76], [1.96, .5]), ...poly([-1.92, .84], [-1.88, .5])], top: [...poly([.84, 1.36], [.86, 1.8], [.78, 2.12]), ...poly([.78, 2.12], [.45, 2.30], [0, 2.36])], rear: [...poly([.84, 1.5], [.82, 1.08], [.80, .60]), [.80, .58, 0, .575]] },
  fsuv: { H: [.62, 1.14, .82, .82, 1.02, 1.03, .1, 2], R: [.80, 1.10, .86, .86, 1.42, 1.44, 0, 2], gr: [.60, .58, .60, 1.02], it: [.80, .40, .50, 1], pl: [.52, .93], cowl: [1.27, .17, .12, 1.16], ditch: [.64, .30, -2.4, .009], rows: [.38, -.62, -1.62, 1.46], dash: [.80, 1.16, .60, 1.86], xs: [.93, 1.24, 1.79, .62], ch: [1.80, .26, 0, 0], trim: [.42, 1, 0, 0], hd: [1.03, .22, -.86, .035],
    side: [...poly([1.24, 1.18], [1.22, .8], [1.20, .40]), ...poly([.14, 1.21], [.13, .8], [.10, .38]), ...poly([-1.10, 1.23], [-1.03, 1.0], [-1.0, .88]), [1.20, .375, -1.02, .375], ...poly([2.38, .86], [2.34, .5]), ...poly([-2.28, .86], [-2.24, .54])], top: [...poly([.86, 1.28], [.87, 2.0], [.84, 2.62]), ...poly([.84, 2.62], [.5, 2.74], [0, 2.76])], rear: [...poly([.80, 1.78], [.79, 1.2], [.78, .66]), [.78, .64, 0, .635]] },
  van: { H: [.56, 1.24, .82, .90, .96, 1.10, .5, 1], R: [.86, 1.10, 1.02, 1.02, 1.62, 1.62, 0, 2], gr: [.48, .52, .52, .86], it: [.74, .30, .42, 1], pl: [.46, .80], cowl: [2.24, .24, .20, 1.13], ditch: [9, 0, 0, .01], rows: [1.15, .85, 99, 1.62], dash: [1.72, 1.22, .55, 2.5], xs: [.97, 1.25, 2.05, .6], ch: [2.52, .24, 0, 0], trim: [.45, 1, 0, 0], hd: [1.05, .72, 9, .04],
    side: [...poly([1.86, 1.2], [1.80, .9], [1.60, .5], [1.58, .34]), ...poly([.60, 2.10], [.58, 1.2], [.56, .34]), ...poly([-.72, 2.18], [-.72, .34]), [.60, 2.14, -.72, 2.2], [1.58, .33, -1.2, .33], [-.72, 1.18, -2.9, 1.18], ...poly([2.42, .92], [2.36, .5])], top: [...poly([.78, 2.18], [.80, 2.5], [.6, 2.74], [0, 2.82])], rear: [[0, 2.5, 0, .5], ...poly([.90, 2.5], [.90, .5]), [.90, .5, 0, .5], [.90, 2.5, 0, 2.52]] },
  bus: { H: [.80, 1.16, .62, .62, .80, .80, 0, 2], R: [9, 9, 0, 0, 0, 0, 0, 0], gr: [0, 0, 9, 9], it: [.9, .30, .40, 1], pl: [.50, .62], cowl: [99, 0, 0, 9], ditch: [9, 0, 0, .01], rows: [99, 99, 99, 9], dash: [9, 9, .4, 2.6], xs: [1.28, 1.1, 2.5, .4], ch: [2.92, .3, 0, 0], trim: [.34, 0, 0, 0], hd: [9, 9, 9, 0],
    side: [[5.6, 1.14, -5.9, 1.14], [2.4, 1.14, 2.4, .3], [.9, 1.14, .9, .3], [-1.0, 1.14, -1.0, .3], [-2.2, 1.14, -2.2, .3], [-4.2, 1.14, -4.2, .3], [-5.2, 1.14, -5.2, .3], [5.7, .56, -5.9, .56], [6, 2.42, -6, 2.42]], top: [[0, 0, 1.25, 0], [0, 3.0, 1.25, 3.0], [0, -3, 1.25, -3], [1.08, 6, 1.08, -6]], rear: [[1.05, 1.32, 0, 1.32], [1.05, 1.32, 1.05, .5], [1.05, .5, 0, .5], [1.0, 2.4, 0, 2.4]] },
  cab: { H: [.60, 1.04, .72, .72, .92, .96, 0, 2], R: [9, 9, 0, 0, 0, 0, 0, 0], gr: [.50, .50, .70, .92], it: [.6, .46, .60, 1], pl: [.52, 9], cowl: [99, .12, .12, 1.25], ditch: [9, 0, 0, .01], rows: [2.55, 99, 99, 1.72], dash: [3.0, 1.30, .8, 2.2], xs: [.94, 1.28, 2.05, .9], ch: [9, 0, 0, 0], trim: [.5, 1, 0, 0], hd: [1.12, 2.5, 9, .04],
    side: [...poly([3.42, 1.24], [3.40, 1.0], [3.36, .85]), ...poly([2.32, 2.05], [2.30, 1.2], [2.30, .5])], top: [], rear: [] },
};
const order = Object.keys(TYPES);
export const typeIndex = (n) => order.indexOf(n);
function uniforms(name, dec) { const T = TYPES[name], L = LOOK[name], V = (...a) => new THREE.Vector4(...a); const P = [V(T.L, T.W, T.H, typeIndex(name)), V(...L.H.slice(0, 4)), V(...L.H.slice(4)), V(...L.R.slice(0, 4)), V(...L.R.slice(4)), V(...L.gr), V(...L.it), V(...L.pl, T.zf, T.zr), V(...L.cowl), V(...L.ditch), V(...L.rows), V(...L.dash), V(...L.xs), V(...L.ch), V(L.trim[0], T.ax[0], T.ax[1], T.wr), V(...L.hd), V(L.trim[1], T.yb, 0, 0)];
  return { uP: { value: P }, uSd: { value: pad(seg(L.side), 20) }, uTp: { value: pad(seg(L.top), 10) }, uRe: { value: pad(seg(L.rear), 8) }, uNs: { value: new THREE.Vector3(L.side.length, L.top.length, L.rear.length) }, uDec: { value: dec } }; }

// ------------------------------------------------------------------ decals: plates, medallion numbers, liveries, signs
export function decals() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.clearRect(0, 0, S, S); x.textAlign = 'center'; x.textBaseline = 'middle'; const R = rng(91); const A = 'ABCDEFGHJKLMNPRSTVWXYZ'; const l = () => A[Math.floor(R() * A.length)], d = () => Math.floor(R() * 10);
  for (let i = 0; i < 16; i++) { const X = (i % 8) * 256, Y = Math.floor(i / 8) * 128; const nj = i % 5 === 3; x.fillStyle = nj ? '#e9dfae' : '#eef0f1'; x.beginPath(); x.roundRect(X + 3, Y + 3, 250, 122, 12); x.fill(); if (nj) { const g = x.createLinearGradient(0, Y, 0, Y + 128); g.addColorStop(0, '#e3c35a'); g.addColorStop(1, '#f4efd9'); x.fillStyle = g; x.fill(); } else { x.fillStyle = '#23407e'; x.fillRect(X + 8, Y + 9, 240, 17); x.fillStyle = '#d9a63a'; x.fillRect(X + 8, Y + 104, 240, 3); } x.fillStyle = nj ? '#1a1a1a' : '#1b2f63'; x.font = '700 72px "Arial Narrow",Arial'; x.fillText(i % 4 === 1 ? `T${d()}${d()}${d()}${d()}${d()}${d()}C` : `${l()}${l()}${l()} ${d()}${d()}${d()}${d()}`, X + 128, Y + 68, 226); }
  for (let i = 0; i < 16; i++) { const X = (i % 8) * 256, Y = 256 + Math.floor(i / 8) * 128; x.fillStyle = '#050505'; x.font = '900 112px "Arial Narrow",Arial'; x.fillText(`${1 + Math.floor(R() * 9)}${l()}${d()}${d()}`, X + 128, Y + 68, 236); }
  // cab door mark
  x.fillStyle = '#060606'; x.beginPath(); x.arc(70, 576, 52, 0, 7); x.fill(); x.fillStyle = '#f5b51f'; x.font = '900 84px Arial'; x.fillText('T', 70, 582); x.fillStyle = '#060606'; x.font = '900 96px Arial'; x.fillText('TAXI', 256, 582, 236);
  x.font = '700 40px Arial'; x.fillText('RATE OF FARE', 640, 536); x.font = '500 26px Arial'; x.fillText('$3.00 INITIAL FARE', 640, 572); x.fillText('METERED TO THE FIFTH MILE', 640, 602);
  // bus line displays
  ['M42 CROSSTOWN  EAST SIDE', 'M7 HARLEM  147 ST', 'M50 WEST SIDE  PIERS', 'M104 BROADWAY  W 129'].forEach((s, i) => { const X = (i % 2) * 1024, Y = 640 + Math.floor(i / 2) * 128; x.fillStyle = '#070605'; x.fillRect(X, Y, 1024, 128); x.fillStyle = '#ffa52a'; x.font = '700 92px "Arial Narrow",Arial'; x.fillText(s, X + 512, Y + 68, 990); x.fillStyle = '#070605'; for (let k = 0; k < 128; k += 8) x.fillRect(X, Y + k, 1024, 2.4); for (let k = 0; k < 1024; k += 8) x.fillRect(X + k, Y, 2.4, 128); });
  // truck sides
  const T = [['HUDSON VALLEY', 'PRODUCE CO.', '#1d5a2a', '#c43d22', '718 555 0142'], ['CROSSTOWN', 'LINEN SERVICE', '#16336e', '#16336e', '212 555 0177'], ['FIVE BORO', 'PLUMBING & HEATING', '#b3201a', '#222', 'LIC 0555  24 HOURS'], ['GOTHAM', 'MOVING & STORAGE', '#d2551a', '#1b1b1b', '917 555 0118'], ['KNICKERBOCKER', 'BREAD', '#6b3a17', '#6b3a17', 'BAKED DAILY SINCE 1931'], ['EAST RIVER', 'SEAFOOD', '#0d5470', '#0d5470', 'FULTON MARKET  212 555 0163']];
  T.forEach(([a, b, k, k2, t], i) => { const X = (i % 3) * 682, Y = 896 + Math.floor(i / 3) * 340; x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, 680, 338); x.clip(); x.fillStyle = k; if (i === 0) { x.beginPath(); x.ellipse(340, 380, 420, 130, 0, 0, 7); x.fill(); x.fillStyle = '#e2a02c'; x.beginPath(); x.arc(560, 120, 54, 0, 7); x.fill(); } if (i === 3) { x.fillRect(0, 236, 680, 24); x.fillRect(0, 272, 680, 8); } if (i === 5) { x.lineWidth = 14; x.strokeStyle = k; x.beginPath(); for (let u = 0; u <= 680; u += 8) x.lineTo(u, 270 + Math.sin(u * .035) * 16); x.stroke(); } x.fillStyle = k; x.font = `${i % 2 ? 900 : 700} ${i === 4 ? 84 : 92}px ${i % 2 ? '"Arial Black",Arial' : 'Georgia'}`; x.fillText(a, 340, 80, 640); x.fillStyle = k2; x.font = '700 62px Arial'; x.fillText(b, 340, 160, 620); x.fillStyle = i === 0 ? '#fff' : k2; x.font = '600 38px Arial'; x.fillText(t, 340, i === 0 ? 300 : 216, 600); x.restore(); });
  // cab-top ad screens and bus side ads
  const ads = [['#0a2f6b', '#19b5d8', '#fff', 'SKYLINE FM', '101.5'], ['#d31f2a', '#ff8a2a', '#fff', 'HOT PASTRAMI', 'DELANCEY ST'], ['#f4f1e6', '#f4f1e6', '#161616', 'MIDSUMMER', 'at the Delacourt'], ['#15131f', '#5d2a86', '#ffd86b', 'NOCTURNE', 'STREAMING NOW'], ['#0c6b4f', '#2fbd84', '#fff', 'GO ELECTRIC', 'rides from $4'], ['#fbd32a', '#fbd32a', '#101010', 'BIG FALL SALE', 'MADISON & 34TH'], ['#e8e4f2', '#b7a5e6', '#2b1a5a', 'LUMEN PHONE', 'see in the dark'], ['#111', '#3a0d0d', '#ff4030', 'THE LONG FALL', 'NOW ON STAGE']];
  ads.forEach(([a, b, k, s, t], i) => { const X = (i % 4) * 512, Y = 1584 + Math.floor(i / 4) * 200; const g = x.createLinearGradient(X, Y, X + 512, Y + 190); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(X, Y, 510, 198); x.fillStyle = k; x.font = `900 78px ${i % 3 === 2 ? 'Georgia' : '"Arial Narrow",Arial'}`; x.fillText(s, X + 255, Y + 82, 470); x.font = '600 40px Arial'; x.fillText(t, X + 255, Y + 152, 440); });
  return canvasTex(c, { anisotropy: 8 });
}

const CAR_VS = /* glsl */`
in vec4 aK; in vec4 aI,aT;
out vec3 vP,vLN,vL; out vec3 vG; flat out float vk; flat out vec4 vI,vT; flat out vec3 vCL,vFw;
void main(){ mat4 M=instanceMatrix; vec4 w=M*vec4(position,1.); vec4 q=w; q.xz-=aT.xy*(uTime-uPrevTime); vP=w.xyz; vL=position; vLN=normal; vk=aK.x; vG=aK.yzw; vI=aI; vT=aT; vFw=M[2].xyz; vCL=transpose(mat3(M))*(uCam-M[3].xyz); vCur=uVP*w; vPrv=uPrevVP*q; gl_Position=uPV*w; }`;

// one box trace and an averaged facade: for far cars, and for the daylight seen through a cabin
const REFL_LITE = /* glsl */`
vec3 reflLite(vec3 p,vec3 n,vec3 rd,float lod){
  float t=1e5; int id=traceBoxes(p+n*.05,rd,t); float tg=rd.y<-1e-4?-p.y/rd.y:1e6; bool hit=id>=0&&t<tg; float te=min(t,tg); if(!hit&&te>=1e5)return sky(rd,lod);
  vec3 hp=p+rd*te,hn=hit?boxNormal(hp,id):vec3(0,1,0); bool gls=hit&&BOXA(max(id,0)).w<.5; vec3 irr=ambient(hp,hn),sunE=uSunCol*max(dot(hn,uSunDir),0.)*sunVis1(hp+hn*.6),rr=reflect(rd,hn); vec3 c;
  if(!hit)c=vec3(.05)*(irr+sunE)/PI*1.6+vec3(.05,.022,.008)*step(abs(hp.x),14.);
  else { float f=.06+.94*pow(1.-abs(dot(hn,rd)),5.); if(gls)f=max(f,.22); vec3 sk=sky(normalize(gls?vec3(-rr.x*.3,abs(rr.y)*.35+.05,abs(rr.z)):vec3(rr.x,abs(rr.y)+.02,rr.z)),4.);
    vec3 sec=gls?vec3(.12,.12,.12)*irr/PI+vec3(1.,.62,.32)*.035+.45*sk*smoothstep(-10.,190.,hp.y):sk*mix(.3,1.,smoothstep(20.,260.,hp.y+rr.y*120.));
    c=mix((gls?vec3(.05,.06,.065):vec3(.38,.29,.23))*(irr+sunE)/PI,vec3(.67,.46,.27)*(gls?.156:.23)*(1.-f)+sec*f,gls?.67:.33); c=mix(c,sky(normalize(vec3(rd.x,.04,rd.z)),5.),1.-exp(-te*.00045)); }
  float L=min(te,420.); return c+uSunCol*vec3(1.,.80,.58)*hgS(dot(rd,uSunDir))*(1.-exp(-L*.0011))*sunVis1(p+rd*L*.5); }
`;

const CAR_FS = 'float sv0;' + low(SHADE).replace('sunVis(p,ng,rnd)', 'sv0') + SUNSOFT + /* glsl */`
in vec3 vP,vLN,vL; in vec3 vG; flat in float vk; flat in vec4 vI,vT; flat in vec3 vCL,vFw;
uniform vec4 uP[17]; uniform vec4 uSd[20],uTp[10],uRe[8]; uniform vec3 uNs; uniform sampler2D uDec;
float seg(vec2 p,vec4 s){vec2 q=p-s.xy,e=s.zw-s.xy;return length(q-e*sat(dot(q,e)/max(dot(e,e),1e-6)));}
float bx(vec2 p,vec2 h){vec2 q=abs(p)-h;return length(max(q,0.))+min(max(q.x,q.y),0.);}
float aa(float d,float px){return sat(.5-d/px);}
vec3 toW(vec3 l){return normalize(l.x*vec3(vFw.z,0.,-vFw.x)+vec3(0.,l.y,0.)+l.z*vFw);}
vec4 dec(vec4 r,vec2 uv,float lod){uv=clamp(uv,.004,.996); vec2 q=(r.xy+vec2(uv.x,1.-uv.y)*r.zw)/2048.; return textureLod(uDec,vec2(q.x,1.-q.y),lod);}
vec3 drops(vec2 p){vec2 g=p/.019,id=floor(g);vec3 k=h32(id);vec2 q=fract(g)-.5-(k.xy-.5)*.45;float R=mix(.10,.36,k.z*k.z);float r=length(q)/R;float m=smoothstep(1.,.75,r)*step(.30,fract(k.z*7.3));return vec3(q/R*m,m);}
// lamp cluster space: s runs along the body from the centre line around the corner, v bottom to top
float lamp(vec4 a,vec4 b,float s,float y,out vec2 uv){float t=(s-a.x)/max(a.y-a.x,.01);float tt=sat(t);float lo=mix(a.z,a.w,tt),up=mix(b.x,b.y,tt*tt*.4+tt*.6);uv=vec2(t,(y-lo)/max(up-lo,.01));return max(max(lo-y,y-up),max(a.x+(b.z>0.?(up-y):(y-lo))*abs(b.z)-s,s-a.y));}
// what the camera sees through the glass: dash, wheel, seats, people, and daylight through the far windows
vec3 gO,gT; /* daylight seen through the car: where that ray starts and how much of it arrives */
vec3 cabin(vec3 o,vec3 d,vec3 wd,float seed,float tint,vec3 irr){
  vec4 R=uP[10],D=uP[11],X=uP[12]; vec3 inv=1./(d+vec3(equal(d,vec3(0)))*1e-5); float zF=D.x+.62,zB=uP[7].w+X.w*.6+.1; float tx=((d.x>0.?X.x:-X.x)-o.x)*inv.x,ty=((d.y>0.?D.w:D.z)-o.y)*inv.y,tz=((d.z>0.?zF:zB)-o.z)*inv.z; tx=max(tx,.02);ty=max(ty,.02);tz=max(tz,.02); float te=min(tx,min(ty,tz)); vec3 q=o+d*te;
  float lit=1.; vec3 c=vec3(.03)*(ty<=te?(d.y>0.?1.4:.35):.8); bool open=ty>te&&q.y>X.y+.05&&q.y<X.z-.02;
  if(open&&tx<=te){ float zz=q.z; for(int i=0;i<3;i++){float b=i==0?R.x-.22:i==1?R.y-.22:R.z-.3; if(abs(zz-b)<.05)open=false;} }
  if(open)c=vec3(-1.); float tb=te;
  if(d.y<0.){ float t=(D.y-.02-o.y)*inv.y; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z>D.x){tb=t; c=vec3(.022)*(1.+.6*vn2(p.xz*vec2(7.,14.))); c+=vec3(.05)*aa(bx(p.xz-vec2(-.05,D.x+.30),vec2(.13,.09)),.02)*step(.45,fract(seed*17.));} }
  for(int i=0;i<3;i++){ float z=i==0?R.x-.16:i==1?R.y-.16:R.z-.16; if(z<-50.||z>50.)continue; float t=(z-o.z)*inv.z; if(t<.0||t>tb)continue; vec3 p=o+d*t; float sx=p.x>0.?1.:-1.; float cx=abs(p.x)-.37; float top=R.w-.02*float(i); vec2 sq=vec2(cx,p.y-(top-.30)); float s=bx(sq,vec2(.17,.23))-.06; if(i>0&&p.y<top-.12)s=min(s,abs(p.x)-.66); s=min(s,bx(vec2(cx,p.y-top-.10),vec2(.085,.055))-.03);
    float occ=1e3; bool drv=i==0&&sx>0.; float who=h11(seed*91.7+float(i)*3.1+sx*1.7); if(drv||who>(i==0?.62:.70)){ vec2 h=vec2(cx+.03*(who-.5),p.y-(top+.075+.05*who)); occ=min(length(h*vec2(1.12,.92))-.098,bx(h+vec2(0.,.33),vec2(.13,.13))-.09); }
    if(min(s,occ)<0.){ tb=t; vec3 cloth=h31(who*77.+float(i))*vec3(.10,.09,.10)+.012; c=occ<s?(p.y>top-.02?mix(vec3(.17,.09,.06),vec3(.04,.025,.02),step(.5,fract(who*7.))):cloth):mix(vec3(.022),vec3(.10,.075,.05),step(.86,fract(seed*5.3))); c*=.55+.45*sat((p.y-.4)*1.2); } }
  { float zz=D.x-.10,t=(zz-o.z)*inv.z; if(t>0.&&t<tb){ vec3 p=o+d*t; float r=length(p.xy-vec2(.37,D.y-.035)); if(abs(r-.175)<.014||(r<.165&&abs(p.y-D.y+.045)<.022)){tb=t;c=vec3(.014);} } }
  if(c.x<0.){ gO=vP+wd*(te+.3); gT=vec3(tint*.62); return vec3(0); }
  return c*irr*tint*.75; }
void main(){
  vec3 ln=normalize(vLN),n=ln,rd=normalize(vP-uCam),lv=normalize(vCL-vL); vec3 dx=dFdx(vL),dy=dFdy(vL); float d=distance(vP,uCam),px=max(.0012,.62*max(length(dx),length(dy))); float ty=uP[0].w,bc=floor(vT.z*.5+.01),brake=vT.z-2.*bc,seed=vT.w,ax=abs(vL.x); float zf=uP[7].z,zr=uP[7].w; vec3 em=vec3(0); float cosF=dot(lv,vec3(0,0,1.)); float blink=(bc<.5?step(.90,fract(seed*7.77)):step(1.5,bc))*step(.5,fract(uTime*1.45+seed*3.)); float bside=bc>3.5?sign(vL.x):bc>.5?(bc>2.5?-1.:1.):fract(seed*3.31)>.5?1.:-1.; /* bc 0: by chance, 1 none, 2 left, 3 right, 4 both */
  vec3 alb=vI.rgb; float rough=.46,metal=0.,coat=1.,ao=1.; float cab=step(.5,vI.a)*step(vI.a,1.5); float kind=vk; bool glass=false; float tint=.75; float texl=log2(max(1.,px*900.));
  if(kind<.5){
    vec2 wz=uP[14].yz; float wr=uP[14].w; float arch=9.; for(int i=0;i<2;i++){float z=i==0?wz.x:wz.y; float dz=abs(vL.z-z),R=wr+(ty>4.5?.09:.062); float q=vL.y>wr?length(vec2(dz,vL.y-wr)):dz; q-=R; if(ax>uP[0].y*.5-.40){ if(q<0.)discard; arch=min(arch,q);} }
    glass=vG.x<0.;
    float side=step(.5,abs(ln.x)),top=step(.62,ln.y),front=step(zf-1.05,vL.z)*step(-.35,ln.z),back=step(vL.z,zr+.75)*step(ln.z,.35); vec2 sp2=vec2(vL.z,vL.y);
    if(!glass){
      // pressed creases and shut lines
      float g=9.;
      if(side>.5)for(int i=0;i<20;i++){if(float(i)>=uNs.x)break; g=min(g,seg(sp2,uSd[i]));} if(top>.5&&ln.y>.6)for(int i=0;i<10;i++){if(float(i)>=uNs.y)break; g=min(g,seg(vec2(ax,vL.z),uTp[i]));} if(ln.z<-.55)for(int i=0;i<8;i++){if(float(i)>=uNs.z)break; g=min(g,seg(vec2(ax,vL.y),uRe[i]));}
      if(ty<4.5){ float yc=uP[15].x+.012+.012*vL.z; float cr=vL.y-yc; n.y+=side*(.26*exp(-pow((cr-.022)/.024,2.))-.20*exp(-pow((cr+.028)/.034,2.)))*smoothstep(zf-.35,zf-.9,vL.z); float hc=ax-(.44+.10*(zf-vL.z)); n.x+=top*sign(vL.x)*.10*exp(-pow(hc/.05,2.))*smoothstep(uP[8].x+.02,uP[8].x+.2,vL.z); }
      float gm=sat((.0050-g)/px+.5)*min(1.,.010/px); alb=mix(alb,vec3(.004),gm*.96); rough=mix(rough,.8,gm); coat*=1.-gm;
      // black plastics: sills, arches, lower bumpers, cowl, roof ditch, glass surround
      float dark=aa(vL.y-uP[14].x-.02*step(1.5,ty),px); if(uP[16].x>.5)dark=max(dark,aa(arch-.055,px)); dark=max(dark,aa(vG.x-.014,px)*step(ty,4.5)); { float zb=uP[8].x-uP[8].y*ax*ax*1.56; dark=max(dark,top*aa(abs(vL.z-zb-.045)-.065,px)*step(ax,.72)*step(uP[8].w-.08,vL.y)); } dark=max(dark,top*aa(abs(ax-uP[9].x)-uP[9].w,px)*step(vL.z,uP[9].y)*step(uP[9].z,vL.z));
      if(ty<4.5)dark=max(dark,max(front*aa(bx(vec2(ax,vL.y-(uP[6].y+uP[6].z)*.5),vec2(uP[6].x-.12*(vL.y-uP[6].y)/.1,(uP[6].z-uP[6].y)*.5))-.01,px),ln.z<-.3?aa(vL.y-uP[14].x-.11,px)*back:0.));
      if(ty<.5||(ty>1.5&&ty<2.5)){ float sl=front*step(.3,ln.z)*aa(bx(vec2(ax,vL.y-uP[1].z-.028-.02*step(1.5,ty)),vec2(uP[1].x-.01,.010))-.004,px); dark=max(dark,sl); }
      // grille
      { float u=sat((vL.y-uP[5].z)/max(uP[5].w-uP[5].z,.01)); float gw=mix(uP[5].x,uP[5].y,ty<.5||(ty>1.5&&ty<2.5)?1.-u:u); float gd=bx(vec2(ax,vL.y-(uP[5].z+uP[5].w)*.5),vec2(gw,(uP[5].w-uP[5].z)*.5)-.02)-.02; if(front>.5&&ln.z>.4&&gd<.014){ float in_=aa(gd,px); vec2 q=vec2(vL.x,vL.y); float bar=ty>2.5&&ty<3.5?smoothstep(.35,.5,abs(fract(q.y/.075)-.5)):ty>.5&&ty<1.5?1.-smoothstep(.10,.17,min(abs(fract(q.y/.032+floor(q.x/.05)*.5)-.5),abs(fract(q.x/.05)-.5))):smoothstep(.22,.36,abs(fract(q.y/.034)-.5)); float fade=smoothstep(.02,.006,px); alb=mix(mix(vec3(.35),vI.rgb*.2+.1,.3),mix(vec3(.006),ty>2.5?vec3(.45):vec3(.045),bar*fade+.18*(1.-fade)),in_); metal=mix(.9,.5*bar,in_); rough=mix(.12,.38,in_); coat*=1.-in_*.7; float lg=length((q-vec2(0.,(uP[5].z+uP[5].w)*.5+.03))*vec2(1.,1.5)); float lm=aa(abs(lg-.052)-.010,px); alb=mix(alb,vec3(.7),lm); metal=mix(metal,1.,lm); dark*=1.-in_; } }
      alb=mix(alb,vec3(.016),dark); rough=mix(rough,.52,dark); coat*=1.-.75*dark; metal*=1.-dark;
      // handles
      if(ty<4.5&&side>.5){ for(int i=0;i<2;i++){float hz=i==0?uP[15].y:uP[15].z; vec2 q=vec2(vL.z-hz-.10,vL.y-uP[15].x-uP[15].w-.012*vL.z); float cup=aa(length(q*vec2(1.,1.9))-.055,px); alb*=1.-.45*cup; float h=bx(q,vec2(.095,.010))-.007; float hm=aa(h,px); n.y+=hm*(q.y/.017)*.8; if(ty>2.5&&ty<3.5)alb=mix(alb,vec3(.55),hm); alb=mix(alb,alb*.3,aa(abs(h-.006)-.004,px)); } }
      // plates
      { float yp=front>.5?uP[7].x:uP[7].y; vec2 q=vec2(vL.x,vL.y-yp); if((front>.5&&ln.z>.6&&vL.z>zf-.25)||(back>.5&&ln.z<-.6)){ float bz=bx(q,vec2(.19,.105))-.012; if(back>.5)alb=mix(alb,alb*.45,aa(bz,px*2.)*.6); if(bx(q,vec2(.1524,.0762))<px){ float id=floor(fract(seed*41.7)*16.); vec4 t=dec(vec4(mod(id,8.)*256.,floor(id/8.)*128.,256.,128.),vec2((front>.5?q.x:-q.x)/.3048+.5,q.y/.1524+.5),texl); alb=mix(alb,t.rgb*t.rgb*.75,t.a); rough=.4;metal=0.;coat=.5; if(back>.5)em+=vec3(1.,.93,.8)*t.rgb*t.rgb*t.a*.22*smoothstep(-.09,.09,q.y); } } }
      // front lamps
      if(front>.5&&uP[1].x<5.){ float s=ax+max(0.,zf-.03-vL.z)*.85; vec2 uv; float l=lamp(uP[1],uP[2],s,vL.y,uv); if(l<.02){ float in_=aa(l,px); float st=uP[2].w; float hh=mix(uP[2].x-uP[1].z,uP[2].y-uP[1].w,sat(uv.x)); float w=uP[1].y-uP[1].x; bool led=fract(seed*13.3)>.38; vec3 lc=led?vec3(1.,.93,.84):vec3(1.,.77,.50); float wide=.22+.78*pow(sat(cosF),5.); vec3 c=mix(vec3(.030),vec3(.10,.10,.105),smoothstep(.0,.9,uv.y)*.5); float gl=0.,bowl=0.;
          for(int k=0;k<2;k++){ vec2 q=vec2((uv.x-(k==0?.30:.60))*w,(uv.y-.54)*hh); float R=min(hh*.40,.075),r2=dot(q,q),sg=R*(k==0?.46:.34),s2=sg*sg+px*px*.5; gl+=(k==0?1.:.55)*exp(-r2/(2.*s2))*sg*sg/s2; float rr=sqrt(r2)/R; bowl=max(bowl,smoothstep(1.05,.9,rr)*(.35+.65*rr)); } c=mix(c,vec3(.30,.30,.31),bowl*.7); em+=in_*lc*(.07+.13*bowl+(led?78.:56.)*gl*(.30+.70*wide));
          if(led){ float e=st<.5?abs(uv.y-.12)*hh:st<1.5?min(abs(uv.y-.90)*hh,abs(uv.x-.05)*w):abs(uv.x-.93)*w; float sg=.0055+px*.6; em+=in_*vec3(1.,.95,.88)*exp(-e*e/(2.*sg*sg))*.0055/sg*smoothstep(1.02,.7,uv.x+(st>1.5?-.3:0.))*(2.+4.5*wide); } if(sign(vL.x)==bside)em+=in_*vec3(1.,.34,.02)*blink*exp(-pow((uv.x-.86)/.10,2.))*9.; alb=mix(alb,c,in_); alb*=1.-.7*aa(abs(l)-.0035,px); metal*=1.-in_; rough=mix(rough,.3,in_); coat=mix(coat,1.,in_); }
        if(ty<4.5&&ty!=3.){ vec2 q=vec2(ax-uP[6].x+.10,vL.y-(uP[6].y+uP[6].z)*.5); float f=length(q)/.034; if(f<1.4){em+=vec3(1.,.86,.62)*exp(-f*f*3.)*(.4+7.*pow(sat(cosF),8.))*step(.62,fract(seed*19.)); alb=mix(alb,vec3(.4),smoothstep(.2,.0,abs(f-1.1)));} } }
      // rear lamps
      if(back>.5&&uP[3].x<5.){ float s=ax+max(0.,vL.z-zr-.05)*.85; vec2 uv; float l=lamp(uP[3],uP[4],s,vL.y,uv); float bk=pow(sat(-lv.z),.6);
        if(l<.02){ float in_=aa(l,px); float st=uP[4].w; bool tall=st>1.5; float hh=mix(uP[4].x-uP[3].z,uP[4].y-uP[3].w,sat(uv.x)),w=uP[3].y-uP[3].x; float rev=tall?smoothstep(.26,.22,uv.y):smoothstep(.26,.22,uv.x)*smoothstep(.52,.46,uv.y); vec2 q=tall?vec2((uv.x-.5)*w,(uv.y-.62)*hh):vec2((uv.x-.55)*w,(uv.y-.52)*hh),h=tall?vec2(w*.22,hh*.30):vec2(w*.32,hh*.20); vec2 qe=max(abs(q)-h*.55,0.)/(h*.45+.012+px); float core=exp(-dot(qe,qe)*1.6)*(1.-rev); float guide=exp(-pow((l+.016)/(.0065+px*.5),2.))*.0065/(.0065+px*.5); vec3 c=mix(vec3(.11,.004,.004),vec3(.30,.29,.28),rev); em+=in_*vec3(1.,.016,.007)*((.34+.30*uv.y)*(1.-rev)+guide*1.7+core*(.9+11.*brake)*(.40+.60*bk)); if(sign(vL.x)==bside)em+=in_*vec3(1.,.11,.01)*blink*core*step(.55,uv.x)*8.; alb=mix(alb,c,in_); alb*=1.-.7*aa(abs(l)-.0035,px); rough=mix(rough,.25,in_); metal*=1.-in_; coat=mix(coat,1.,in_); }
        // trim bar between the lamps, bumper reflectors
        if(ty<.5||(ty>1.5&&ty<2.5)){ float b=aa(bx(vec2(ax,vL.y-uP[3].z-.095),vec2(uP[3].x+.02,.010)),px)*step(ln.z,-.4); alb=mix(alb,vec3(.6),b); metal=mix(metal,1.,b); rough=mix(rough,.15,b);} float rf=aa(bx(vec2(ax-uP[0].y*.5+.24,vL.y-uP[14].x-.14),vec2(.07,.012)),px)*step(ln.z,-.3)*step(ty,3.5); alb=mix(alb,vec3(.35,.01,.01),rf); em+=vec3(1.,.02,.01)*rf*.25; }
      // yellow cab marks: door panel, medallion on roof
      if(cab>.5&&ty<3.5){ float sg=sign(vL.x); vec2 q=vec2(-(vL.z-.40)*sg,vL.y-uP[15].x+.20); vec2 h=vec2(.34,.088); if(side>.5&&bx(q,h)<0.){ vec4 t=dec(vec4(10.,516.,372.,120.),q/h*.5+.5,texl); alb=mix(alb,t.rgb*t.rgb,t.a*.96);} q=vec2(-(vL.z+.62)*sg,vL.y-uP[15].x+.17); h=vec2(.17,.085); float id=floor(fract(seed*29.3)*16.); vec4 mr=vec4(mod(id,8.)*256.,256.+floor(id/8.)*128.,256.,128.); if(side>.5&&bx(q,h)<0.){ vec4 t=dec(mr,q/h*.5+.5,texl); alb=mix(alb,vec3(.006),t.a*.95);} q=vec2(-vL.x,vL.z+(ty>.5?1.22:.66)); h=vec2(.26,.13); if(top>.5&&vL.y>uP[0].z-.2&&bx(q,h)<0.){ vec4 t=dec(mr,q/h*.5+.5,texl); alb=mix(alb,vec3(.006),t.a*.9);} }
      // cargo van / truck lettering
      if((ty>3.5&&ty<4.5)&&vI.a>1.5&&side>.5){ float sg=sign(vL.x); vec2 q=vec2(-(vL.z+1.55)*sg,vL.y-1.66),h=vec2(.98,.42); if(bx(q,h)<0.){ float id=floor(vI.a-1.99); vec4 t=dec(vec4(mod(id,3.)*682.,896.+floor(id/3.)*340.,680.,300.),q/h*.5+.5,texl-1.); alb=mix(alb,t.rgb*t.rgb*.8,t.a); } }
      if(ty>4.5&&ty<5.5){ // city bus livery and engine bay
        float wave=vL.y-1.02-.10*sin(vL.z*.42+.6)-.55*smoothstep(-2.,-6.,vL.z); vec3 blue=vec3(.012,.055,.22),gold=vec3(.62,.36,.03); if(side>.5||ln.z>.4){ alb=mix(blue,gold,aa(abs(wave-.03)-.035,px)); alb=mix(alb,vec3(.40,.41,.42),aa(wave-.065,px)*0.); alb=mix(alb,vec3(.015,.045,.17),step(2.36,vL.y)*.0);} if(ln.z<-.5)alb=blue; if(top>.5)alb=vec3(.52,.53,.53); alb=mix(alb,vec3(.004),gm*.9);
        if(ln.z<-.5){ vec2 q=vec2(ax,vL.y); float gr=aa(bx(q-vec2(0.,.92),vec2(.86,.30)),px); alb=mix(alb,vec3(.02)+.05*pulse(vL.y/.045,.0,.55,px/.045),gr); float ad=bx(q-vec2(0.,1.84),vec2(.80,.40)); if(ad<0.){ float id=floor(fract(seed*13.7)*8.); vec4 t=dec(vec4(mod(id,4.)*512.,1584.+floor(id/4.)*200.,510.,196.),vec2(-vL.x,vL.y-1.84)/vec2(.8,.4)*.5+.5,texl-1.); alb=t.rgb*t.rgb*.8; em+=alb*.5; } for(int i=0;i<4;i++){ float y=i==0?.62:i==1?.86:i==2?1.10:2.78; float r=length(q-vec2(1.10,y))/.075; float m=smoothstep(1.05,.92,r); bool amb=i==2,rev=i==0; float led=.45+.55*smoothstep(.5,.2,length(fract(q/.022)-.5)); vec3 lc=amb?vec3(1.,.35,.02):vec3(1.,.02,.01); alb=mix(alb,rev?vec3(.4):lc*.12,m); em+=m*(rev?vec3(0.):amb?lc*blink*9.:lc*led*(.9+5.5*brake)); alb=mix(alb,vec3(.01),smoothstep(.15,.05,abs(r-1.1))); } em+=vec3(1.,.014,.006)*aa(bx(q-vec2(0.,2.92),vec2(.20,.012)),px)*brake*3.2*(.15+.85*pow(sat(-lv.z),2.)); }
        if(top>.5){ vec2 q=vec2(-vL.x,vL.z-2.9)/vec2(.62,.31)*.5; float id=floor(fract(seed*23.)*16.); if(max(abs(q.x),abs(q.y))<.5){ vec4 t=dec(vec4(mod(id,8.)*256.,256.+floor(id/8.)*128.,256.,128.),q+.5,texl); alb=mix(alb,vec3(.01),t.a);} } }
      // centre high brake light
      { float c=aa(bx(vec2(ax,vL.y-uP[13].x),vec2(uP[13].y*.7,.007)),px)*step(ln.z,-.15)*back; em+=vec3(1.,.016,.007)*c*brake*3.2*(.15+.85*pow(sat(-lv.z),2.)); }
      // road film, water streaks
      float gx=vn2(vL.zy*vec2(3.,7.)+seed*31.),lowd=smoothstep(uP[14].x+.42,uP[14].x,vL.y); float grime=(1.-top)*(lowd*(.30+.55*gx)+(ty>3.5?.22:.06)*smoothstep(.45,.8,vn2(vec2((side>.5?vL.z:vL.x)*9.,vL.y*.8+seed*9.)))); grime=max(grime,(1.-top)*.55*smoothstep(.16,.0,arch)*gx); grime=max(grime,top*.10*vn2(vL.xz*2.3+seed*7.)); alb=mix(alb,vec3(.075,.067,.058),grime*.8); rough=mix(rough,.8,grime); coat*=1.-.8*grime; ao=mix(1.,smoothstep(.0,.62,vL.y),.8*(1.-top)); ao*=mix(.55,1.,smoothstep(-.02,.09,arch)); ao*=mix(1.,.72,exp(-abs(vG.x)/.02)*step(0.,vG.x)*(1.-top)); }
  }
  else if(kind<1.5){alb=vec3(.014);rough=.55;coat=.15;}
  else if(kind<2.5){alb=vec3(.017,.017,.018)*(.8+.5*vn2(vL.zy*31.));rough=.78;coat=0.;ao=.35+.65*smoothstep(.0,.5,vL.y); alb=mix(alb,vec3(.05,.045,.04),.35*vn2(vL.zy*7.+seed*9.));}
  else if(kind<3.5){ vec2 q=vG.yz; float r=length(q),a=atan(q.y,q.x)+seed*6.; float ns=ty<.5?10.:ty<1.5?5.:6.; float sp_=abs(fract(a/6.2832*ns)-.5)*2.; float w=mix(.32,.52,r); float spoke=smoothstep(w+.12,w-.02,1.-sp_)+smoothstep(.17,.13,r)+smoothstep(.60,.635,r); spoke=sat(spoke); if(ty>4.5)spoke=max(smoothstep(.0,.1,.62-r)*.9,0.); alb=mix(vec3(.010),mix(vec3(.42,.43,.44),vec3(.03),step(.74,fract(seed*11.))),spoke); metal=.85*spoke;rough=.32;coat=0.; ao=mix(.4,1.,spoke); n=normalize(n+vec3(0.,cos(a*ns),sin(a*ns))*.10*spoke); if(ty>4.5&&ty<6.5){float b=smoothstep(.05,.03,length(vec2(r-.36,(fract(a/6.2832*10.)-.5)*r*.62)));alb=mix(alb,vec3(.25),b);} }
  else if(kind<4.5){alb=vec3(.62);metal=1.;rough=.16;coat=0.;}
  else if(kind<5.5){ if(vL.y<uP[0].z*.75&&cab<.5&&fract(seed*8.1)>.7)alb=vec3(.015); rough=.42; }
  else if(kind<6.5){ float on=step(.30,fract(seed*5.7)); vec2 uv=vG.yz; float id=floor(fract(seed*29.3)*16.); vec4 t=dec(vec4(mod(id,8.)*256.+18.,256.+floor(id/8.)*128.+8.,220.,112.),(uv-.5)*vec2(1.65,1.25)+.5,texl+.4); float face=step(.5,abs(ln.z))*step(abs(uv.x-.5),.30)*step(.12,uv.y)*step(uv.y,.92); alb=mix(vec3(.72,.70,.64),vec3(.02),t.a*face); em=vec3(1.,.83,.55)*(1.-t.a*face)*on*(1.05+.75*exp(-pow((uv.x-.5)*2.6,2.)))*(.8+.3*uv.y); rough=.35;coat=.7; }
  else if(kind<7.5){ float id=floor(mod(fract(seed*77.1)*8.+step(0.,vL.x)*3.,8.)); vec4 t=dec(vec4(mod(id,4.)*512.,1584.+floor(id/4.)*200.,510.,196.),vG.yz,texl-1.); float led=mix(.75+.5*smoothstep(.45,.2,length(fract(vG.yz*vec2(160.,60.))-.5)),1.,smoothstep(.002,.006,px)); em=pow(t.rgb,vec3(2.2))*2.2*led; alb=vec3(.02);rough=.25; }
  else if(kind<8.5){ bool tp=ln.y>.5; alb=tp?vec3(.50,.49,.46):vI.rgb; float rib=abs(fract((tp?vL.z:vL.z)/.61)-.5); if(tp){float w=smoothstep(.45,.75,fbm2(vL.xz*1.7+seed*20.)); alb*=mix(1.,.45,w); alb=mix(alb,vec3(.10,.09,.075),smoothstep(.45,.9,vn2(vL.xz*vec2(5.,1.1)+seed))*.5); n.z+=.12*smoothstep(.10,.0,abs(rib-.42))*sign(fract(vL.z/.61)-.5); rough=.55;coat=.35*w; } else { rough=.42;coat=.5; { vec2 q=vec2(vL.z,vL.y)*vec2(1.64,.9)+seed*17.; float a0=vn2(q); n.y+=(a0-vn2(q+vec2(0.,.3)))*.22; n.z+=(a0-vn2(q+vec2(.3,0.)))*.16; } if(abs(ln.x)>.5){ vec2 r=vec2(fract(vL.y/.09)-.5,fract(vL.z/.61)-.5)*vec2(.09,.61); float rv=smoothstep(.007+px,.004,length(vec2(r.x,abs(r.y)-.29))); alb*=1.-.35*rv; float se=aa(abs(abs(r.y)-.302)-.002,px); alb*=1.-.45*se; vec2 q=vec2(-(vL.z+1.0)*sign(vL.x),vL.y-2.12),h=vec2(1.75,.875); if(vI.a>1.5&&bx(q,h)<0.){ float id=floor(vI.a-1.99); vec4 t=dec(vec4(mod(id,3.)*682.,896.+floor(id/3.)*340.,680.,338.),q/h*.5+.5,texl-1.6); alb=mix(alb,t.rgb*t.rgb*.85,t.a*.94);} } float st=smoothstep(.48,.85,vn2(vec2((abs(ln.x)>.5?vL.z:vL.x)*6.,vL.y*.5+seed*40.))); alb=mix(alb,alb*vec3(.42,.38,.33),st*.6*smoothstep(.8,3.2,vL.y)); alb=mix(alb,vec3(.09,.08,.07),smoothstep(1.7,.9,vL.y)*(.25+.5*vn2(vL.zy*vec2(3.,6.)+seed*9.))); } }
  else if(kind<9.5){alb=vec3(.52,.53,.54);metal=.85;rough=.36;coat=0.;}
  else if(kind<10.5){alb=vec3(.3,.1,.01);em=vec3(1.,.36,.03)*3.;}
  else if(kind<11.5){ vec2 c=fract(vec2(vL.x,vL.y)/.028)-.5; float led=.5+.5*smoothstep(.45,.2,length(c)); alb=vec3(.12,.004,.004);em=vec3(1.,.014,.006)*(1.0+(vL.y<1.2?4.8*brake:.9))*led;}
  else if(kind<12.5){ float id=floor(fract(seed*3.3)*4.); vec4 t=dec(vec4(mod(id,2.)*1024.,640.+floor(id/2.)*128.,1024.,128.),vG.yz,texl-.6); em=pow(t.rgb,vec3(2.2))*5.; alb=vec3(.01);rough=.2; }
  else if(kind<13.5){alb=vG.x>.5?vec3(.62,.20,.03):vec3(.50,.51,.52);metal=vG.x>.5?0.:.8;rough=.45;coat=0.;}
  else if(kind<14.5){alb=vec3(.006);rough=.9;coat=0.;ao=.25;}
  else if(kind<15.5){ vec2 q=vec2(-vL.x,vL.y); bool roll=fract(seed*5.13)<.55; vec3 base=mix(vI.rgb,vec3(.50,.49,.46),roll?.6:.15)*(.86+.2*vn2(q*1.3+seed*9.)); alb=base; rough=.50;coat=.35; vec2 dn=vec2(vn2(q*2.3+seed*31.)-vn2(q*2.3+seed*31.+vec2(.25,0.)),vn2(q*2.3+seed*31.)-vn2(q*2.3+seed*31.+vec2(0.,.25)))*.16; vec3 iron=vec3(.17,.17,.175); float ir=0.,gap=0.;
    if(roll){ float sl=fract((q.y-.95)/.235),e=min(sl,1.-sl)*.235; gap=smoothstep(.013+px,.004,e); dn.y+=.34*smoothstep(.045,.0,sl*.235)-.34*smoothstep(.045,.0,(1.-sl)*.235); alb*=.80+.30*smoothstep(.0,.9,sl); alb*=.90+.16*h11(floor((q.y-.95)/.235)+seed*7.); ir=max(aa(bx(q-vec2(0.,1.10),vec2(.13,.055)),px),aa(bx(q-vec2(0.,1.10),vec2(.30,.012)),px)); ir=max(ir,aa(bx(vec2(abs(q.x)-.62,q.y-1.02),vec2(.07,.018)),px)); float strap=aa(bx(q-vec2(.36,.98),vec2(.018,.12)),px); alb=mix(alb,vec3(.03),strap); gap=max(gap,smoothstep(.016+px,.006,abs(abs(q.x)-1.03))); }
    else { gap=smoothstep(.014+px,.005,abs(q.x)); for(int k=0;k<4;k++){ float y=1.18+float(k)*.60; float hs=aa(bx(vec2(abs(q.x)-.99,q.y-y),vec2(.13,.026)),px); ir=max(ir,hs); } for(int k=0;k<2;k++){ float X=k==0?.16:.60; float ax_=abs(q.x)-X; ir=max(ir,aa(abs(ax_)-.017,px)*step(.96,q.y)*step(q.y,3.24)); ir=max(ir,aa(bx(vec2(ax_-.10,q.y-(k==0?1.42:1.36)),vec2(.13,.020)),px)); for(int g=0;g<3;g++)ir=max(ir,aa(bx(vec2(ax_,q.y-(1.05+float(g)*1.06)),vec2(.045,.035)),px)); dn.x+=.5*sign(ax_)*smoothstep(.05,.017,abs(ax_))*step(.017,abs(ax_)); } }
    if(vI.a>1.5){ float id=floor(vI.a-1.99); vec2 h=roll?vec2(.80,.40):vec2(.74,.37),u=q-vec2(0.,roll?2.38:2.30); if(bx(u,h)<0.){ vec4 t=dec(vec4(mod(id,3.)*682.,896.+floor(id/3.)*340.,680.,338.),u/h*.5+.5,texl-.7); alb=mix(alb,t.rgb*t.rgb*.85,t.a*.92*(1.-gap)); } }
    { float id=floor(fract(seed*61.7)*16.); vec2 u=(q-vec2(.72,3.05))/vec2(.40,.20); if(max(abs(u.x),abs(u.y))<.5){ vec4 t=dec(vec4(mod(id,8.)*256.+18.,256.+floor(id/8.)*128.+8.,220.,112.),u+.5,texl); alb=mix(alb,vec3(.03),t.a*.85); } }
    alb=mix(alb,iron*(.7+.5*vn2(q*31.)),ir);metal=ir*.7;rough=mix(rough,.42,ir); alb*=1.-.88*gap; coat*=1.-gap; 
    // conspicuity tape, wash streaks from the top rail, spray thrown up by the wheels, hand-wiped patches round the latch
    float tape=aa(bx(q-vec2(0.,.985),vec2(1.10,.025)),px); alb=mix(alb,mix(vec3(.50,.016,.010),vec3(.62),step(.5,fract(q.x*3.3))),tape*(1.-ir)); float sk=smoothstep(.42,.88,vn2(vec2(q.x*7.,q.y*.55+seed*40.))*.65+vn2(vec2(q.x*19.,q.y*.8+seed*11.))*.35); alb*=1.-.46*sk*smoothstep(.95,2.6,q.y); float sp=smoothstep(2.75,.95,q.y+.5*vn2(q*vec2(3.,1.7)+seed*5.)); float wipe=smoothstep(.45,.15,length((q-vec2(.12,1.35))*vec2(1.,1.4)))*.6; alb=mix(alb,vec3(.085,.074,.060),sp*(.42+.42*vn2(q*vec2(9.,5.)+seed*3.))*(1.-wipe)); rough=mix(rough,.8,sp*.6); coat*=1.-.8*sp; n=normalize(n+vec3(-dn.x,dn.y,0.)); ao*=mix(1.,.6,smoothstep(3.16,3.26,q.y)); }
  else if(kind<16.5){alb=vec3(.8);metal=1.;rough=.05;coat=0.;}
  else {alb=vec3(.58,.58,.57);rough=.5;coat=.4; float dst=vn2(vL.xz*2.1+seed*9.)*.5+vn2(vL.xz*9.)*.3; alb*=1.-.55*dst*step(.3,ln.y); alb*=mix(.7,1.,smoothstep(3.0,3.2,vL.y)); }
  vec3 wn=toW(n),wg=toW(ln); float rnd=ign(gl_FragCoord.xy+5.588*uFrame);
  // the branches below only describe the mirror-like layer (tn, tr, tF); it is traced once at the end
  sv0=dot(wg,uSunDir)>-.35?sunSoft(vP+wg*.2):0.; gO=vP; gT=vec3(0);
  vec3 c,fb=vec3(0),tn=wn; float F=0.,tr=.05,tF=0.,tA=1.,gr_=rough; vec3 tM=vec3(1);
  if(glass){
    float nv0=0.; vec3 gd=vec3(0); float dv=smoothstep(17.,7.,d);
    { vec2 p=abs(ln.x)>.6?vL.zy:ln.y>.35?vL.xz:vL.xy; gd=drops(p+seed*7.); gd.xy*=dv; if(abs(ln.x)>.6)n+=vec3(0,gd.y,gd.x)*.55;else n+=vec3(gd.x,0.,gd.y)*.5; wn=toW(n);}
    float nv=max(dot(wn,-rd),0.); float Fr=.045+.955*pow(1.-nv,5.); tn=wn; tr=.03; vec3 irr=ambient(vP,vec3(0,1,0))/PI; bool side=abs(ln.x)>.5;
    float frit=1.-smoothstep(-.050,-.020,vG.x); frit=1.-frit; float dots=smoothstep(.030,.055,-vG.x); vec3 ins;
    if(ty>4.5&&ty<5.5){ // lit bus saloon
      vec3 dd=-lv; float pz=fract(vL.z/1.55); float pil=side?max(step(abs(pz-.5),.035),0.):0.; vec3 inv=1./(dd+1e-5); float t=side?(1.15/max(abs(dd.x),.05)):2.2; vec3 q=vL+dd*t; vec3 wc=vec3(1.,.90,.74); float lamp_=smoothstep(.12,.05,abs(abs(q.x)-.55))*step(2.2,q.y); ins=wc*(.10+.25*smoothstep(1.,2.4,q.y)); if(q.y>2.45)ins=wc*(.35+3.*smoothstep(.2,.05,abs(abs(q.x)-.6))); for(int i=0;i<2;i++){ float tt=side?(i==0?.35:.95)/max(abs(dd.x),.08):float(i)+.6; vec3 p=vL+dd*tt; float c=side?p.z:p.x*1.3+float(i)*3.; float id=floor(c/.62); vec3 k=h31(id+seed*50.+float(i)*17.); float fx=(fract(c/.62)-.5)*.62-(k.x-.5)*.12; float hy=(k.y>.55?1.98:1.62)+k.z*.10; float sy=p.y-hy; float bd=min(length(vec2(fx,sy*.80))-.088,length(vec2(fx*(.72+.25*smoothstep(-.2,-.5,sy)),max(abs(sy+.52)-.27,0.)))-.135); bd=min(bd,bx(vec2(fx,sy+.12),vec2(.042,.08))); float on=step(.36,k.x); if(on>.5&&bd<.012){ vec3 q3=h31(k.z*91.); vec3 cl=mix(vec3(lum(q3)),q3,.22)*.055; float hd=step(-.13,sy); cl=mix(cl,sy>.0?vec3(.012,.009,.008):vec3(.10,.062,.044),hd); ins=mix(ins,cl*(.5+.7*smoothstep(-.8,.1,sy)),smoothstep(.012,-.004,bd)); } float seat=bx(vec2(fx-.05,p.y-1.18),vec2(.20,.26))-.04; if(seat<0.&&p.y<1.46)ins=mix(vec3(.014,.022,.045),vec3(.03),.4); } ins=mix(ins,vec3(.008),pil); ins*=side?.75:1.; if(!side)ins*=.6; float bar=side?aa(abs(vL.y-2.02)-.012,px):aa(abs(vL.x)-.012,px); ins=mix(ins,vec3(.01),bar); }
    else { tint=side&&vL.z<uP[10].x-.25&&(ty>.5)?(ty>2.5?.16:.30):back_(vL.z)?.30:.74; if(ty>2.5&&ty<3.5&&side&&vL.z>uP[10].x-.25)tint=.45; if(side){ float pil=9.; for(int i=0;i<3;i++){ float z=i==0?uP[10].x-.22:i==1?uP[10].y-.27:uP[10].z-.55; pil=min(pil,abs(vL.z-z+.05*(vL.y-uP[12].y))-(i==0?.055:.045)); } frit=max(frit,aa(pil,px)); }
      ins=cabin(vL,-lv,rd,seed,tint,irr*(1.+.0*nv)); if(side){ins*=.9;gT*=.9;} if(!side&&vL.z<0.){ float hl=smoothstep(.0045,.002,abs(fract(vL.y/.032)-.5)*.032)*min(1.,.004/px); ins*=1.-.6*hl; gT*=1.-.6*hl; } }
    ins=mix(ins,vec3(.004),frit); gT*=(1.-frit)*(1.-Fr); c=ins*(1.-Fr); float nl=dot(wn,uSunDir); float sv=nl>0.?sv0:0.; c+=sunSpec(wn,-rd,vec3(.045),.045,nl)*sv; float film=.05+.10*vn2(vL.zy*vec2(3.,9.)+seed*5.); c+=film*vec3(.10,.095,.085)*(irr*PI+uSunCol*max(nl,0.)*sv)/PI*.5; { float ch=aa(bx(vec2(ax,vL.y-uP[13].x),vec2(uP[13].y*.7,.008)),px)*step(ln.z,-.05)*step(vL.z,0.); c+=vec3(1.,.016,.007)*ch*brake*3.2*(.15+.85*pow(sat(-lv.z),2.)); }
    tF=Fr; F=Fr; gr_=.035; em=vec3(0); }
  else {
  vec3 dn=vec3(0); float beads=0.;
  if(coat>.4&&kind<.5||kind>4.5&&kind<5.5){ float dv=smoothstep(18.,6.,d); vec2 p=ln.y>.5?vL.xz:abs(ln.x)>.5?vL.zy:vL.xy; vec3 g=drops(p+3.+seed*9.); beads=g.z*dv*(ln.y>.5?1.:.5); dn=toW((abs(ln.x)>.6?vec3(0,g.y,g.x):vec3(g.x,0.,g.y))+1e-4)*step(.001,g.z); wn=normalize(wn+dn*beads*.62*length(g.xy)); }
  if(metal>.5)rough=max(rough,mix(.24,.60,smoothstep(8.,45.,d))); float mr=max(rough,.43); c=shadeSolid(vP,wg,wn,alb,metal>.5?max(rough,.12):mr,metal,ao,rnd,fb,F); gr_=rough;
  if(metal>.5&&rough<.42){ tr=rough; tn=wn; vec3 v=-rd; tM=envBRDF(alb,rough,max(dot(wn,v),.03)); tF=1.; F=lum(tM)*ao; tA=ao; c-=fb; fb=vec3(0); }
  if(coat>.02){ // clear coat over the colour layer, orange peel and a haze of fine water
    vec2 op=vec2(vn2(vL.zy*31.+vL.x*17.),vn2(vL.xz*29.+vL.y*13.))-.5; vec3 cn=normalize(wn+toW(vec3(op.x,op.y,op.x)+1e-4)*length(op)*.012); float nv=max(dot(cn,-rd),0.); float Fr=(.045+.955*pow(1.-nv,5.))*coat*mix(1.,.8,step(.5,ln.y)); float cr=mix(.05,.16,step(.5,ln.y)*.4+.3*vn2(vL.xz*5.+seed)); tn=cn; tr=cr; tF=Fr; tA=mix(1.,ao,.6); tM=vec3(1); c*=1.-Fr; float nl=dot(cn,uSunDir); if(nl>0.)c+=sunSpec(cn,-rd,vec3(.045),cr+.05,nl)*coat*sv0; F=Fr*tA; gr_=cr; } }
  /* one loop, one copy of the tracer: the mirror ray, then for car windows the ray that goes through */
  tM*=tF*tA; int rays=gT.x>.002?2:tF>0.?1:0; for(int i=0;i<rays;i++){ bool m=i==0; float ht; vec3 sp=traceRefl(m?vP:gO,m?wg:-rd,m?reflect(rd,tn):rd,m?tr:.05,.003,ht)*(m?tM:gT); c+=sp; if(m)fb=sp; }
  emitG(c+em,wn,gr_,F,fb,0.); }`.replace('back_(vL.z)', '(vL.z<uP[10].x-.5)');

// ------------------------------------------------------------------ far variant (beyond 130 m a pixel is about 10 cm)
// Only what still covers a couple of pixels: paint, glass, lamps, liveries, trim that darkens the outline. One light
// evaluation and one reflection for every surface, so the D3D compiler gets through it quickly.
const CAR_FS_LOW = SUNSOFT + REFL_LITE + /* glsl */`
in vec3 vP,vLN,vL; in vec3 vG; flat in float vk; flat in vec4 vI,vT; flat in vec3 vCL,vFw;
uniform vec4 uP[17]; uniform sampler2D uDec;
float bx(vec2 p,vec2 h){vec2 q=abs(p)-h;return length(max(q,0.))+min(max(q.x,q.y),0.);}
float aa(float d,float px){return sat(.5-d/px);}
vec3 toW(vec3 l){return normalize(l.x*vec3(vFw.z,0.,-vFw.x)+vec3(0.,l.y,0.)+l.z*vFw);}
float lamp(vec4 a,vec4 b,float s,float y,out vec2 uv){float t=(s-a.x)/max(a.y-a.x,.01);float tt=sat(t);float lo=mix(a.z,a.w,tt),up=mix(b.x,b.y,tt);uv=vec2(t,(y-lo)/max(up-lo,.01));return max(max(lo-y,y-up),max(a.x+(b.z>0.?(up-y):(y-lo))*abs(b.z)-s,s-a.y));}
void main(){
  vec3 ln=normalize(vLN),rd=normalize(vP-uCam),lv=normalize(vCL-vL); vec3 dx=dFdx(vL),dy=dFdy(vL); float px=max(.0012,.62*max(length(dx),length(dy))),ty=uP[0].w,brake=mod(vT.z,2.),seed=vT.w,ax=abs(vL.x),kind=vk; vec3 em=vec3(0),alb=vI.rgb,n=ln; float rough=.46,metal=0.,coat=1.,ao=1.,refr=.10; bool glass=false;
  // every printed surface shares one atlas fetch
  vec4 dr=vec4(0); vec2 duv=vec2(0); float dk=0.,dl=1.; float side=step(.5,abs(ln.x)),top=step(.62,ln.y),texl=log2(max(1.,px*900.));
  float grime=0.;
  if(kind<.5){
    glass=vG.x<0.; float zf=uP[7].z,zr=uP[7].w,front=step(zf-1.05,vL.z)*step(-.35,ln.z),back=step(vL.z,zr+.75)*step(ln.z,.35);
    float dza=min(abs(vL.z-uP[14].y),abs(vL.z-uP[14].z)); float arch=length(vec2(dza,max(vL.y-uP[14].w,0.)))-uP[14].w-.075; if(ax<uP[0].y*.5-.40)arch=9.;
    float brk=0.;
    if(!glass){
      float dark=max(aa(vL.y-uP[14].x-.02*step(1.5,ty),px),aa(arch-(uP[16].x>.5?.055:.0),px)); dark=max(dark,aa(vG.x-.014,px)*step(ty,4.5));
      if(front>.5&&ty<4.5)dark=max(dark,aa(bx(vec2(ax,vL.y-(uP[6].y+uP[6].z)*.5),vec2(uP[6].x,(uP[6].z-uP[6].y)*.5))-.01,px));
      float gr=front*step(.4,ln.z)*aa(bx(vec2(ax,vL.y-(uP[5].z+uP[5].w)*.5),vec2(.5*(uP[5].x+uP[5].y),(uP[5].w-uP[5].z)*.5)),px);
      if(ty>4.5&&ty<5.5){ float wave=vL.y-1.02-.10*sin(vL.z*.42+.6)-.55*smoothstep(-2.,-6.,vL.z); alb=side>.5||ln.z>.4?mix(vec3(.012,.055,.22),vec3(.62,.36,.03),aa(abs(wave-.03)-.035,px)):vec3(.012,.055,.22); if(top>.5)alb=vec3(.52,.53,.53);
        if(ln.z<-.5){ alb=mix(alb,vec3(.045),aa(bx(vec2(ax,vL.y-.92),vec2(.86,.30)),px)); if(abs(vL.y-1.84)<.40&&ax<.80){ float id=floor(fract(seed*13.7)*8.); dr=vec4(mod(id,4.)*512.,1584.+floor(id/4.)*200.,510.,196.); duv=vec2(-vL.x,vL.y-1.84)/vec2(.8,.4)*.5+.5; dk=1.; }
          for(int i=0;i<2;i++){ float s2=.0028+px*px*.5; vec2 q=vec2(ax-1.10,vL.y-(i==0?.86:2.78)); em+=vec3(1.,.02,.01)*exp(-dot(q,q)/(2.*s2))*.0028/s2*(.9+5.5*brake); } } }
      alb=mix(alb,ty>2.5&&ty<3.5?vec3(.20):vec3(.022),gr*.9); metal=gr*.3; alb=mix(alb,vec3(.016),dark*(1.-gr)); coat*=1.-.75*max(dark,gr*.8);
      // lamps: same clusters and energy as the near shader, without the optics
      bool fr=front>.5; if((fr?uP[1].x:uP[3].x)<5.&&(fr||back>.5)){ vec4 A=fr?uP[1]:uP[3],B=fr?uP[2]:uP[4]; float s=ax+max(0.,fr?zf-.03-vL.z:vL.z-zr-.05)*.85; vec2 uv; float l=lamp(A,B,s,vL.y,uv);
        if(l<.02){ float in_=aa(l,px),hh=mix(B.x-A.z,B.y-A.w,sat(uv.x)),w=A.y-A.x; alb=mix(alb,fr?vec3(.09):vec3(.11,.004,.004),in_); metal*=1.-in_;
          if(fr){ bool led=fract(seed*13.3)>.38; float cf=sat(lv.z),wide=.22+.78*pow(cf,5.),R=min(hh*.40,.075),sg=R*.41,s2=sg*sg+px*px*.5; vec2 q=vec2((uv.x-.42)*w,(uv.y-.54)*hh); float gl=1.45*exp(-dot(q,q)/(2.*s2))*sg*sg/s2; em+=in_*(led?vec3(1.,.93,.84)*(.14+78.*gl*(.30+.70*wide)+.10*(2.+4.5*wide)):vec3(1.,.77,.50)*(.14+56.*gl*(.30+.70*wide))); }
          else { bool tall=B.w>1.5; vec2 q=tall?vec2((uv.x-.5)*w,(uv.y-.62)*hh):vec2((uv.x-.55)*w,(uv.y-.52)*hh),h=tall?vec2(w*.22,hh*.30):vec2(w*.32,hh*.20),qe=max(abs(q)-h*.55,0.)/(h*.45+.012+px); em+=in_*vec3(1.,.016,.007)*(.55+exp(-dot(qe,qe)*1.6)*(.9+11.*brake)*(.40+.60*pow(sat(-lv.z),.6))); } } }
      grime=(1.-top)*(smoothstep(uP[14].x+.42,uP[14].x,vL.y)*.57+(ty>3.5?.06:.02)); ao=mix(1.,smoothstep(.0,.62,vL.y),.8*(1.-top))*mix(.55,1.,smoothstep(-.02,.09,arch));
      if(ty>3.5&&ty<4.5&&vI.a>1.5&&side>.5&&abs(vL.z+1.55)<.98&&abs(vL.y-1.66)<.42){ float id=floor(vI.a-1.99); dr=vec4(mod(id,3.)*682.,896.+floor(id/3.)*340.,680.,300.); duv=vec2(-(vL.z+1.55)*sign(vL.x),vL.y-1.66)/vec2(.98,.42)*.5+.5; dk=1.; }
    }
    // high brake light, on the body or behind the glass
    em+=vec3(1.,.016,.007)*aa(bx(vec2(ax,vL.y-uP[13].x),vec2(uP[13].y*.7,.007)),px)*min(1.,.02/px)*step(ln.z,-.05)*step(vL.z,0.)*brake*3.2*(.15+.85*pow(sat(-lv.z),2.));
  }
  else if(kind<2.5){alb=vec3(.017);rough=.7;coat=0.;ao=kind<1.5?1.:.35+.65*smoothstep(.0,.5,vL.y);}
  else if(kind<3.5){alb=vec3(.20);metal=.4;rough=.6;coat=0.;ao=.7;}
  else if(kind<4.5){alb=vec3(.62);metal=1.;rough=.6;coat=0.;}
  else if(kind<5.5){}
  else if(kind<6.5){alb=vec3(.6,.58,.53);em=vec3(1.,.83,.55)*step(.30,fract(seed*5.7))*1.15;coat=.7;}
  else if(kind<7.5){ float id=floor(mod(fract(seed*77.1)*8.+step(0.,vL.x)*3.,8.)); dr=vec4(mod(id,4.)*512.,1584.+floor(id/4.)*200.,510.,196.); duv=vG.yz; dk=2.; dl=2.2; }
  else if(kind<8.5){ if(ln.y>.5){alb=vec3(.46,.45,.42)*(.55+.55*vn2(vL.xz*vec2(1.7,.9)+seed*20.));rough=.55;coat=.12;} else { rough=.42;coat=.5; alb*=mix(.92,.66,smoothstep(.8,3.2,vL.y)); alb=mix(alb,vec3(.09,.08,.07),smoothstep(1.7,.9,vL.y)*.5); if(vI.a>1.5&&abs(ln.x)>.5&&abs(vL.z+1.)<1.75&&abs(vL.y-2.12)<.875){ float id=floor(vI.a-1.99); dr=vec4(mod(id,3.)*682.,896.+floor(id/3.)*340.,680.,338.); duv=vec2(-(vL.z+1.)*sign(vL.x),vL.y-2.12)/vec2(1.75,.875)*.5+.5; dk=1.; texl-=1.; } } }
  else if(kind<9.5){alb=vec3(.52);metal=.85;rough=.6;coat=0.;}
  else if(kind<10.5){alb=vec3(.3,.1,.01);em=vec3(1.,.36,.03)*3.;}
  else if(kind<11.5){alb=vec3(.12,.004,.004);em=vec3(1.,.014,.006)*(1.+(vL.y<1.2?4.8*brake:.9))*.72;}
  else if(kind<12.5){ float id=floor(fract(seed*3.3)*4.); dr=vec4(mod(id,2.)*1024.,640.+floor(id/2.)*128.,1024.,128.); duv=vG.yz; dk=2.; dl=5.; }
  else if(kind<14.5){alb=kind<13.5?vec3(.5):vec3(.006);rough=.6;coat=0.;}
  else if(kind<15.5){ bool roll=fract(seed*5.13)<.55; alb=mix(vI.rgb,vec3(.50,.49,.46),roll?.6:.15)*.86; rough=.55;coat=.2; if(vI.a>1.5&&abs(vL.x)<.78&&abs(vL.y-2.34)<.39){ float id=floor(vI.a-1.99); dr=vec4(mod(id,3.)*682.,896.+floor(id/3.)*340.,680.,338.); duv=vec2(-vL.x,vL.y-2.34)/vec2(.78,.39)*.5+.5; dk=1.; } grime=.55*smoothstep(2.9,1.1,vL.y); }
  else if(kind<16.5){alb=vec3(.25);rough=.3;coat=1.;}
  else {alb=vec3(.38,.38,.37);rough=.5;coat=.4;}
  if(dk>.5){ duv=clamp(duv,.004,.996); vec2 q=(dr.xy+vec2(duv.x,1.-duv.y)*dr.zw)/2048.; vec4 t=textureLod(uDec,vec2(q.x,1.-q.y),max(texl-.6,0.)); if(dk>1.5){em=pow(t.rgb,vec3(2.2))*dl;alb=vec3(.02);rough=.25;}else alb=mix(alb,t.rgb*t.rgb*.83,t.a*.94); }
  alb=mix(alb,vec3(.075,.067,.058),grime*.8); rough=mix(rough,.8,grime); coat*=1.-.8*grime;
  // light once
  vec3 wn=toW(n),v=-rd; float nl=dot(wn,uSunDir),sv=nl>0.?sunSoft(vP+wn*.2):0.,nv=max(dot(wn,v),.03); vec3 irr=ambient(vP,glass?vec3(0,1,0):wn),c;
  if(glass){ float frit=smoothstep(-.050,-.020,vG.x); c=mix(irr/PI*.035,vec3(.004),frit); c+=.0048*(irr+uSunCol*max(nl,0.)*sv)/PI; refr=.045; rough=.035; coat=1.; ao=1.; }
  else { rough=max(rough,.43); vec3 f0=mix(vec3(.04),alb,metal),eb=envBRDF(f0,rough,nv); c=alb*(1.-metal)/PI*(irr*ao+uSunCol*max(nl,0.)*sv)+sunSpec(wn,v,f0,rough,nl)*sv+irr/PI*(1.+.5*(1.-rough))*eb*sat(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao); }
  float Fr=(.045+.955*pow(1.-nv,5.))*coat*(glass?1.:mix(1.,.8,step(.5,ln.y))); vec3 sp=vec3(0); if(coat>.02){ sp=reflLite(vP,wn,reflect(rd,wn),glass?.3:.9)*mix(1.,ao,.6); c=c*(1.-Fr)+sp*Fr; c+=sunSpec(wn,v,vec3(.045),refr,nl)*coat*sv; rough=glass?.035:.12; }
  emitG(c+em,wn,rough,coat>.02?Fr*mix(1.,ao,.6):0.,sp*Fr,0.); }`;


export const carMat = (name, dec, far) => { const m = mat(CAR_VS, noisy(far ? CAR_FS_LOW : CAR_FS), { name: 'car-' + name + (far ? '-low' : ''), uniforms: { ...uniforms(name, dec), uNz } }); return far ? m : calm(m); };

// ------------------------------------------------------------------ distant variant: one shape per silhouette, scaled to the size of the car
// a few hundred of these make the lights of an avenue; paint, a band of glass, lamps with the same energy as up close
const FAR_VS = /* glsl */`in float aF; in vec4 aI,aT; out vec3 vP,vL,vN,vD,vCL; flat out vec4 vI,vT; flat out vec2 vFw; out float vF;
void main(){ mat4 M=instanceMatrix; vec4 w=M*vec4(position,1.),q=w; q.xz-=aT.xy*(uTime-uPrevTime); vec3 s=vec3(length(M[0].xyz),M[1].y,length(M[2].xyz)); vec2 f=M[2].xz/s.z; vP=w.xyz; vD=s; vL=position*s; vec3 n=normalize(normal/s); vN=vec3(n.x*f.y+n.z*f.x,n.y,-n.x*f.x+n.z*f.y); vec3 c=uCam-M[3].xyz; vCL=vec3(c.x*f.y-c.z*f.x,c.y,c.x*f.x+c.z*f.y); vF=aF; vI=aI; vT=aT; vFw=f; vCur=uVP*w; vPrv=uPrevVP*q; gl_Position=uPV*w; }`;
const FAR_FS = SUNSOFT + /* glsl */`in vec3 vP,vL,vN,vD,vCL; flat in vec4 vI,vT; flat in vec2 vFw; in float vF;
void main(){ vec3 n=normalize(vN),rd=normalize(vP-uCam),lv=normalize(vCL-vL),dx=dFdx(vL),dy=dFdy(vL),alb=vI.rgb,em=vec3(0); float px=.62*max(length(dx),length(dy)),brake=mod(vT.z,2.),ax=abs(vL.x),ax2=vD.x*.5,H=vD.y; bool gl=vF>.5&&vF<1.5,tall=H>2.3,lit=vI.a>=0.;
  float coat=.8; if(gl){alb=vec3(.02);coat=1.;} else if(vF>1.5){alb=vec3(.014);coat=0.;} if(tall&&vL.y<.9)alb*=.45;
  if(lit&&n.y<.8){ float y=tall?.84:H*.485; if(vL.z>vD.z*.36){ vec2 q=vec2(ax-ax2*.76,vL.y-y); float sg=.021,s2=sg*sg+px*px*.5,g=1.45*exp(-dot(q,q)/(2.*s2))*sg*sg/s2,w=.22+.78*pow(sat(lv.z),5.); em+=vec3(1.,.90,.76)*70.*g*(.30+.70*w)*step(0.,lv.z); }
    if(vL.z<-vD.z*.36){ float hy=tall?.10:.075; y=tall?1.05:H*.60; vec2 q=vec2(ax-ax2*(tall?.88:.82),vL.y-y),h=vec2(.14,hy),e=max(abs(q)-h*.55,0.)/(h*.45+.012+px); float a=min(1.,h.x*h.y*4./((h.x+px)*(h.y+px)*3.)); em+=vec3(1.,.016,.007)*(exp(-dot(e,e)*1.6)*(1.2+11.*brake)*(.40+.60*pow(sat(-lv.z),.6)))*mix(1.,a,.35)*step(lv.z,0.); if(tall){ vec2 u=vec2(ax-ax2*.8,vL.y-H*.93); float s2=.0028+px*px*.5; em+=vec3(1.,.02,.01)*exp(-dot(u,u)/(2.*s2))*.0028/s2*(.9+5.*brake); } } }
  float nl=dot(n,uSunDir),sv=nl>0.?sunSoft(vP+n*.2):0.,nv=max(dot(n,-rd),.03); vec3 irr=ambient(vP,gl?vec3(0,1,0):n),c=alb/PI*(irr*mix(.35,1.,sat(vL.y/.7))+uSunCol*max(nl,0.)*sv); float Fr=(.045+.955*pow(1.-nv,5.))*coat; vec3 rr=reflect(rd,n); float cv=mix(.16,.9,smoothstep(.1,.8,rr.y)); vec3 sp=sky(normalize(vec3(rr.x*.4,abs(rr.y)+.05,rr.z)),3.)*cv; c=c*(1.-Fr)+sp*Fr+sunSpec(n,-rd,vec3(.045),.12,nl)*coat*sv; emitG(c+em,n,.3,Fr,sp*Fr,0.); }`;
export const farMat = () => mat(FAR_VS, FAR_FS, { name: 'car-far' });
// silhouettes in a unit box: x and z from -.5 to .5, y from 0 to 1. bare: a few pixels tall, just the outline that carries the lamps
export function farGeo(kind, bare) { const P = [], N = [], F = [], I = []; const quad = (a, b, c, d, f) => { const o = P.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c, d]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); F.push(f); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  // a tube of cross sections along z: [z, half width low, half width high, y low, y high]
  const loft = (S, f, ft) => { for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1]; for (const s of [-1, 1]) { const q = [[s * a[1], a[3], a[0]], [s * b[1], b[3], b[0]], [s * b[2], b[4], b[0]], [s * a[2], a[4], a[0]]]; if (s > 0) q.reverse(); quad(...q, f); } quad([-a[2], a[4], a[0]], [-b[2], b[4], b[0]], [b[2], b[4], b[0]], [a[2], a[4], a[0]], ft); } const a = S[0], b = S[S.length - 1]; quad([a[1], a[3], a[0]], [-a[1], a[3], a[0]], [-a[2], a[4], a[0]], [a[2], a[4], a[0]], f); quad([-b[1], b[3], b[0]], [b[1], b[3], b[0]], [b[2], b[4], b[0]], [-b[2], b[4], b[0]], f); };
  if (bare) { if (kind === 2) loft([[-.5, .48, .48, .1, 1], [.5, .47, .46, .1, .92]], 0, 0); else { loft([[-.5, .48, .46, .12, .66], [.5, .47, .42, .12, .52]], 0, 0); loft([[-.44, .45, .35, .62, .97], [.2, .43, .34, .6, .92]], 1, 0); } }
  else if (kind === 2) { loft([[-.5, .48, .48, .13, 1], [.44, .48, .48, .13, .99], [.5, .46, .45, .16, .90]], 0, 0); const g = (s) => { const q = [[s * .484, .48, -.44], [s * .484, .48, .46], [s * .484, .76, .46], [s * .484, .76, -.44]]; if (s > 0) q.reverse(); quad(...q, 1); }; g(1); g(-1); quad([-.42, .46, .502], [.42, .46, .502], [.42, .82, .496], [-.42, .82, .496], 1); }
  else { const s = kind ? [[-.5, .46, .45, .20, .62], [-.42, .49, .47, .13, .66], [.24, .49, .47, .13, .645], [.44, .48, .44, .13, .56], [.5, .42, .38, .20, .45]] : [[-.5, .43, .41, .22, .70], [-.42, .49, .46, .13, .73], [.22, .49, .46, .13, .67], [.42, .48, .43, .13, .59], [.5, .42, .37, .2, .47]]; loft(s, 0, 0); const c = kind ? [[-.475, .455, .37, .64, .93], [-.40, .46, .37, .64, .985], [.02, .46, .37, .64, 1], [.09, .46, .36, .64, .955], [.255, .43, .41, .635, .66]] : [[-.44, .43, .37, .70, .74], [-.21, .45, .34, .70, .97], [-.03, .45, .33, .69, 1], [.06, .45, .33, .68, .97], [.25, .42, .39, .66, .69]]; loft(c, 1, 0); }
  if (!bare) for (const z of kind === 2 ? [-.29, .32] : [-.28, .305]) for (const x of [-.485, .485]) { const w = .025, r = kind === 2 ? .075 : .085, h = kind === 2 ? .27 : .43; quad([x - w, 0, z + r], [x + w, 0, z + r], [x + w, h, z + r * .7], [x - w, h, z + r * .7], 2); quad([x + w, 0, z - r], [x - w, 0, z - r], [x - w, h, z - r * .7], [x + w, h, z - r * .7], 2); for (const s of [-1, 1]) { const q = [[x + s * w, 0, z - r * .6], [x + s * w, 0, z + r * .6], [x + s * w, h, z + r * .8], [x + s * w, h, z - r * .8]]; if (s > 0) q.reverse(); quad(...q, 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 1)); g.setIndex(I); return g; }
export const roofAt = (T, z) => surf(T, 0, z, T.H + .1);
