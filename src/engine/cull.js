import * as THREE from 'three';

// ------------------------------------------------ what can the camera see? On the processor, before anything is drawn
// Once per sample the biggest buildings on screen are drawn into a small depth picture (W x H, just numbers). A box or a ball is
// hidden if every pixel it touches, and one more all around, shows a building that is nearer. Two rules keep it safe:
//   - pixels where the depth jumps from one building to another count as open, because there may be a gap thinner than a pixel
//   - a building hides only what starts more than a metre behind its surface, so its own windows and ledges always stay
// Ask:  seesBox(x0,y0,z0, x1,y1,z1, grow = 1)   seesBall(x,y,z,r, grow = 1)   false = not on screen or hidden, do not draw it
// grow: margin in pixels of the small picture. Use 3 if the answer is kept for some frames.
// Whole meshes that stand still are asked about by themselves: see watch().
const W = 256, H = 144, CW = W >> 3, CH = H >> 3, MAX = 220;
export const cull = { on: true, occlusion: true, stat: { boxes: 0, ms: 0, asked: 0, hidden: 0, meshes: 0, off: 0 } };
const Z = new Float32Array(W * H), Y = new Float32Array(W * H), C = new Float32Array(CW * CH), M = new Float64Array(16), P = new Float32Array(32), Q = new Float32Array(40), eye = new THREE.Vector3(), vp = new THREE.Matrix4();
let B = new Float32Array(0), nB = 0, limit = .004, ready = false; const S = cull.stat;

// the buildings that may hide things: [{ min, max }]. thin or open: true on an entry (a stepped crown, a mast) means that one can see past it
export function occluders(list) { list = list.filter((b) => { const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2]; return !b.open && !b.thin && ((w + d) * h > 150 || w * d > 300); }); nB = list.length; B = new Float32Array(nB * 6); list.forEach((b, i) => { for (let k = 0; k < 3; k++) { B[i * 6 + k] = b.min[k]; B[i * 6 + 3 + k] = b.max[k]; } }); ready = false; }

