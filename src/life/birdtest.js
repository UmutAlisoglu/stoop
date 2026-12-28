// Test reel for the falcon: a scripted flight through every state the game can ask for. Used by tools/birdtest.mjs, never loaded by the game.
import * as THREE from 'three';
import { clamp, lerp } from '../engine/core.js';
import { keys } from '../shot/timeline.js';
// [time, value] tracks. g: path angle in degrees, bank in degrees, everything else as in S
const D = Math.PI / 180, TR = {
  v: [[0, 18], [2.5, 18], [5, 22], [10, 24], [11.2, 26], [12.4, 45], [14, 76], [15.6, 58], [17.6, 40], [18.4, 34], [19.6, 13], [20.4, 8], [22.4, 6.5], [23.2, 2.5], [23.6, 0], [30, 0], [30.2, 1], [31, 7], [32.5, 14], [40, 18]],
  g: [[0, -3], [2.5, 0], [5, 2], [11, 0], [12.4, -68], [14, -72], [15.7, 0], [17, 3], [18.4, 0], [19.6, 6], [21, 0], [23, -8], [23.5, 0], [30, 0], [31, 8], [33, 2], [40, 0]],
  bank: [[0, 0], [5.2, 0], [5.8, 62], [7.2, 64], [7.9, -72], [9.3, -70], [9.9, 0], [10.2, 0], [11.0, 360], [34, 360], [34.6, 320], [35.6, 320], [36.4, 360], [40, 360]],
  tuck: [[0, 0], [11.2, 0], [11.7, 1], [14.1, 1], [14.6, .55], [15.2, .1], [15.8, 0], [40, 0]], flare: [[0, 0], [18.3, 0], [18.55, 1], [20.2, .9], [20.8, .15], [22.5, .2], [22.9, 1], [23.5, .8], [23.7, 0], [40, 0]],
  flap: [[0, 0], [2.6, 0], [2.7, 1], [5.4, .9], [5.6, 0], [19.8, 0], [20.4, 1], [22.8, .9], [23.3, 0], [30, 0], [30.05, 1], [33.5, .9], [33.8, 0], [40, 0]],
  stun: [[0, 0], [36.98, 0], [37, 1], [38.4, 0], [40, 0]], perch: [[0, 0], [23.38, 0], [23.5, 1], [30, 1], [30.08, 0], [40, 0]], pitch: [[0, 0], [40, 0]] };
const F = Object.fromEntries(Object.entries(TR).map(([k, v]) => [k, keys(v)]));
export const END = 40, SCENES = { glide: [1, 2.4], start: [2.6, 3.1], flap: [3.6, 3.83], bank: [5.2, 7], turn: [7.3, 9.6], roll: [10.15, 11.25], fold: [11.2, 11.9], stoop: [12.4, 13.8], pull: [14.1, 15.9], fast: [16, 18], flare: [18.3, 19.6], slow: [21.2, 21.5], land: [22.4, 24.2], perch: [24.5, 29.5], leave: [29.95, 30.7], stun: [36.9, 38], half: [0, 0] };
// S at time t. With pin the bird stays where it is and only its attitude changes
export function state(t, S = make(), at = [0, 0, 0], pin = true) {
  const h = .004, v = F.v(t), g = F.g(t) * D, bank = F.bank(t) * D; let yaw = 0, z = 0, px = 0, py = 0; for (let k = 0; k < t; k += .05) { const b = F.bank(k) * D; yaw -= 9.81 * Math.tan(clamp(Math.atan2(Math.sin(b), Math.max(.2, Math.cos(b))), -1.3, 1.3)) / Math.max(9, F.v(k)) * Math.min(.05, t - k); if (!pin) { const a = F.g(k) * D, d = F.v(k) * Math.min(.05, t - k); px -= Math.sin(yaw) * Math.cos(a) * d; z -= Math.cos(yaw) * Math.cos(a) * d; py += Math.sin(a) * d; } }
  E.set(g, yaw, -bank, 'YXZ'); S.q.setFromEuler(E); S.q.multiply(Q.setFromAxisAngle(X, .03 * (1 - F.tuck(t)) + .55 * F.flare(t) * (1 - F.perch(t)))); S.v = v; S.vel.set(-Math.sin(yaw) * Math.cos(g), Math.sin(g), -Math.cos(yaw) * Math.cos(g)).multiplyScalar(pin ? 0 : v); S.p.set(at[0] + px, at[1] + py, at[2] + z);
  S.tuck = clamp(F.tuck(t)); S.flare = clamp(F.flare(t)); S.flap = clamp(F.flap(t)); S.stun = clamp(F.stun(t)); S.perch = clamp(F.perch(t)); S.bank = Math.atan2(Math.sin(bank), Math.cos(bank)); S.turn = clamp((F.bank(t + h) - F.bank(t - h)) / (2 * h) * D / 5, -1, 1); const dg = (F.g(t + h) - F.g(t - h)) / (2 * h) * D; S.pull = clamp((Math.cos(g) + v * dg / 9.81) / Math.max(.3, Math.abs(Math.cos(S.bank))), -1, 7) || 1; if (S.perch > .5) S.pull = 1; S.alt = lerp(40, .17, clamp((t - 22) / 1.35)); if (t > 30) S.alt = .17 + (t - 30) * 4; E.set(g * .8, yaw, 0, 'YXZ'); S.look.setFromEuler(E); return S; }
