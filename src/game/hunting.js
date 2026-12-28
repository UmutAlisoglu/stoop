// The rules of the pigeon hunt, without graphics: three minutes until the light goes, catches in a row are worth more. Used by the game and by tools/hunttest.mjs.
import * as THREE from 'three';
import { clamp } from '../engine/core.js';
export const HUNT = { time: 180, dusk: 75, bird: 100, dive: 100, chain: 14, most: 8, reach: 1.05, sight: 95, cone: .84, help: 1.0 }; // seconds, the last of them in fading light; points per bird, extra from a dive; seconds a chain holds, highest factor; metres the talons reach, metres and cosine of what the eyes hold on to; how much the aim follows, rad/s
const to = new THREE.Vector3(), ax = new THREE.Vector3();
export class Hunt {
  constructor() { this.eye = { i: -1, d: 0, x: 0, y: 0, z: 0, u: 0, v: 0, w: 0 }; this.reset(); }
  reset() { this.left = HUNT.time; this.points = 0; this.birds = 0; this.dives = 0; this.mult = 1; this.chain = 0; this.run = 0; this.longest = 0; this.done = false; this.eye.i = -1; return this; }
  // 0 in daylight, 1 when the light has gone
  get dusk() { const k = clamp(1 - this.left / HUNT.dusk); return k * k * (3 - 2 * k); }
  // before the bird is moved: keep the eyes on one pigeon and let the aim lean towards where it will be
  see(dt, F, flock) { const S = F.S, e = flock.pick(S.p, F.aim, HUNT.sight, HUNT.cone, this.eye.i, this.eye); if (e.i < 0 || F.sitting) return; const T = Math.min(1.4, e.d / Math.max(S.v, 10)) * .92; to.set(e.x + e.u * T - S.p.x, e.y + e.v * T - S.p.y, e.z + e.w * T - S.p.z).normalize(); const a = F.aim.angleTo(to), lim = .38; if (a > lim || a < 1e-4) return; ax.crossVectors(F.aim, to).normalize(); F.aim.applyAxisAngle(ax, Math.min(a, HUNT.help * dt * (1 - .6 * a / lim) * clamp(2 - e.d / 48))).normalize(); }
  // after it: emit(what, number, points): catch, chain (it broke), dusk, done
  step(dt, F, flock, emit) {
    if (this.done) return; const S = F.S, was = this.left; this.left = Math.max(0, this.left - dt); if (was > 30 && this.left <= 30) emit('dusk', 30, 0);
    if (this.chain > 0 && (this.chain -= dt) <= 0) { this.chain = 0; if (this.mult > 2) emit('chain', this.mult, 0); this.mult = 1; this.run = 0; }
    if (!F.sitting && !F.down) { const n = flock.strike(S.p, HUNT.reach, S.vel); if (n) { let pts = 0; const dive = S.v > 38 && S.vel.y < -.2 * S.v; for (let k = 0; k < n; k++) { pts += (HUNT.bird + (dive ? HUNT.dive : 0)) * this.mult; this.mult = Math.min(HUNT.most, this.mult + 1); } this.run += n; this.longest = Math.max(this.longest, this.run); this.birds += n; if (dive) this.dives += n; this.points += pts; this.chain = HUNT.chain; emit(dive ? 'dive' : 'catch', n, pts); } }
    if (this.left <= 0) { this.done = true; emit('done', this.birds, this.points); } }
}
