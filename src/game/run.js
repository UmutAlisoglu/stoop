// The rules of a dive run, without graphics: which ring is next, what counts, when it is over. Used by the game and by tools/runtest.mjs.
import * as THREE from 'three';
import { clamp } from '../engine/core.js';
export const PTS = { ring: 250, speed: 8, wall: 4, near: 8, pull: 2500, deep: 40 }; // per ring; per km/h of top speed; per metre flown right at a wall, fading out to `near` metres; for a pull-out at full speed right above the ground, fading out to `deep` metres
const a = new THREE.Vector3(), b = new THREE.Vector3(), V = (p) => new THREE.Vector3(p[0], p[1], p[2]);
export const medal = (L, p) => (p >= L.medals[2] ? 3 : p >= L.medals[1] ? 2 : p >= L.medals[0] ? 1 : 0);
export class Run {
  constructor(line) { this.L = line; const s = V(line.from[0]), R = line.rings; this.rings = R.map((r, i) => { const p = V(r), n = (i + 1 < R.length ? V(R[i + 1]) : p.clone()).sub(i ? V(R[i - 1]) : s).normalize(); return { p, n, r: r[3] || 7, got: 0, at: 0 }; }); this.start = { p: s, d: V(line.from[1]).normalize(), v: line.from[2] }; this.reset(); }
  reset() { this.i = 0; this.t = 0; this.since = 0; this.top = 0; this.wall = 0; this.pull = 0; this.pullAt = 0; this.steep = 0; this.fresh = false; this.got = 0; this.done = ''; this.last = null; for (const r of this.rings) { r.got = 0; r.at = 0; } return this; }
  get speedPts() { return Math.round(this.top * 3.6 * PTS.speed); } get wallPts() { return Math.round(this.wall); } get pullPts() { return Math.round(this.pull); } get ringPts() { return this.got * PTS.ring; }
  get points() { return this.speedPts + this.wallPts + this.pullPts + this.ringPts; }
  // one frame. emit(what, value): ring, miss, pull, done, lost
  step(dt, F, emit) {
    if (this.done) return; const S = F.S, p = S.p; this.t += dt; this.since += dt; if (!this.last) this.last = p.clone(); if (S.v > this.top) this.top = S.v;
    if (F.wall < PTS.near && S.v > 20 && S.stun < .1) this.wall += PTS.wall * S.v * dt * (1 - F.wall / PTS.near);
    { const dn = -S.vel.y / Math.max(S.v, 1); /* the moment of the pull-out that is worth most: fast, low and level, within 3.5 s of a real dive */ if (dn > .42) this.steep = 3.5; else if (this.steep > 0) { this.steep -= dt; const h = S.alt, pts = PTS.pull * clamp(S.v / 89) * (1 - clamp((h - 1.5) / PTS.deep)) * clamp(1 - dn / .42); if (pts > this.pull) { this.pull = pts; this.pullAt = h; this.fresh = true; } if (this.fresh && (pts < this.pull * .8 || this.steep <= 0)) { this.fresh = false; emit('pull', this.pullAt); } } }
    const R = this.rings; for (let k = 0; k < 2 && this.i + k < R.length; k++) { const r = R[this.i + k], s0 = a.copy(this.last).sub(r.p).dot(r.n), s1 = b.copy(p).sub(r.p).dot(r.n); if (s0 >= 0 || s1 < 0) continue; const w = s0 / (s0 - s1), off = a.lerp(b, w).addScaledVector(r.n, -a.dot(r.n)).length(); if (off <= r.r + .25) { if (k) this.miss(emit); r.got = 1; r.at = this.t; this.got++; this.i++; this.since = 0; emit('ring', this.i); } else if (!k && off < 60) this.miss(emit); break; }
    this.last.copy(p); if (this.i >= R.length) { this.done = 'done'; emit('done', this.points); return; }
    if (this.since > 15 || R[this.i].p.distanceTo(p) > 380) { this.done = 'lost'; emit('lost', 0); }
  }
  miss(emit) { const r = this.rings[this.i]; r.got = -1; r.at = this.t; this.i++; this.since = 0; emit('miss', this.i); }
}
