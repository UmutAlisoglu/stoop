import * as THREE from 'three';
import { clamp, smooth, lerp } from '../engine/core.js';
export const DUR = 16;

// ------------------------------------------------ keyframe helper (monotone-ish cubic hermite)
export const keys = (K) => (t) => { if (t <= K[0][0]) return K[0][1]; const n = K.length; if (t >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (t > K[i + 1][0]) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], h = t1 - t0; const m = (j) => { if (j <= 0 || j >= n - 1) return 0; const d0 = (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]), d1 = (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); }; const u = (t - t0) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * m(i) + (-2 * u3 + 3 * u2) * b + (u3 - u2) * h * m(i + 1); };
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
export const noise = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return lerp(hash(i + s * 57.3), hash(i + 1 + s * 57.3), u) * 2 - 1; };

// ------------------------------------------------ flight path (metres). Street runs along -Z into the sun.
const P = [[3, 688, 138], [2.8, 684, 106], [2.1, 666, 76], [.6, 618, 54], [-2.5, 520, 42], [-5.2, 440, 36], [-7.6, 372, 31.5], [-8.6, 326, 29], [-6.6, 282, 22], [-3.0, 240, 8], [-.4, 202, -18], [.5, 168, -48], [.5, 132, -78], [.3, 98, -106], [0, 68, -130], [-.3, 42, -152], [-.6, 22, -174], [-.7, 11.4, -198], [-.6, 7.6, -226], [-.2, 6.9, -260], [.5, 7.0, -300], [.9, 7.3, -345], [.8, 8.2, -395], [.5, 9.3, -450], [.2, 10.4, -510], [0, 11.6, -575]].map((p) => new THREE.Vector3(...p));
const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal'); curve.arcLengthDivisions = 4000; const LEN = curve.getLength();
export const speed = keys([[0, 56], [1.4, 74], [3, 88], [4.4, 84], [5.6, 66], [6.7, 84], [7.5, 74], [8.4, 76], [9.4, 88], [10.6, 80], [11.4, 60], [12.3, 40], [13.4, 34], [16, 33]]);
const DT = 1 / 240, N = Math.ceil((DUR + 2) / DT); const dist = new Float32Array(N + 1); { let s = 0; for (let i = 0; i <= N; i++) { dist[i] = s; s += speed(i * DT) * DT; } }
export const pathLen = LEN, travelled = dist[Math.round(DUR / DT)];
if (travelled + 5 > LEN) console.error(`flight path too short: ${LEN.toFixed(0)} m for ${travelled.toFixed(0)} m of travel`);
const distAt = (t) => { const x = clamp(t / DT, -240, N - 1); if (x < 0) return x * DT * speed(0); const i = Math.floor(x); return lerp(dist[i], dist[i + 1], x - i); };
const tan0 = curve.getTangentAt(0);
export function pos(t, out = new THREE.Vector3()) { const s = distAt(t); if (s < 0) return out.copy(P[0]).addScaledVector(tan0, s); return curve.getPointAt(clamp(s / LEN), out); }

// ------------------------------------------------ performance keys
export const bodyRoll = keys([[0, -.30], [.9, -.12], [1.9, .62], [2.9, .85], [3.7, .1], [4.5, -.75], [5.3, -.35], [6.0, .5], [6.9, .2], [7.6, -.55], [8.2, -1.32], [9.3, -1.36], [10.1, -.5], [10.8, .06], [12, 0], [13.2, .16], [14.4, -.14], [16, .06]]);
export const camRoll = keys([[0, -.10], [1.6, .05], [3.0, .20], [4.4, -.16], [5.6, -.05], [6.8, .10], [7.5, -.20], [8.3, -.98], [9.2, -1.02], [10.2, -.38], [11.1, .04], [12.2, .0], [13.4, .07], [14.8, -.05], [16, .02]]);
export const flare = keys([[0, .46], [.3, .38], [1.05, 0], [10.35, 0], [10.95, .55], [11.35, 1], [12.0, .95], [12.7, .62], [13.4, .72], [16, .70]]);  // wing opening
export const camFov = keys([[0, 56], [1.6, 62], [3.4, 70], [7, 72], [9.4, 74], [10.7, 70], [11.6, 60], [13, 57], [16, 56]]);
const camBack = keys([[0, 1.10], [1.2, .88], [3.5, .68], [5.4, .74], [7.4, .68], [9.4, .66], [10.6, .88], [11.4, 1.36], [12.6, 1.46], [16, 1.60]]);
const camUp = keys([[0, .34], [1.2, .37], [3.5, .36], [5.4, .40], [7.4, .35], [9.4, .33], [10.6, .34], [11.4, .48], [12.6, .45], [16, .47]]);
const camSide = keys([[0, .56], [1.5, .22], [3.2, -.22], [4.6, -.08], [5.6, .18], [7.2, .20], [8.6, .06], [10.4, -.15], [11.6, .12], [13.4, -.16], [16, .06]]);
const lookFwd = keys([[0, 2.7], [2, 1.1], [9, 1.15], [11, 2.4], [16, 4.2]]);
export const exposure = keys([[0, .60], [1.4, .78], [2.6, 1.05], [5.5, 1.25], [7.4, 1.45], [8.0, 1.35], [8.7, 1.0], [9.6, .92], [11, .82], [12.5, .74], [16, .70]]);