const E = new THREE.Euler(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0); export const make = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), v: 18, tuck: 0, flare: 0, flap: 0, turn: 0, bank: 0, pull: 1, stun: 0, alt: 50, perch: 0, look: new THREE.Quaternion() });
// play the reel up to time t at a given frame rate
export function play(live, t, { fps = 60, lead = 1.6, at, pin, tweak } = {}) { const S = make(), dt = 1 / fps, n = Math.round(lead * fps), st = (x) => { state(Math.max(0, x), S, at, pin); if (tweak) Object.assign(S, tweak); return S; }; live.on = true; live.reset(st(t - n * dt), t - n * dt); for (let i = n - 1; i >= 0; i--) live.step(t - i * dt, dt, st(t - i * dt)); return S; }

const VIEW = { chase: [[0, .30, 1.15], [0, .06, -1], 52], close: [[.12, .20, .72], [0, .02, -1], 56], side: [[1.55, .05, 0], [0, 0, 0], 40], front: [[.12, .02, -1.6], [0, 0, 0], 40], top: [[0, 1.6, .02], [0, 0, 0], 42], low: [[.9, -.75, -.7], [0, 0, 0], 44], three: [[1.0, .55, .95], [0, 0, 0], 42] };
// contact sheet: one row per view, one column per moment. cfg: { jobs: [{ name, times, views, tweak }], w, h, sub, at, ev }
export function sheets(cfg) {
  const game = window.__game, live = window.__falcon.live, canvas = document.getElementById('c'), shot = window.__shot, cv = document.createElement('canvas'), g = cv.getContext('2d'), real = shot.frame, v = new THREE.Vector3(), l = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(); let V = VIEW.chase, S = null; game.mode = 'fly'; game.iris.v = cfg.ev;
  window.__cam = (cam) => { if (!S) return; e.setFromQuaternion(S.q, 'YXZ'); q.setFromEuler(e.set(cfg.level ? 0 : e.x, e.y, 0, 'YXZ')); cam.position.copy(v.set(...V[0]).applyQuaternion(q)).add(S.p); cam.up.set(0, 1, 0); if (V === VIEW.top) cam.up.set(0, 0, -1).applyQuaternion(q); cam.lookAt(l.set(...V[1]).applyQuaternion(q).add(S.p)); cam.fov = V[2]; };
  shot.frame = (i, n, type, qu) => { const J = cfg.jobs[Math.round(i)]; cv.width = cfg.w * J.times.length; cv.height = cfg.h * J.views.length; J.times.forEach((t, c) => { S = play(live, t, { at: J.at || cfg.at, tweak: J.tweak, pin: true }); J.views.forEach((name, r) => { V = VIEW[name]; real(t, cfg.sub, 'image/png'); g.drawImage(canvas, c * cfg.w, r * cfg.h, cfg.w, cfg.h); g.fillStyle = '#fff'; g.font = '13px sans-serif'; if (!r) g.fillText(t.toFixed(3), c * cfg.w + 6, 16); }); }); return cv.toDataURL(type, qu); };
  return cfg.jobs.map((j) => j.name); }
