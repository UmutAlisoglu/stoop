import * as THREE from 'three';

// ------------------------------------------------ sun shadow for the whole city
// The sun never moves and stands almost level, so everything that matters is a wall seen from the sun: u runs along x, v is height
// (shifted by 6 cm per metre of depth). Three maps of that wall share one atlas:
//   0  350 x 700 m at 8.5 cm around the player    1  1400 x 1100 m at 34 cm    2  the whole city at 1.4 m
// 0 and 1 wrap around: a tile leaving on one side is reused for the one entering on the other. A tile is drawn once and stays valid.
// Only things that stand still cast shadows here. Level 0 draws them as they are, 1 and 2 use simpler stand-ins.
const LEVELS = [
  { w: 350, h: 700, nu: 8, nv: 16, ax: 0, ay: 0, aw: .5, ah: 1, wrapV: true, bias: .35, off: .12, pen: .05, look: 1.6 },
  { w: 1400, h: 1120, nu: 8, nv: 4, ax: .5, ay: 0, aw: .5, ah: .5, bias: 1.2, off: .45, pen: .30, look: 1.7 },
  { w: 5760, h: 1120, nu: 8, nv: 2, ax: .5, ay: .5, aw: .5, ah: .5, u0: -2880, bias: 3, off: 1.1, pen: 1.0, look: 2.2 }];
const NEAR = 5200, RANGE = 6000, DROP = 340 /* lifts v so that the far end of the city starts above 0 */, v4 = () => LEVELS.map(() => new THREE.Vector4());
export const SH = { uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShK: { value: v4() }, uShA: { value: v4() }, uShW: { value: v4() }, uShB: { value: v4() }, uShN: { value: new THREE.Vector2(6, 10) } };

export const SHADOW = /* glsl */`
uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform vec4 uShK[3],uShA[3],uShW[3],uShB[3]; uniform ivec2 uShN;
/* position on the wall in metres and depth 0..1; then: level of the finest map that covers it, m metres inside its edge */
vec3 shPos(vec3 p){return (uShadowMat*vec4(p,1.)).xyz;}
int shLevel(vec2 q,vec2 m){ vec4 a=uShW[0]; if(q.x>a.x+m.x&&q.y>a.y+m.x&&q.x<a.z-m.x&&q.y<a.w-m.x)return 0; a=uShW[1]; if(q.x>a.x+m.y&&q.x<a.z-m.y)return 1; return 2; }
float shTap(vec2 q,int l){return textureLod(uShadowMap,fract(q*uShK[l].xy)*uShA[l].zw+uShA[l].xy,0.).r;}
float sunVis1(vec3 p){ vec3 s=shPos(p); int l=shLevel(s.xy,vec2(.5,2.)); return step(s.z-uShB[l].x,shTap(s.xy,l)); }
float sunVis(vec3 p,vec3 n,float rnd){
  vec3 s=shPos(p); int l=shLevel(s.xy,vec2(3.,6.)+rnd*vec2(22.,60.)); vec4 B=uShB[l]; s=shPos(p+n*B.y);
  float a=rnd*6.2831; float blk=0.,nb=0.;
  for(int i=0;i<uShN.x;i++){float r=sqrt((float(i)+.5)/float(uShN.x));float t=a+float(i)*2.39996;vec2 o=vec2(cos(t),sin(t))*r*B.w;
    float d=shTap(s.xy+o,l); if(d<s.z-B.x){blk+=d;nb+=1.;}}
  if(nb<.5)return 1.;
  float pen=clamp((s.z-blk/nb)*${RANGE}.*.0075,B.z,2.2);
  float v=0.;
  for(int i=0;i<uShN.y;i++){float r=sqrt((float(i)+.5)/float(uShN.y));float t=a+float(i)*2.39996;vec2 o=vec2(cos(t),sin(t))*r*pen;v+=step(s.z-B.x,shTap(s.xy+o,l));}
  return v/float(uShN.y);}
/* for thin things: 16 texels, bilinearly weighted, so lit edges never break into texel-sized squares */
float sunSoft(vec3 p){ vec3 s=shPos(p); int l=shLevel(s.xy,vec2(1.,3.)); vec2 c=vec2(textureSize(uShadowMap,0))*uShA[l].zw,q=s.xy*uShK[l].xy*c-.5,b=floor(q),f=q-b; float z=s.z-uShB[l].x,v=0.; for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){ float w=(x==-1?1.-f.x:x==2?f.x:1.)*(y==-1?1.-f.y:y==2?f.y:1.); v+=w*step(z,shTap((b+vec2(x,y)+.5)/(uShK[l].xy*c),l)); } return v/9.; }
`;

