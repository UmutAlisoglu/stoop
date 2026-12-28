// Portraits of the live falcon: chosen place, pose and camera, metered like in the game. Used by tools (see portraits below), never loaded by the game.
//   node tools/capture.mjs --size 1600x900 --sub 8 --jpg --query "game=1&skip=birds,steam" --eval "import('/src/life/falcon-portrait.js').then((m)=>m.portraits(['front','side']))" --t 0,1 --out renders/portrait
import * as THREE from 'three';
import { state, make } from './birdtest.js';
const D = Math.PI / 180, SUN = [120, 262, -1040], SHADE = [-60, 14, -120];
// at: place, yaw: heading in degrees (0 flies into the sun), t: moment of the test reel, from: azimuth (0 = in front of the bird, 90 = its right side), height angle, metres; on: what the lens looks at
const J = {
  front: { from: [4, -2, .5], on: 'head' }, three: { from: [42, 4, .5], on: 'head' }, side: { from: [90, 2, .5], on: 'head' }, under: { from: [30, -38, .9], on: 'body' }, below: { from: [60, -70, 1.6], on: 'body', fov: 44 }, top: { from: [150, 48, 1.3], on: 'body', fov: 44 },
  front2: { from: [6, -3, 2], on: 'body' }, three2: { from: [48, 2, 1.5], on: 'body' }, side2: { from: [90, 0, 1.6], on: 'body' }, back2: { from: [165, 14, 1.5], on: 'body', fov: 50 },
  sfront: { at: SHADE, from: [4, -2, .5], on: 'head' }, sthree: { at: SHADE, from: [42, 4, .5], on: 'head' }, sside: { at: SHADE, from: [-90, 2, .5], on: 'head' }, sfront2: { at: SHADE, from: [6, -3, 1.6], on: 'body' }, stop: { at: SHADE, from: [150, 48, 1.3], on: 'body', fov: 44 },
  rim: { yaw: 180, from: [28, 0, .6], on: 'head' }, rim2: { yaw: 180, from: [20, -4, 1.6], on: 'body' }, rimback: { from: [172, 10, 1.3], on: 'body', fov: 50 },
  pfront: { sit: 1, from: [8, 0, .75], on: 'body' }, pthree: { sit: 1, from: [45, 6, .7], on: 'body' }, pside: { sit: 1, from: [90, 4, .8], on: 'body' }, phead: { sit: 1, from: [38, 3, .5], on: 'head' }, pback: { sit: 1, from: [160, 18, .8], on: 'body' }, pside2: { sit: 1, from: [-75, 10, .62], on: 'head' }, psun: { sit: 1, yaw: 0, from: [30, 3, .65], on: 'body', at: [120, 262, -1040] },
};
// any head angle of the sitting bird: T_<left>_<up>_<azimuth>_<height>, for example T_120_-20_-100_5
const spec = (n) => { if (J[n]) return J[n]; const [, l, u, az, el] = n.split('_').map(Number); return { sit: 1, turn: [l, u], from: [az, el, .75], on: 'body', lift: .06 }; };
export function portraits(names, over = {}) {
  const g = window.__game, api = window.__falcon, live = api.live, shot = window.__shot, real = shot.frame, L = new THREE.Vector3(), H = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), yq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0); let S = null, j = null; g.mode = 'fly';
  const headAt = () => { const u = api.u, h = u.uHead.value, N = new THREE.Vector3(0, .1, -8.4), w = 1; const p = new THREE.Vector3(0, .9, -14.2).sub(N).applyQuaternion(new THREE.Quaternion(h.x, h.y, h.z, h.w)).add(N); p.y += 1.45 * u.uNeck.value.x * w + u.uOff.value.y; p.z += -1.35 * u.uNeck.value.x + u.uOff.value.z; p.x += u.uOff.value.x; return p.multiplyScalar(.01).applyMatrix4(u.uBody.value); };
  window.__cam = (cam) => { if (!S) return; const [az, el, d] = j.from; const face = j.on === 'head' ? S.head : S.q; e.setFromQuaternion(face, 'YXZ'); const a = e.y - az * D; L.set(-Math.sin(a) * Math.cos(el * D), Math.sin(el * D), -Math.cos(a) * Math.cos(el * D)); H.copy(j.on === 'head' ? S.hp : S.p); if (j.lift) H.y += j.lift; cam.position.copy(H).addScaledVector(L, d); cam.up.set(0, 1, 0); cam.lookAt(H); cam.fov = j.fov || 36; cam.near = .1; };
  shot.frame = async (i, n, type, qu) => { j = { t: 2, ...spec(names[Math.round(i)]), ...over }; const t = j.sit ? 27.2 : j.t, at = j.at || (j.sit ? [0, 0, 0] : SUN); yq.setFromAxisAngle(UP, -(j.yaw || 0) * D); S = make();
    if (j.sit && !j.at) { const m = await import('/src/game/flight.js'), w = m.findPerch(g.world, new THREE.Vector3(-10, 60, -200)); at[0] = w.p.x; at[1] = w.p.y; at[2] = w.p.z; const F = g.F; F.sit(w.p, w.dir); at[0] = F.S.p.x; at[1] = F.S.p.y; at[2] = F.S.p.z; }
    const st = (x) => { state(x, S, at, true); S.q.premultiply(yq); S.look.premultiply(yq); if (j.turn) S.look.copy(S.q).multiply(q.setFromEuler(e.set(j.turn[1] * D, j.turn[0] * D, 0, 'YXZ'))); if (j.look) { S.look.multiply(q.setFromEuler(e.set(j.look[1] * D, j.look[0] * D, 0, 'YXZ'))); } return S; }; live.on = true; live.cull = over.cull ?? -.45; live.reset(st(t - 1.5), t - 1.5); for (let k = 89; k >= 0; k--) live.step(t - k / 60, 1 / 60, st(t - k / 60));
    api.update(t, t - 1 / 60, shot.cam); S.head = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(api.u.uBody.value)).multiply(new THREE.Quaternion().copy(api.u.uHead.value)); S.hp = headAt();
    g.iris.v = j.ev || .8; real(t, 2, type, qu); if (!j.ev) for (let k = 0; k < 2; k++) { g.iris.busy = false; g.iris.read(); while (g.iris.busy) await new Promise((r) => setTimeout(r, 5)); g.iris.v = g.iris.want; } (window.__ev = window.__ev || []).push([names[Math.round(i)], +g.iris.v.toFixed(2)]); return real(t, n, type, qu); };
  return names; }
export const all = Object.keys(J);
