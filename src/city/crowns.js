// Collision shapes of everything pointed or thin on top of a building. They are drawn as meshes, not as tiers, so the game
// gets a short stack of boxes that hugs each one. `thin` keeps the falcon from choosing them as a place to sit: a box around
// a slope has no surface where its top is. Tiers with a flat roof say how high their parapet is with `rim` instead.
const box = (x0, y0, z0, x1, y1, z1, b) => ({ min: [x0, y0, z0], max: [x1, y1, z1], style: b.style ?? 1, seed: b.seed ?? 0, rim: 0, thin: true });
// a rectangle that shrinks with height. prof: [offset outwards, height] from bottom to top, the way GB.ring takes it
export function ringBoxes(x0, z0, x1, z1, y, prof, b = {}, out = []) { for (let k = 0; k < prof.length - 1; k++) { const [o0, h0] = prof[k], [o1, h1] = prof[k + 1]; if (h1 - h0 < .05) continue; const n = Math.max(1, Math.min(6, Math.ceil(Math.abs(o1 - o0) / 1.2)));
  for (let i = 0; i < n; i++) { const o = o0 + (o1 - o0) * (i + .5) / n; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = Math.max(.15, Math.abs((x1 - x0) / 2 + o)), hz = Math.max(.15, Math.abs((z1 - z0) / 2 + o)); /* past zero width the drawn ring turns inside out and widens again */ out.push(box(cx - hx, y + h0 + (h1 - h0) * i / n, cz - hz, cx + hx, y + h0 + (h1 - h0) * (i + 1) / n, cz + hz, b)); } } return out; }
// the skyline crowns, modelled in a unit cube and scaled to w x h x d on the point (x, y, z). prof: [half width, height]
const UNIT = { crPyr: [[.5, 0], [.5, .10], [.44, .12], [.06, .92], [.03, 1.05]], crStep: [[.5, 0], [.5, .05], [.4, .05], [.4, .34], [.32, .34], [.32, .62], [.23, .62], [.23, .85], [.12, 1.12]], crMech: [[.42, 0], [.42, .35], [.34, .35], [.34, 1]], crMast: [[.55, 0], [.38, .45], [.3, .45], [.2, .75]] };
export function crownBoxes(kind, x, y, z, w, h, d, b = {}, out = []) {
  if (kind === 'crWedge') { const n = Math.max(3, Math.min(8, Math.round(h / 4))); for (let i = 0; i < n; i++) out.push(box(x - w / 2, y + h * i / n, z - d / 2, x + w / 2, y + h * (i + 1) / n, z + d * (.5 - (i + .5) / n), b)); return out; }
  const p = UNIT[kind]; for (let k = 0; k < p.length - 1; k++) { const [r0, h0] = p[k], [r1, h1] = p[k + 1]; if (h1 - h0 < .01) continue; const n = Math.max(1, Math.min(5, Math.ceil(Math.abs(r1 - r0) * Math.max(w, d) / 1.5)));
    for (let i = 0; i < n; i++) { const r = r0 + (r1 - r0) * (i + .5) / n; if (r * Math.min(w, d) < .18) continue; out.push(box(x - r * w, y + h * (h0 + (h1 - h0) * i / n), z - r * d, x + r * w, y + h * (h0 + (h1 - h0) * (i + 1) / n), z + r * d, b)); } } return out; }