const X = new THREE.Vector3(1, 0, 0);
export function frameAt(t, o = {}) { // position, forward, reference-up, right
  o.p = pos(t, o.p || new THREE.Vector3()); const a = pos(t - .012), b = pos(t + .012); o.f = b.sub(a).normalize(); o.r = X.clone().addScaledVector(o.f, -X.dot(o.f)).normalize(); o.u = o.r.clone().cross(o.f).normalize(); return o; }

const m4 = new THREE.Matrix4();
export function falconPose(t) {
  const F = frameAt(t); const fl = flare(t); const v = speed(t);
  const j = (s, f, a) => a * (noise(t * f, s) * .7 + noise(t * f * 2.3, s + 9) * .3);
  const p = F.p.clone().addScaledVector(F.r, j(1, 2.1, .035) + j(2, 9, .006)).addScaledVector(F.u, j(3, 2.3, .03) + j(4, 10, .005)).addScaledVector(F.f, j(5, 1.7, .05));
  const roll = bodyRoll(t) + j(6, 3.2, .07) + j(7, 12, .012); const pitch = smooth(10.4, 11.15, t) * (1 - smooth(12.2, 13.2, t)) * .62 + .10 * smooth(12.6, 13.4, t) + j(8, 4, .02); const yaw = j(9, 3, .03);
  // three convention: -Z forward
  const basis = new THREE.Matrix4().makeBasis(F.r, F.u, F.f.clone().negate()); const q = new THREE.Quaternion().setFromRotationMatrix(basis);
  const body = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, -roll, 'ZYX')));
  // the head stays level with the path while the body rolls and pitches beneath it
  const head = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.05 - .10 * fl + j(12, 1.3, .015), j(13, 1.1, .05), clamp(-camRoll(t) * .12, -.2, .2), 'ZYX')));
  return { p, body, head, flare: fl, roll, speed: v, F };
}

export function cameraPose(t, cam) {
  // the operator lags the bird slightly, so accelerations read in frame
  const A = frameAt(t), L = frameAt(t - .045); const f = A.f.clone().lerp(L.f, .75).normalize(); const r = X.clone().addScaledVector(f, -X.dot(f)).normalize(), u = r.clone().cross(f).normalize(); const cr = camRoll(t);
  const v = clamp(speed(t) / 88); const amp = .35 + .65 * v * v; const sh = (s, fr, a) => a * amp * (noise(t * fr, s) * .6 + noise(t * fr * 2.17, s + 3) * .3 + noise(t * fr * 4.9, s + 5) * .1); const kick = smooth(10.7, 11.1, t) * (1 - smooth(11.2, 12.4, t));
  const R = r.clone().multiplyScalar(Math.cos(cr)).addScaledVector(u, -Math.sin(cr)), Up = u.clone().multiplyScalar(Math.cos(cr)).addScaledVector(r, Math.sin(cr));
  const p = A.p.clone().addScaledVector(f, -camBack(t)).addScaledVector(Up, camUp(t)).addScaledVector(R, camSide(t)); p.addScaledVector(R, sh(1, 7, .016) + sh(11, 1.3, .034)).addScaledVector(Up, sh(2, 7.7, .016) + sh(12, 1.1, .034)).addScaledVector(f, sh(3, 6, .014));
  p.y = Math.max(p.y, 2.2);
  const look = A.p.clone().addScaledVector(f, lookFwd(t)).addScaledVector(Up, .05 + .15 * smooth(10.5, 12, t)).addScaledVector(R, camSide(t) * .30);
  m4.lookAt(p, look, Up); const q = new THREE.Quaternion().setFromRotationMatrix(m4); const e = new THREE.Euler(sh(4, 11, .0062) + kick * noise(t * 17, 21) * .010, sh(5, 10, .0062) + kick * noise(t * 16, 22) * .010, sh(6, 8, .0085) + kick * noise(t * 13, 23) * .012); q.multiply(new THREE.Quaternion().setFromEuler(e));
  cam.position.copy(p); cam.quaternion.copy(q); cam.fov = camFov(t); return cam;
}
