// What the pieces on the roofs are to a bird that flies into them: boxes in the space of the piece (x0, y0, z0, x1, y1, z1).
// Round ones are made of three boxes, so nothing sticks out where the eye sees air. The legs of a water tower are left out on purpose.
const round = (r, y0, y1) => [[r, r * .42], [r * .42, r], [r * .74, r * .74]].map(([a, c]) => [-a, y0, -c, a, y1, c]);
export const HIT = {
  tower: [...round(2.2, 4.2, 8.75), ...round(1.95, 8.75, 9.05), ...round(1.35, 9.05, 9.5), ...round(.62, 9.5, 10.05), [-.16, 10.05, -.16, .16, 10.4, .16]],
  hvac: [[-1.8, 0, -1.1, 1.8, 2.45, 1.1]], cooling: [[-1.7, .3, -1.7, 1.7, 3.7, 1.7]], chimney: [[-.75, 0, -.45, .75, 2.7, .45]], duct: [[-.35, .55, -4, .35, 1.2, 4]], bulk: [[-1.7, 0, -2.1, 1.7, 2.9, 2.1]],
  skylight: [[-1.2, 0, -1.9, 1.2, .45, 1.9], [-.6, .45, -1.9, .6, .85, 1.9]], cond: [[-.5, 0, -.45, .5, 1.08, .45]], bmu: [[-1.4, 0, -1.2, 1.4, 2.4, 1.2], [-.45, 2.4, -.45, .45, 4.1, .45]], rig: [[0, 0, 0, 9, 1.1, .8]] };
// the boxes of one piece placed with matrix M (turned about the vertical axis), appended to out
export function addHits(kind, M, out) { const L = HIT[kind]; if (!L) return; const e = M.elements || M; for (const [a, b, c, d, f, g] of L) { const lo = [1e9, 0, 1e9], hi = [-1e9, 0, -1e9]; lo[1] = b * e[5] + e[13]; hi[1] = f * e[5] + e[13];
    if (kind === 'tower') { const s = Math.hypot(e[0], e[2]); lo[0] = a * s + e[12]; hi[0] = d * s + e[12]; lo[2] = c * s + e[14]; hi[2] = g * s + e[14]; } /* round: turning it changes nothing */
    else for (const x of [a, d]) for (const z of [c, g]) { const X = e[0] * x + e[8] * z + e[12], Z = e[2] * x + e[10] * z + e[14]; lo[0] = Math.min(lo[0], X); hi[0] = Math.max(hi[0], X); lo[2] = Math.min(lo[2], Z); hi[2] = Math.max(hi[2], Z); }
    out.push({ min: lo, max: hi, style: 1, seed: 0, rim: 0, thin: true, kind }); } }
