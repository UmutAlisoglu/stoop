// The chase camera: the same operator as in the shot. Close and low in the stoop, further out when the wings are open,
// a little late, shaken by the air, and never inside a building.
import * as THREE from 'three';
import { clamp, smooth, lerp } from '../engine/core.js';
import { noise } from '../shot/timeline.js';
const V = () => new THREE.Vector3(), f = V(), r = V(), u = V(), to = V(), look = V(), n = V(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), WUP = new THREE.Vector3(0, 1, 0);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export class Chase {
  constructor(world) { this.world = world; this.dir = new THREE.Vector3(0, 0, -1); this.up = new THREE.Vector3(0, 1, 0); this.p = V(); this.q = new THREE.Quaternion(); this.fov = 60; this.len = 1; this.roll = 0; this.side = 0; this.back = 0; this.kick = 0; this.v = 20; this.shake = 1; this.calm = 0; }
  reset(F) { this.dir.copy(F.d); this.up.copy(F.up); this.v = F.S.v; this.len = 1; this.roll = F.S.bank * .3; this.side = 0; this.back = 0; this.calm = 0; return this; }
  hit(k) { this.kick = Math.max(this.kick, k); }
  step(dt, t, F, back) {
    const S = F.S, sit = S.perch; f.copy(F.d).multiplyScalar(lerp(.5, .0, sit)).addScaledVector(F.aim, lerp(.5, 1, sit)); if (f.lengthSq() < .03) f.copy(F.d); f.normalize();
    // turning the view: quick to start, never whips round
    { const w = ease(lerp(8.5, 11, sit), dt); this.dir.lerp(f, w); if (this.dir.lengthSq() < .02) this.dir.copy(F.up).addScaledVector(F.d, .2); this.dir.normalize(); this.up.addScaledVector(WUP, ease(4 * (1 - this.dir.y * this.dir.y) + .02, dt)).addScaledVector(this.dir, -this.up.dot(this.dir)).normalize(); }
    this.v += (S.v - this.v) * ease(3, dt); this.roll += (S.bank * .34 - this.roll) * ease(6, dt); this.side += (clamp(Math.abs(S.bank)) * Math.sign(-S.bank) * .22 - this.side) * ease(3, dt); this.back += ((back ? 1 : 0) - this.back) * ease(9, dt); this.kick = Math.max(0, this.kick - dt * 1.8);
    const k = smooth(18, 80, this.v), push = clamp((S.v - this.v) / 14, -.3, .5); this.calm = F.sitting ? Math.min(4, this.calm + dt) : Math.max(0, this.calm - dt * 4); const near = smooth(.7, 3.8, this.calm) * sit; /* the bird has settled: move in and look at it */
    let len = lerp(1.5, .64, k) * lerp(1, lerp(1.35, .8, near), sit) + S.flare * .3 + push * .22, high = lerp(.46, .30, k) + sit * lerp(.14, -.1, near);
    r.crossVectors(this.dir, this.up).normalize(); u.crossVectors(r, this.dir); { const c = Math.cos(this.roll), s = Math.sin(this.roll); to.copy(r); r.multiplyScalar(c).addScaledVector(u, -s); u.multiplyScalar(c).addScaledVector(to, s); }
    const turn = 1 - 2 * smooth(.1, .9, this.back); to.copy(this.dir).multiplyScalar(-len * turn).addScaledVector(u, high * lerp(1, .45, this.back)).addScaledVector(r, this.side + Math.sin(this.back * Math.PI) * .9 + sit * lerp(.35, .3, near) * (1 - this.back));
    // keep the lens out of the walls: shorten the arm at once, let it out again slowly
    const L = to.length(); to.divideScalar(L); const free = this.world.ray(S.p, to, L + .4, n), want = free < L + .4 ? clamp((free - .32) / L, .22, 1) : 1; this.len = want < this.len ? want : this.len + (want - this.len) * ease(3, dt); this.p.copy(S.p).addScaledVector(to, L * this.len); for (let i = 0; i < 2; i++) { const d = this.world.dist(this.p, .3, n); if (d < .3) this.p.addScaledVector(n, .3 - d); }
    const spd = clamp(this.v / 88), amp = this.shake * (.25 + .75 * spd * spd) * (1 - sit * .85), sh = (s, fr, x) => x * amp * (noise(t * fr, s) * .6 + noise(t * fr * 2.17, s + 3) * .3 + noise(t * fr * 4.9, s + 5) * .1), kk = this.kick * this.kick * this.shake;
    this.p.addScaledVector(r, sh(1, 7, .016) + sh(11, 1.3, .034)).addScaledVector(u, sh(2, 7.7, .016) + sh(12, 1.1, .034));
    look.copy(S.p).addScaledVector(this.dir, lerp(4.2, 1.6, k) * turn).addScaledVector(u, lerp(.16, .06, k) - near * .5).addScaledVector(r, this.side * .3); if (this.back > .4) look.copy(S.p).addScaledVector(u, .03); m4.lookAt(this.p, look, u); this.q.setFromRotationMatrix(m4);
    e.set(sh(4, 11, .0062) + kk * noise(t * 19, 21) * .05, sh(5, 10, .0062) + kk * noise(t * 18, 22) * .05, sh(6, 8, .0085) + kk * noise(t * 15, 23) * .07); this.q.multiply(q.setFromEuler(e)); this.fov = lerp(lerp(58, 75, smooth(16, 82, this.v)), lerp(50, 44, near), sit) + 3 * kk; }
}
