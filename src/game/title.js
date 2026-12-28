// The start screen is alive: the falcon soars in a wide circle just above the roofs, and the camera floats beside it, looking past it into the sun.
import * as THREE from 'three';
import { noise } from '../shot/timeline.js';
const C = { x: 0, y: 236, z: -1100, R: 215 }, L = 2.05, FOV = 36, d = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), O = new THREE.Vector3(), cmd = { tuck: 0, flare: 0, flap: 0, roll: 0, back: false };
export const title = {
  // where the bird starts: on the circle, flying along it
  start(F) { F.launch(new THREE.Vector3(C.x + C.R, C.y, C.z + 60), new THREE.Vector3(0, 0, -1), 17); },
  // left turn round the centre at an even height, with a few lazy wing beats when it has sunk
  script(t, F) { const p = F.S.p, x = p.x - C.x, z = p.z - C.z, R = Math.hypot(x, z) || 1, k = (R - C.R) / 60; F.aim.set(z / R - x / R * k, (C.y + 5 * Math.sin(t * .11) - p.y) * .03, -x / R - z / R * k).normalize(); this.low = p.y < C.y - 4 || F.S.v < 13.5 ? 1 : p.y > C.y + 1 && F.S.v > 15 ? 0 : this.low; cmd.flap = this.low ? .8 : 0; return cmd; },
  // q: { p, q, fov }. The bird stands right of the middle, the words are on the left
  camera(t, S, q, aspect) { const yaw = -.72 + .34 * Math.sin(t * .055 + .4), pit = -.10 + .05 * Math.sin(t * .083 + 1), a = Math.tan(FOV * Math.PI / 360) * L, sh = (s, f, k) => noise(t * f, s) * k; d.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)); r.crossVectors(d, UP).normalize(); u.crossVectors(r, d);
    q.p.copy(S.p).addScaledVector(d, -L).addScaledVector(r, -a * aspect * (aspect > 1.2 ? .40 : 0) + sh(61, .31, .05)).addScaledVector(u, -a * (aspect > 1.2 ? .10 : -.3) + sh(62, .27, .04)); m.lookAt(O.set(0, 0, 0), d, u); q.q.setFromRotationMatrix(m); q.fov = FOV; },
};
