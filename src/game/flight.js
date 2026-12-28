// The falcon as a flying body. Height is energy: diving buys speed, climbing spends it, hard turns bleed it.
// step(dt, input) may be called with any dt; it always integrates in slices of at most 1/120 s, so every frame rate flies the same.
import * as THREE from 'three';
import { clamp, smooth, lerp } from '../engine/core.js';

export const G = 9.81, SLICE = 1 / 120;
export const TUNE = {
  cruise: 15,        // the bird flaps by itself below this speed, so nobody falls out of the sky
  flapMax: 34, flapPush: 9,
  dragOpen: .0030, dragTuck: .00204, dragFlare: .022, dragTurn: .30, // tucked and vertical this gives 89 m/s (320 km/h)
  dive: 1.65,        // gravity along the path while tucked: the stoop builds up in 300 m instead of 450
  climbHelp: .45,    // share of the climb that flapping pays for
  gOpen: 13, gTuck: 8, rateOpen: 2.6, rateTuck: 1.6, rateFlare: 4.2,
  gain: 4.2, lag: 9, // steering: how eagerly the path chases the aim, and how fast the turn builds up
  lift: 6.5,         // air rising along the walls
  radius: .48, radiusTuck: .24,
};
const V = () => new THREE.Vector3(), a = V(), b = V(), n = V(), T = V(), R = V(), ax = V(), L = V(), hitN = V(), o = V(), WUP = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), zero = V();
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const NO_INPUT = { tuck: 0, flare: 0, flap: 0, roll: 0 };

export class Flight {
  constructor(world) {
    this.world = world; this.d = new THREE.Vector3(0, 0, -1); this.up = new THREE.Vector3(0, 1, 0); this.aim = new THREE.Vector3(0, 0, -1); this.om = V(); this.head = new THREE.Vector3(0, 0, -1);
    this.S = { p: new THREE.Vector3(0, 60, 0), q: new THREE.Quaternion(), vel: V(), v: 20, tuck: 0, flare: 0, flap: 0, turn: 0, bank: 0, pull: 1, stun: 0, alt: 60, perch: 0, look: new THREE.Quaternion() };
    this.bankV = 0; this.rollS = 0; this.rollT = 0; this.assist = 1; this.wall = 99; this.sitting = false; this.down = 0; this.floorT = 0; this.events = []; this.time = 0; this.sitN = 0;
  }
  // start flying from a point, in a direction, at a speed
  launch(p, dir, v) { const S = this.S; S.p.copy(p); this.d.copy(dir).normalize(); this.aim.copy(this.d); this.head.copy(this.d); this.up.copy(WUP).addScaledVector(this.d, -this.d.y).normalize(); if (this.up.lengthSq() < .5) this.up.set(0, 0, -1); S.v = v; this.om.set(0, 0, 0); this.bankV = 0; this.rollS = 0; this.sitting = false; this.down = 0; S.stun = 0; S.bank = 0; S.perch = 0; S.tuck = S.flare = S.flap = 0; S.vel.copy(this.d).multiplyScalar(v); this.sense(); this.pose(0, 0, G); return this; }
  // settle on a ledge or roof edge, looking along dir
  sit(p, dir) { const S = this.S; this.launch(p, a.copy(dir).setY(0).normalize(), 0); S.v = 0; S.vel.set(0, 0, 0); this.sitting = true; S.perch = 1; this.sitN = 0; this.pose(0, 0, G); return this; }
  emit(type, k) { if (this.events.length < 16) this.events.push({ type, k }); }
  sense() { const S = this.S; S.alt = S.p.y - this.world.floor(S.p.x, S.p.z, S.p.y); }

  step(dt, I) { const k = Math.max(1, Math.ceil(dt / SLICE - 1e-6)), h = dt / k; for (let i = 0; i < k; i++) { this.time += h; if (this.down) this.fall(h); else if (this.sitting) this.rest(h, I); else this.slice(h, I); } this.sense(); return this.S; }