// one wall or roof, four corners in P (clip x, y, w), into Z as 1/w
function face(a, b, c, d) {
  let n = 0; const put = (x, y, w) => { const i = n * 3; Q[i] = (x / w * .5 + .5) * W; Q[i + 1] = (y / w * .5 + .5) * H; Q[i + 2] = 1 / w; n++; };
  for (let k = 0, i = d, j; k < 4; k++, i = j) { j = k === 0 ? a : k === 1 ? b : k === 2 ? c : d; const wi = P[i * 4 + 3], wj = P[j * 4 + 3], ii = wi > .3, jj = wj > .3; if (ii !== jj) { const t = (.3 - wi) / (wj - wi); put(P[i * 4] + (P[j * 4] - P[i * 4]) * t, P[i * 4 + 1] + (P[j * 4 + 1] - P[i * 4 + 1]) * t, .3); } if (jj) put(P[j * 4], P[j * 4 + 1], wj); }
  if (n < 3) return; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, ar = 0; for (let i = 0; i < n; i++) { const x = Q[i * 3], y = Q[i * 3 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) return;
  // plane of 1/w over the picture, from the widest triangle of the fan
  let gx = 0, gy = 0, bi = 0; for (let i = 1; i + 1 < n; i++) { const ux = Q[i * 3] - Q[0], uy = Q[i * 3 + 1] - Q[1], vx = Q[i * 3 + 3] - Q[0], vy = Q[i * 3 + 4] - Q[1], A = ux * vy - uy * vx; if (Math.abs(A) > Math.abs(ar)) { ar = A; bi = i; } } if (Math.abs(ar) < .5) return;
  { const i = bi, ux = Q[i * 3] - Q[0], uy = Q[i * 3 + 1] - Q[1], uz = Q[i * 3 + 2] - Q[2], vx = Q[i * 3 + 3] - Q[0], vy = Q[i * 3 + 4] - Q[1], vz = Q[i * 3 + 5] - Q[2]; gx = (uz * vy - vz * uy) / ar; gy = (vz * ux - uz * vx) / ar; } const zc = Q[2] - gx * Q[0] - gy * Q[1] - (Math.abs(gx) + Math.abs(gy)) * .5;
  const r0 = Math.max(0, Math.ceil(y0 - .5)), r1 = Math.min(H - 1, Math.floor(y1 - .5));
  for (let r = r0; r <= r1; r++) { const y = r + .5; let a0 = 1e9, a1 = -1e9; for (let i = 0, j = n - 1; i < n; j = i++) { const yi = Q[i * 3 + 1], yj = Q[j * 3 + 1]; if (yi > y === yj > y) continue; const x = Q[i * 3] + (y - yi) / (yj - yi) * (Q[j * 3] - Q[i * 3]); if (x < a0) a0 = x; if (x > a1) a1 = x; }
    const c0 = Math.max(0, Math.ceil(a0 - .5)), c1 = Math.min(W - 1, Math.floor(a1 - .5)); let z = zc + gy * y + gx * (c0 + .5), o = r * W + c0; for (let q = c0; q <= c1; q++, o++, z += gx) if (z > Z[o]) Z[o] = z; }
}
const corner = (i, x, y, z) => { i *= 4; P[i] = M[0] * x + M[4] * y + M[8] * z + M[12]; P[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; P[i + 3] = M[3] * x + M[7] * y + M[11] * z + M[15]; };

// call once per sample, when the camera stands
export function look(cam) {
  const t0 = performance.now(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); M.set(vp.elements); eye.setFromMatrixPosition(cam.matrixWorld); const { x: ex, y: ey, z: ez } = eye; S.asked = S.hidden = 0; ready = true; if (!cull.on || !cull.occlusion) { Z.fill(0); C.fill(0); S.boxes = 0; return; }
  Z.fill(0); let n = 0, over = 0; const lx = Math.hypot(M[0], M[4], M[8]), ly = Math.hypot(M[1], M[5], M[9]);
  for (let i = 0, o = 0; i < nB; i++, o += 6) {
    const x0 = B[o], y0 = B[o + 1], z0 = B[o + 2], x1 = B[o + 3], y1 = B[o + 4], z1 = B[o + 5], cx = (x0 + x1) * .5, cy = (y0 + y1) * .5, cz = (z0 + z1) * .5, w = x1 - x0, h = y1 - y0, d = z1 - z0, dx = cx - ex, dy = cy - ey, dz = cz - ez, q = dx * dx + dy * dy + dz * dz;
    if ((w + d) * h < limit * q && w * d < limit * 4 * q) continue; const r = (w + h + d) * .5, cw = M[3] * cx + M[7] * cy + M[11] * cz + M[15]; if (cw < -r) continue; if (Math.abs(M[0] * cx + M[4] * cy + M[8] * cz + M[12]) > cw + r * (lx + 1) || Math.abs(M[1] * cx + M[5] * cy + M[9] * cz + M[13]) > cw + r * (ly + 1)) continue;
    if (n >= MAX) { over++; continue; } n++; if (ex > x0 && ex < x1 && ey > y0 && ey < y1 && ez > z0 && ez < z1) continue; for (let k = 0; k < 8; k++) corner(k, k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0);
    if (ex < x0) face(0, 4, 6, 2); else if (ex > x1) face(1, 3, 7, 5); if (ez < z0) face(0, 2, 3, 1); else if (ez > z1) face(4, 5, 7, 6); if (ey > y1) face(2, 6, 7, 3); }
  limit *= over ? Math.min(1.5, 1.02 + over / MAX * .4) : n < MAX * .7 ? .97 : 1; if (limit < .0008) limit = .0008; S.boxes = n;
  // open up the seams between buildings at different distances, then a coarse copy with the farthest value of 8 x 8 pixels
  Y.set(Z); for (let r = 0, o = 0; r < H; r++) for (let c = 0; c < W; c++, o++) { const z = Y[o]; if (z === 0) continue; if (c + 1 < W) { const q = Y[o + 1]; if (q > z * 1.12 || q < z * .89) Z[o] = Z[o + 1] = 0; } if (r + 1 < H) { const q = Y[o + W]; if (q > z * 1.12 || q < z * .89) Z[o] = Z[o + W] = 0; } }
  for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) { let m = 1e9; for (let y = 0; y < 8 && m > 0; y++) { let o = (r * 8 + y) * W + c * 8; for (const e = o + 8; o < e; o++) if (Z[o] < m) m = Z[o]; } C[r * CW + c] = m; }
  S.ms += (performance.now() - t0 - S.ms) * .1;
}
function open(x0, y0, x1, y1, z, grow) { // picture rectangle and the 1/w of its nearest point
  S.asked++; if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) { S.hidden++; return false; } const zt = z < .5 ? z / (1 - z) : 1e9; /* one metre nearer */ let a = Math.floor(x0) - grow, b = Math.floor(x1) + grow, c = Math.floor(y0) - grow, d = Math.floor(y1) + grow; if (a < 0) a = 0; if (c < 0) c = 0; if (b >= W) b = W - 1; if (d >= H) d = H - 1;
  if (b - a > 12 && d - c > 12) { let all = true; for (let r = c >> 3; r <= d >> 3 && all; r++) for (let q = a >> 3; q <= b >> 3; q++) if (C[r * CW + q] < zt) { all = false; break; } if (all) { S.hidden++; return false; } }
  for (let r = c; r <= d; r++) for (let o = r * W + a, e = r * W + b; o <= e; o++) if (Z[o] < zt) return true; S.hidden++; return false;
}
export function seesBox(x0, y0, z0, x1, y1, z1, grow = 1) {
  if (!cull.on || !ready) return true; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, w0 = 1e9, back = 0; for (let k = 0; k < 8; k++) { const x = k & 1 ? x1 : x0, y = k & 2 ? y1 : y0, z = k & 4 ? z1 : z0, w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < .3) { back++; continue; } const u = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, v = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w; if (u < a) a = u; if (u > b) b = u; if (v < c) c = v; if (v > d) d = v; if (w < w0) w0 = w; }
  if (back === 8) { S.asked++; S.hidden++; return false; } if (back) return true; return open((a * .5 + .5) * W, (c * .5 + .5) * H, (b * .5 + .5) * W, (d * .5 + .5) * H, 1 / w0, grow);
}
// true: the whole box is on screen and behind buildings. Turning the camera does not change that, so together with a widened frustum
// test the answer can be kept while the camera only turns. Ask again when it has moved more than about 15 cm.
export function hidesBox(x0, y0, z0, x1, y1, z1, grow = 2) {
  if (!cull.on || !cull.occlusion || !ready) return false; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, w0 = 1e9; for (let k = 0; k < 8; k++) { const x = k & 1 ? x1 : x0, y = k & 2 ? y1 : y0, z = k & 4 ? z1 : z0, w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < .3) return false; const u = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, v = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w; if (u < a) a = u; if (u > b) b = u; if (v < c) c = v; if (v > d) d = v; if (w < w0) w0 = w; }
  return a > -1 && b < 1 && c > -1 && d < 1 && !open((a * .5 + .5) * W, (c * .5 + .5) * H, (b * .5 + .5) * W, (d * .5 + .5) * H, 1 / w0, grow);
}
export function seesBall(x, y, z, r, grow = 1) {
  if (!cull.on || !ready) return true; const w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < -r) { S.asked++; S.hidden++; return false; } const n = w - r; if (n < .3) return true; const u = M[0] * x + M[4] * y + M[8] * z + M[12], v = M[1] * x + M[5] * y + M[9] * z + M[13], lx = Math.hypot(M[0], M[4], M[8]) * r, ly = Math.hypot(M[1], M[5], M[9]) * r;
  return open(Math.min((u - lx) / n, (u - lx) / (w + r)) * .5 * W + W * .5, Math.min((v - ly) / n, (v - ly) / (w + r)) * .5 * H + H * .5, Math.max((u + lx) / n, (u + lx) / (w + r)) * .5 * W + W * .5, Math.max((v + ly) / n, (v + ly) / (w + r)) * .5 * H + H * .5, 1 / n, grow);
}

