// The street grid, in metres. The main street runs along -Z into the sun; every street is described by its centre line,
// building line (half) and kerb line (walk). Everything that places buildings, traffic, people or collision reads it from here.
export const HALF = 14, WALK = 9.4; // main street: building line and kerb line
export const BLOCK = 120;           // cross street pitch along Z; cross streets are centred on multiples of it
export const COL = 104;             // pitch of the parallel streets along X, |k| >= 1
export const SIDE_HALF = 9, SIDE_WALK = 5.6;
export const EXTENT = { x: 26, j0: -5, j1: 40 }; // parallel streets -x..x, cross streets j0..j1 (z = -j * BLOCK)

// axis 'z': runs along Z at x = c. axis 'x': runs along X at z = c.
export const STREETS = [];
for (let k = -EXTENT.x; k <= EXTENT.x; k++) STREETS.push({ id: 'z' + k, axis: 'z', c: k * COL, half: k ? SIDE_HALF : HALF, walk: k ? SIDE_WALK : WALK, main: k === 0 });
for (let j = EXTENT.j0; j <= EXTENT.j1; j++) STREETS.push({ id: 'x' + j, axis: 'x', c: -j * BLOCK, half: HALF, walk: WALK, main: false });

// nearest street to a point, with the signed distance from its centre line
export function streetAt(x, z) { let best = null, d = 1e9; for (const s of STREETS) { const q = (s.axis === 'z' ? x : z) - s.c; if (Math.abs(q) - s.half < d) { d = Math.abs(q) - s.half; best = s; } } return { street: best, off: (best.axis === 'z' ? x : z) - best.c, inside: d < 0 }; }