  slice(h, I) {
    const S = this.S, d = this.d, up = this.up, W = this.world;
    S.tuck += (I.tuck * (1 - I.flare) - S.tuck) * ease(I.tuck > S.tuck ? 6.5 : 5, h); S.flare += (I.flare - S.flare) * ease(9, h); S.stun = Math.max(0, S.stun - h * .9);
    const auto = clamp((TUNE.cruise - S.v) / 3 + Math.max(0, this.aim.y - .12) * 1.6), effort = Math.max(I.flap, auto) * (1 - S.tuck) * (1 - .8 * S.flare); S.flap += (effort - S.flap) * ease(6, h);

    // where to: the player's aim, limited by what the wings can climb, bent away from walls ahead
    T.copy(this.aim); const top = lerp(.32, 1, smooth(10, 23, S.v)); if (T.y > top) { const s = Math.sqrt(Math.max(0, 1 - top * top)) / Math.max(1e-4, Math.hypot(T.x, T.z)); T.set(T.x * s, top, T.z * s); }
    if (this.assist > 0) { const reach = S.v * lerp(.55, .75, S.tuck) + 3, r = W.ray(S.p, d, reach, hitN); if (r < reach) { const into = -T.dot(hitN); if (into > 0) T.addScaledVector(hitN, into * this.assist * 1.25 * smooth(1, .25, r / reach)).normalize(); } }

    // turn the path towards it. The load factor limits fast turns, the wings limit slow ones
    let rate = Math.min(lerp(lerp(TUNE.rateOpen, TUNE.rateTuck, S.tuck), TUNE.rateFlare, S.flare), lerp(TUNE.gOpen, TUNE.gTuck, S.tuck) * (1 + .5 * S.flare) * G / Math.max(S.v, 4)) * (1 - .55 * S.stun);
    ax.crossVectors(d, T); let s = ax.length(); const ang = Math.atan2(s, d.dot(T)); if (s < 1e-5) { if (ang > 1) ax.copy(up); s = Math.max(ax.length(), 1e-5); } ax.multiplyScalar(Math.min(ang * TUNE.gain, rate) / s); this.om.lerp(ax, ease(TUNE.lag, h));
    const w = this.om.length(); if (w > 1e-6) { ax.copy(this.om).divideScalar(w); d.applyAxisAngle(ax, w * h).normalize(); up.applyAxisAngle(ax, w * h); }
    { const lev = 1 - d.y * d.y; up.addScaledVector(WUP, ease(5 * lev, h)); up.addScaledVector(d, -up.dot(d)).normalize(); } R.crossVectors(d, up);

    // energy
    const turnG = w * S.v / G; let acc = -G * d.y * (d.y < 0 ? 1 + (TUNE.dive - 1) * S.tuck : 1 - TUNE.climbHelp * S.flap); acc += S.flap * TUNE.flapPush * Math.max(0, 1 - S.v / TUNE.flapMax); acc -= (lerp(TUNE.dragOpen, TUNE.dragTuck, S.tuck) + TUNE.dragFlare * S.flare) * S.v * S.v + TUNE.dragTurn * turnG * (1 - .5 * S.tuck) * smooth(8, 20, S.v);
    S.v = Math.max(S.v + acc * h, lerp(9, 6.5, S.flare));

    // snap roll: a full turn about the long axis with a hop sideways
    let side = 0; if (I.roll && !this.rollS) { this.rollS = Math.sign(I.roll); this.rollT = 0; this.emit('roll', this.rollS); } if (this.rollS) { this.rollT += h / .62; side = this.rollS * 15 * Math.sin(Math.PI * Math.min(this.rollT, 1)); if (this.rollT >= 1) this.rollS = 0; }

    // air rising along walls, sinking when braking slowly
    const near = W.dist(S.p, 22, n); this.wall = Math.abs(n.y) < .3 ? near : 99; const rise = TUNE.lift * smooth(20, 5, this.wall) * smooth(4, 40, S.p.y) * (1 - S.tuck) * (1 - S.flare) * smooth(-.35, .1, d.y); const sink = 3.2 * S.flare * smooth(12, 7.5, S.v);
    S.vel.copy(d).multiplyScalar(S.v).addScaledVector(R, side); S.vel.y += rise - sink; S.p.addScaledVector(S.vel, h);

    this.touch(h, I); this.pose(h, S.v * -this.om.dot(up), S.v * this.om.dot(R) + G * Math.sqrt(Math.max(0, 1 - d.y * d.y)));
  }

  touch(h, I) { const S = this.S, d = this.d, r = lerp(TUNE.radius, TUNE.radiusTuck, S.tuck), dist = this.world.dist(S.p, 4, n);
    if (n.y > .7 && S.v < 12.5 && I.flare > .4 && dist < .9 && S.vel.y < 1) { S.p.y += .17 - dist; this.sitting = true; this.sitN = 0; S.v = 0; S.vel.set(0, 0, 0); this.om.set(0, 0, 0); this.d.setY(0).normalize(); this.up.copy(WUP); this.emit('land', 1); return; }
    if (dist >= r) return; const into = -S.vel.dot(n), c = clamp(into / Math.max(S.vel.length(), 1)); S.p.addScaledVector(n, r - dist + .01); if (into <= .2) return;
    if (into > 15 && c > .5) { this.down = 1e-6; this.emit('crash', into); S.vel.addScaledVector(n, into * 1.25).multiplyScalar(.35); return; }
    d.addScaledVector(n, Math.max(0, -d.dot(n)) * 1.3).normalize(); const f = -this.aim.dot(n); if (f > 0) this.aim.addScaledVector(n, f * 1.12).normalize(); this.up.addScaledVector(d, -this.up.dot(d)).normalize(); this.om.set(0, 0, 0);
    if (into > 1.5) { S.v *= 1 - .4 * c - .03; const hit = clamp(.2 + into / 22); if (hit > S.stun + .05) this.emit('graze', hit); S.stun = Math.max(S.stun, hit); } }

