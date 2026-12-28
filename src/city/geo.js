import * as THREE from 'three';

// Small geometry accumulator. Every vertex carries: aM = (texture layer [+.5 = mesh uv], metalness, roughness scale, baked AO), color = tint
export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.m = []; this.c = []; this.i = []; this.mat = [0, 0, 1, 1]; this.col = [1, 1, 1]; }
  set(layer, col = [1, 1, 1], metal = 0, rough = 1, ao = 1) { this.mat = [layer, metal, rough, ao]; this.col = col; return this; }
  v(p, n, u, ao = 1) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u[0], u[1]); this.m.push(this.mat[0], this.mat[1], this.mat[2], this.mat[3] * ao); this.c.push(this.col[0], this.col[1], this.col[2]); return this.p.length / 3 - 1; }
  quad(a, b, c, d, n, uv, ao) { // counter clockwise seen from outside
    if (!n) { const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l); }
    if (!uv) { const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); uv = [[0, 0], [w, 0], [w, h], [0, h]]; }
    ao = ao || [1, 1, 1, 1];
    const i = this.v(a, n, uv[0], ao[0]); this.v(b, n, uv[1], ao[1]); this.v(c, n, uv[2], ao[2]); this.v(d, n, uv[3], ao[3]);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  // faces: string subset of 'xXyYzZ' (lower = negative side)
  box(x0, y0, z0, x1, y1, z1, faces = 'xXyYzZ') {
    if (faces.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    if (faces.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
    if (faces.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    if (faces.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    if (faces.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    if (faces.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    return this;
  }
  // tapered tube between two points
  tube(a, b, r0, r1 = r0, seg = 8, caps = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(); d.normalize();
    const s = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const X = s.clone().cross(d).normalize(), Y = d.clone().cross(X);
    const slope = (r0 - r1) / len; const base = this.p.length / 3;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t); const n = X.clone().multiplyScalar(c).addScaledVector(Y, q); const nn = n.clone().addScaledVector(d, slope).normalize().toArray();
      this.v(A.clone().addScaledVector(n, r0).toArray(), nn, [t * Math.max(r0, r1), 0]); this.v(B.clone().addScaledVector(n, r1).toArray(), nn, [t * Math.max(r0, r1), len]); }
    for (let i = 0; i < seg; i++) { const k = base + i * 2; this.i.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    if (caps) for (const [P, r, sg] of [[A, r0, -1], [B, r1, 1]]) { if (r < 1e-4) continue; const nn = d.clone().multiplyScalar(sg).toArray(); const c0 = this.v(P.toArray(), nn, [0, 0]);
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2; this.v(P.clone().addScaledVector(X, Math.cos(t) * r).addScaledVector(Y, Math.sin(t) * r).toArray(), nn, [Math.cos(t) * r, Math.sin(t) * r]); }
      for (let i = 0; i < seg; i++) sg > 0 ? this.i.push(c0, c0 + 1 + i, c0 + 2 + i) : this.i.push(c0, c0 + 2 + i, c0 + 1 + i); }
    return this;
  }
  // moulding swept around a rectangle. profile: [outward, y] points bottom to top
  ring(x0, z0, x1, z1, y, prof) {
    for (let k = 0; k < prof.length - 1; k++) { const [o0, h0] = prof[k], [o1, h1] = prof[k + 1];
      const A = [[x0 - o0, z1 + o0], [x1 + o0, z1 + o0], [x1 + o0, z0 - o0], [x0 - o0, z0 - o0]], B = [[x0 - o1, z1 + o1], [x1 + o1, z1 + o1], [x1 + o1, z0 - o1], [x0 - o1, z0 - o1]];
      for (let s = 0; s < 4; s++) { const a = A[s], b = A[(s + 1) % 4], c = B[(s + 1) % 4], d = B[s]; this.quad([a[0], y + h0, a[1]], [b[0], y + h0, b[1]], [c[0], y + h1, c[1]], [d[0], y + h1, d[1]]); } }
    return this;
  }
  // surface of revolution around Y, profile [r,y] bottom to top
  lathe(cx, cy, cz, prof, seg = 24) {
    const base = this.p.length / 3, m = prof.length;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); let v = 0;
      for (let k = 0; k < m; k++) { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(m - 1, k + 1)]; let nr = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; if (k) v += Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]);
        this.v([cx + c * prof[k][0], cy + prof[k][1], cz - s * prof[k][0]], [c * nr, ny, -s * nr], [t * prof[0][0], v]); } }
    for (let i = 0; i < seg; i++) for (let k = 0; k < m - 1; k++) { const a = base + i * m + k, b = a + m; this.i.push(a, b, b + 1, a, b + 1, a + 1); }
    return this;
  }
  xform(from, M) { const nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(); for (let i = from; i < this.p.length / 3; i++) { v.fromArray(this.p, i * 3).applyMatrix4(M).toArray(this.p, i * 3); v.fromArray(this.n, i * 3).applyMatrix3(nm).normalize().toArray(this.n, i * 3); } return this; }
  get count() { return this.p.length / 3; }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

// instance list → InstancedMesh with an extra vec4 instance attribute (aI)
export class Inst {
  constructor() { this.m = []; this.a = []; this.t = []; }
  add(M, a = [0, 0, 0, 0], t = [1, 1, 1, 1]) { for (let i = 0; i < 16; i++) this.m.push(M.elements[i]); this.a.push(...a); this.t.push(...t); return this; }
  get n() { return this.a.length / 4; }
  mesh(geo, mat, name) {
    const g = geo.clone(); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(this.a), 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(this.t), 4));
    const mesh = new THREE.InstancedMesh(g, mat, this.n); mesh.instanceMatrix.array.set(this.m); mesh.instanceMatrix.needsUpdate = true; mesh.name = name || ''; mesh.computeBoundingSphere(); return mesh;
  }
}
export const M4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Matrix4(); m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz)); return m; };