// ------------------------------------------------ whole meshes
// Everything below root that stands still is asked about once per sample and left out while hidden. Uses the layer mask, so `visible`
// stays free for other purposes. userData.dynamic or userData.noCull: leave it alone. Call it again after adding static meshes.
let kept = []; const box = new THREE.Box3(), one = new THREE.Box3(), m4 = new THREE.Matrix4();
export function watch(root) {
  kept = []; root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh || o.userData.dynamic || o.userData.noCull) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); box.makeEmpty(); if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); box.union(one.copy(g.boundingBox).applyMatrix4(m4)); } } else box.copy(g.boundingBox); box.applyMatrix4(o.matrixWorld); if (box.isEmpty() || box.max.x - box.min.x > 1100 || box.max.z - box.min.z > 1100) return; kept.push({ o, b: [box.min.x - .3, box.min.y - .3, box.min.z - .3, box.max.x + .3, box.max.y + .3, box.max.z + .3], m: 0 }); }); S.meshes = kept.length;
}
export function hide() { let n = 0; for (let i = 0; i < kept.length; i++) { const k = kept[i], b = k.b; k.m = k.o.layers.mask; if (k.o.visible && !seesBox(b[0], b[1], b[2], b[3], b[4], b[5])) { k.o.layers.mask = 0; n++; } } S.off = n; }
export function show() { for (let i = 0; i < kept.length; i++) kept[i].o.layers.mask = kept[i].m; }