  // attitude: the bank follows from the direction of the lift, as in a coordinated turn
  pose(h, right, lift) { const S = this.S; const want = clamp(Math.atan2(right, Math.max(lift, 5)), -1.35, 1.35); if (h) { this.bankV += ((want - S.bank) * 130 - this.bankV * 18.5) * h; S.bank += this.bankV * h; } S.turn = Math.max(-1, Math.min(1, this.bankV * .22 + this.rollS)); S.pull += (Math.hypot(right, lift) / G - S.pull) * (h ? ease(14, h) : 1);
    const e = Math.min(this.rollT, 1), spin = this.rollS * 2 * Math.PI * (e * e * (3 - 2 * e)); m4.lookAt(zero, this.d, this.up); S.q.setFromRotationMatrix(m4); q1.setFromAxisAngle(a.set(0, 0, 1), -(S.bank + spin)); S.q.multiply(q1); const aoa = (.025 + .008 * Math.min(S.pull, 9)) * (1 - S.tuck) + .55 * S.flare * (1 - S.perch); q1.setFromAxisAngle(a.set(1, 0, 0), aoa); S.q.multiply(q1);
    b.copy(this.d).lerp(this.aim, .6); if (b.lengthSq() < .05) b.copy(this.d); this.head.lerp(b.normalize(), h ? ease(12, h) : 1).normalize(); m4.lookAt(zero, this.head, WUP); S.look.setFromRotationMatrix(m4); S.perch += ((this.sitting ? 1 : 0) - S.perch) * (h ? ease(this.sitting ? 7 : 9, h) : 1); }

  // sitting: look around freely, leave with a wingbeat or by simply dropping off the edge
  rest(h, I) { const S = this.S; this.sitN += h; S.stun = Math.max(0, S.stun - h); S.tuck += (0 - S.tuck) * ease(6, h); S.flare += (0 - S.flare) * ease(6, h); S.flap += (0 - S.flap) * ease(6, h); L.copy(this.aim).setY(0); if (L.lengthSq() > .02 && L.normalize().dot(this.d) < .55) { this.d.lerp(L, ease(2.2, h)).setY(0).normalize(); } this.up.copy(WUP); this.pose(h, 0, G);
    if (this.sitN > .35 && (I.flap > .5 || I.tuck > .5)) { const drop = I.tuck > .5; this.sitting = false; L.copy(this.aim).setY(0).normalize(); this.d.copy(L).setY(drop ? .1 : .45).normalize(); S.v = drop ? 7.5 : 10; S.p.y += .4; S.flap = 1; this.emit('off', 1); } }

  // after a crash: tumble for a moment, the game then puts the bird back on a perch
  fall(h) { const S = this.S; this.down += h; S.stun = 1; S.tuck += (.35 - S.tuck) * ease(5, h); S.vel.y -= G * h; S.vel.multiplyScalar(1 - .8 * h); S.p.addScaledVector(S.vel, h); const dist = this.world.dist(S.p, 2, n); if (dist < .3) { S.p.addScaledVector(n, .31 - dist); const c = S.vel.dot(n); if (c < 0) S.vel.addScaledVector(n, -1.4 * c); } q1.setFromAxisAngle(a.set(.6, .2, .77).normalize(), h * 7 * Math.exp(-this.down)); S.q.multiply(q1); }
}

// the best place to sit near p: the middle of a roof edge that has open air in front of it
export function findPerch(world, p, out = { p: V(), dir: V() }) { let best = 1e9, ok = false; const list = world.near(p.x, p.z, 170, []).slice(); for (const t of list) { const h = t.max[1] + (t.rim || 0); if (t.thin || h < 14 || h > 230 || t.max[0] - t.min[0] < 5 || t.max[2] - t.min[2] < 5) continue; for (let i = 0; i < 4; i++) {
    const sx = i === 0 ? -1 : i === 1 ? 1 : 0, sz = i === 2 ? -1 : i === 3 ? 1 : 0;
    const X = sx ? (sx > 0 ? t.max[0] - .16 : t.min[0] + .16) : clamp(p.x, t.min[0] + 2, t.max[0] - 2), z = sz ? (sz > 0 ? t.max[2] - .16 : t.min[2] + .16) : clamp(p.z, t.min[2] + 2, t.max[2] - 2); const score = Math.hypot(X - p.x, (h - Math.max(p.y, 30)) * .8, z - p.z); if (score >= best) continue; if (world.floor(X, z, 1e9) > h + .1) continue; o.set(X, h + .6, z); a.set(sx, 0, sz); if (world.ray(o, a, 14, null) < 14) continue; o.addScaledVector(a, 3); if (h - world.floor(o.x, o.z, h + .6) < 10) continue;
    best = score; ok = true; out.p.set(X, h + .17, z); out.dir.copy(a); } } return ok ? out : null; }