const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, colorWrite: false, name: 'sun-depth', uniforms: { uLVP: { value: new THREE.Matrix4() } },
  vertexShader: `uniform mat4 uLVP; void main(){vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;
  #endif
  gl_Position=uLVP*modelMatrix*p;}`, fragmentShader: `precision highp float; out vec4 o; void main(){o=vec4(1);}` });

const CHUNK = 87.5, NEARONLY = /^(bay|glass|dentil)/, cube = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4();
export class SunShadow {
  constructor(renderer, sun, size = 8192) {
    this.r = renderer; this.size = size; const S = sun, U = new THREE.Vector3(-S.z, 0, S.x).normalize(), V = new THREE.Vector3().crossVectors(S, U).normalize(); if (V.y < 0) V.negate();
    this.M = new THREE.Matrix4().set(U.x, U.y, U.z, 0, V.x, V.y, V.z, DROP, -S.x / RANGE, -S.y / RANGE, -S.z / RANGE, NEAR / RANGE, 0, 0, 0, 1); SH.uShadowMat.value.copy(this.M);
    const t = this.t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    t.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; t.scissorTest = true;
    { const gl = renderer.getContext(), f = gl.createFramebuffer(); t.depthTexture.needsUpdate = true; renderer.initTexture(t.depthTexture); renderer.setRenderTargetFramebuffer(t, f); renderer.setRenderTarget(t); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, renderer.properties.get(t.depthTexture).__webglTexture, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) console.error('sun shadow: framebuffer incomplete'); renderer.setRenderTarget(null); } /* depth only: a colour attachment would cost another 64 MB */
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.overrideMaterial = depth; this.cam = new THREE.Camera(); this.list = []; this.tiles = 0; this.spent = 0;
    this.L = LEVELS.map((l, i) => { SH.uShK.value[i].set(1 / l.w, 1 / l.h, 0, 0); SH.uShA.value[i].set(l.ax, l.ay, l.aw, l.ah); SH.uShB.value[i].set(l.bias / RANGE, l.off, l.pen, l.look); SH.uShW.value[i].set(1, 1, 0, 0); return { ...l, i, tu: l.w / l.nu, tv: l.h / l.nv, key: new Int32Array(l.nu * l.nv).fill(-1e9), iu: null, iv: 0, W: SH.uShW.value[i], T: new THREE.Vector4(), fresh: true }; });
  }
  // everything below root that stands still becomes a caster. userData.dynamic or userData.noShadow: never. userData.shadowNear: only in the finest map.
  add(root) {
    const own = []; root.updateMatrixWorld(true); root.traverseVisible((o) => { if (!o.isMesh || o.userData.dynamic || o.userData.noShadow || o.material.transparent) return; const near = o.userData.shadowNear ?? NEARONLY.test(o.name), stand = o.isInstancedMesh && o.material.isMeshBasicMaterial; this.cast(o, own, near, stand); });
    for (const c of own) this.scene.add(c.o); this.list.push(...own); this.touch(own); return own;
  }
  remove(own) { const s = new Set(own); this.list = this.list.filter((c) => !s.has(c)); for (const c of own) { this.scene.remove(c.o); if (c.o.isInstancedMesh) c.o.dispose(); if (c.geo) c.geo.dispose(); } this.touch(own); }
  touch(own) { for (const c of own) for (const l of this.L) if (c.lv & (1 << l.i)) for (let k = 0; k < l.key.length; k++) { const id = l.key[k]; if (id === -1e9) continue; const v = (id & 1023) - 512, u = (id >> 10) - 512; if (c.u1 > u * l.tu && c.u0 < (u + 1) * l.tu && c.v1 > v * l.tv && c.v0 < (v + 1) * l.tv) l.key[k] = -1e9; } }
  cast(o, out, near, stand) {
    const g = o.geometry, P = g.attributes.position; if (!P || !P.count) return; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox, n = o.isInstancedMesh ? o.count : 1, tris = (g.index ? g.index.count : P.count) / 3, M = this.M.elements; if (!n) return;
    const lite = new THREE.BufferGeometry(); lite.setAttribute('position', P); if (g.index) lite.setIndex(g.index); lite.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const ext = (W, e) => { const q = W.elements; e[0] = e[1] = 1e9; e[2] = e[3] = -1e9; for (let k = 0; k < 8; k++) { const x = k & 1 ? bb.max.x : bb.min.x, y = k & 2 ? bb.max.y : bb.min.y, z = k & 4 ? bb.max.z : bb.min.z, X = q[0] * x + q[4] * y + q[8] * z + q[12], Y = q[1] * x + q[5] * y + q[9] * z + q[13], Z = q[2] * x + q[6] * y + q[10] * z + q[14], u = M[0] * X + M[4] * Y + M[8] * Z, v = M[1] * X + M[5] * Y + M[9] * Z + DROP; e[0] = Math.min(e[0], u); e[2] = Math.max(e[2], u); e[1] = Math.min(e[1], v); e[3] = Math.max(e[3], v); } return e; };
    const push = (m, e, lv, tri, geo) => { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.matrixWorld.copy(o.matrixWorld); out.push({ o: m, u0: e[0], v0: e[1], u1: e[2], v1: e[3], lv, tri, geo }); };
    if (!o.isInstancedMesh) { // one big mesh: its triangles are sorted into strips along u
      const e = ext(o.matrixWorld, [0, 0, 0, 0]); if (tris < 4000 || e[2] - e[0] < CHUNK * 2 || !g.index) return push(new THREE.Mesh(lite, depth), e, near ? 1 : 7, tris);
      const I = g.index.array, A = P.array, q = o.matrixWorld.elements, bin = new Map(); for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, X = q[0] * A[a] + q[4] * A[a + 1] + q[8] * A[a + 2] + q[12], k = Math.floor(X / CHUNK); let b = bin.get(k); if (!b) bin.set(k, b = { t: [], e: [1e9, 1e9, -1e9, -1e9] }); for (let j = 0; j < 3; j++) { const c = I[i + j]; b.t.push(c); const x = A[c * 3], y = A[c * 3 + 1], z = A[c * 3 + 2], wx = q[0] * x + q[4] * y + q[8] * z + q[12], wy = q[1] * x + q[5] * y + q[9] * z + q[13], wz = q[2] * x + q[6] * y + q[10] * z + q[14], u = M[0] * wx + M[4] * wy + M[8] * wz, v = M[1] * wx + M[5] * wy + M[9] * wz + DROP; b.e[0] = Math.min(b.e[0], u); b.e[2] = Math.max(b.e[2], u); b.e[1] = Math.min(b.e[1], v); b.e[3] = Math.max(b.e[3], v); } }
      for (const b of bin.values()) { const s = new THREE.BufferGeometry(); s.setAttribute('position', P); s.setIndex(P.count > 65535 ? new THREE.Uint32BufferAttribute(b.t, 1) : new THREE.Uint16BufferAttribute(b.t, 1)); s.boundingSphere = lite.boundingSphere; push(new THREE.Mesh(s, depth), b.e, near ? 1 : 7, b.t.length / 3, s); } return; }
    const bins = new Map(), split = tris * n > 8000, S = o.instanceMatrix.array; for (let i = 0; i < n; i++) { m4.fromArray(S, i * 16); const e = ext(m5.multiplyMatrices(o.matrixWorld, m4), [0, 0, 0, 0]), k = split ? Math.floor((e[0] + e[2]) / 2 / CHUNK) * 64 + Math.floor((e[1] + e[3]) / 2 / CHUNK) : 0; let b = bins.get(k); if (!b) bins.set(k, b = { i: [], e: [1e9, 1e9, -1e9, -1e9] }); b.i.push(i); b.e[0] = Math.min(b.e[0], e[0]); b.e[1] = Math.min(b.e[1], e[1]); b.e[2] = Math.max(b.e[2], e[2]); b.e[3] = Math.max(b.e[3], e[3]); }
    const tiny = Math.hypot(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) * Math.hypot(S[0], S[1], S[2]) < 2.5, c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()), box = new THREE.Matrix4().makeScale(s.x * .92, s.y * .9, s.z * .92).setPosition(c.x, c.y - s.y * .05, c.z);
    for (const b of bins.values()) { const m = new THREE.InstancedMesh(lite, depth, b.i.length); b.i.forEach((i, k) => { for (let j = 0; j < 16; j++) m.instanceMatrix.array[k * 16 + j] = S[i * 16 + j]; }); push(m, b.e, near || stand ? 1 : tiny ? 3 : 7, tris * b.i.length);
      if (stand) { const w = new THREE.InstancedMesh(cube, depth, b.i.length); b.i.forEach((i, k) => m5.fromArray(S, i * 16).multiply(box).toArray(w.instanceMatrix.array, k * 16)); push(w, b.e, tiny ? 2 : 6, 12 * b.i.length); } } // cars and people further out: boxes
  }
  tile(l, u, v) {
    const t = this.t, A = this.size, pw = l.aw * A / l.nu, ph = l.ah * A / l.nv, su = ((u % l.nu) + l.nu) % l.nu, sv = ((v % l.nv) + l.nv) % l.nv, x = l.ax * A + su * pw, y = l.ay * A + sv * ph, u0 = u * l.tu, v0 = v * l.tv, u1 = u0 + l.tu, v1 = v0 + l.tv, bit = 1 << l.i; let tri = 0;
    for (const c of this.list) { const on = (c.lv & bit) !== 0 && c.u1 > u0 && c.u0 < u1 && c.v1 > v0 && c.v0 < v1; c.o.visible = on; if (on) tri += c.tri; }
    depth.uniforms.uLVP.value.set(2 / l.tu, 0, 0, -1 - 2 * u0 / l.tu, 0, 2 / l.tv, 0, -1 - 2 * v0 / l.tv, 0, 0, 2, -1, 0, 0, 0, 1).multiply(this.M);
    t.viewport.set(x, y, pw, ph); t.scissor.copy(t.viewport); this.r.setRenderTarget(t); this.r.clear(false, true, false); this.r.render(this.scene, this.cam); l.key[sv * l.nu + su] = ((u + 512) << 10) | (v + 512); this.tiles++; return tri;
  }
  // keep the maps around p. now: finish everything at once (stills, cuts). Otherwise a few tiles per frame, most urgent first.
  follow(p, now) {
    const M = this.M.elements, pu = M[0] * p.x + M[4] * p.y + M[8] * p.z, pv = M[1] * p.x + M[5] * p.y + M[9] * p.z + DROP; let budget = now ? 1e12 : 7e5, drawn = 0;
    for (const l of this.L) {
      if (l.u0 === undefined) { const c = pu / l.tu - l.nu / 2; if (l.iu === null || Math.abs(c - l.iu) > .75) { const q = Math.round(c); if (l.iu === null || Math.abs(q - l.iu) >= l.nu) l.fresh = true; l.iu = q; } } else l.iu = Math.round(l.u0 / l.tu);
      if (l.wrapV) { const c = pv / l.tv - l.nv / 2; if (l.fresh || Math.abs(c - l.iv) > .75) { const q = Math.round(c); if (Math.abs(q - l.iv) >= l.nv) l.fresh = true; l.iv = q; } }
      if (l.fresh || now) { l.W.set(1, 1, 0, 0); }
      for (;;) { // the missing tile nearest to the player whose slot is no longer looked at
        let best = null, bd = 1e18, bv = 0; for (let v = l.iv; v < l.iv + l.nv; v++) for (let u = l.iu; u < l.iu + l.nu; u++) { const k = (((v % l.nv) + l.nv) % l.nv) * l.nu + ((u % l.nu) + l.nu) % l.nu, id = l.key[k]; if (id === (((u + 512) << 10) | (v + 512))) continue;
          if (id !== -1e9 && l.W.z > l.W.x) { const ov = ((id & 1023) - 512) * l.tv, ou = ((id >> 10) - 512) * l.tu; if (ou < l.W.z && ou + l.tu > l.W.x && ov < l.W.w && ov + l.tv > l.W.y) continue; }
          const du = (u + .5) * l.tu - pu, dv = (v + .5) * l.tv - pv, d = du * du + dv * dv; if (d < bd) { bd = d; best = u; bv = v; } }
        if (best === null || budget <= 0) break; budget -= this.tile(l, best, bv) + 250000; drawn++; }
      this.window(l, now || l.fresh); if (l.W.z > l.W.x) l.fresh = false;
    }
    if (drawn) this.r.setRenderTarget(null); return drawn;
  }
  // the part that may be looked at: the largest block of finished tiles, its edges sliding rather than jumping
  window(l, now) {
    let a = l.iu, b = l.iu + l.nu, c = l.iv, d = l.iv + l.nv; const ok = (u, v) => l.key[(((v % l.nv) + l.nv) % l.nv) * l.nu + ((u % l.nu) + l.nu) % l.nu] === (((u + 512) << 10) | (v + 512));
    while (b > a && d > c) { let L = 0, R = 0, B = 0, T = 0; for (let v = c; v < d; v++) { if (!ok(a, v)) L++; if (!ok(b - 1, v)) R++; } for (let u = a; u < b; u++) { if (!ok(u, c)) B++; if (!ok(u, d - 1)) T++; } L /= d - c; R /= d - c; B /= b - a; T /= b - a; const m = Math.max(L, R, B, T); if (!m) { let hole = false; for (let v = c; v < d && !hole; v++) for (let u = a; u < b; u++) if (!ok(u, v)) { hole = true; break; } if (!hole) break; b = a; break; } if (m === L) a++; else if (m === R) b--; else if (m === B) c++; else d--; }
    const T = l.T.set(a * l.tu, c * l.tv, b * l.tu, d * l.tv), W = l.W; if (now || W.z <= W.x || b <= a || d <= c) { W.copy(T); return; }
    const s = (x, y) => { const q = y - x, m = Math.max(2, Math.abs(q) * .12); return Math.abs(q) <= m ? y : x + Math.sign(q) * m; }; W.set(s(W.x, T.x), s(W.y, T.y), s(W.z, T.z), s(W.w, T.w));
  }
}
