import * as THREE from 'three';
import { quality } from './quality.js';
import { COL, BLOCK, HALF, SIDE_HALF } from '../city/layout.js';

// ------------------------------------------------ bounce light that follows the player
// Three nested boxes of voxels (4, 8 and 16 m wide) centred on the player. Every voxel stores the light arriving from six sides, alpha tells
// whether it lies in the open. All three live in one 3D texture: per box and side a stack of NZ slices plus a copy of the first and
// the last one, because the stacks wrap around: a plane of voxels leaving on one side makes room for the one entering on the other.
// The city and the sun stand still, so a plane is traced once and stays valid. It becomes visible when it is complete.
export const NX = 64, NY = 48, NZ = 64, NL = 3, RAYS = 160, FAST = 80; const DEPTH = NL * 6 * (NZ + 2), P0 = [4, 720 / 112, 620 / 96], O = [-80, 0, -470], N = [NX, NY, NZ];
const v3 = () => Array.from({ length: NL }, () => new THREE.Vector3());
export const VOL = { uVol: { value: null }, uVolA: { value: v3() }, uVolB: { value: v3() } };

export const VOLUME = /* glsl */`
uniform sampler3D uVol; uniform vec3 uVolA[${NL}],uVolB[${NL}]; 
const vec3 VOX=vec3(${P0.map((x) => x.toFixed(6)).join(',')}),VOO=vec3(${O.map((x) => x.toFixed(1)).join(',')});
/* 1 on the roadways of the city: headlights, tail lights and shop windows glow there */
float roadGlow(vec2 q){ vec2 c=abs(q-vec2(${COL}.,${BLOCK}.)*floor(q/vec2(${COL}.,${BLOCK}.)+.5)); return abs(q.x)<${HALF}.?1.:c.x<${SIDE_HALF}.||c.y<${HALF}.?.8:0.; }
vec4 volFetch(vec3 g,int f){return textureLod(uVol,vec3(g.xy*vec2(${1 / NX},${(1 / NY).toFixed(8)}),(fract(g.z*${1 / NZ})*${NZ}.+1.+float(f*${NZ + 2}))*${(1 / DEPTH).toFixed(10)}),0.);}
vec4 volLevel(vec3 p,vec3 n,int l){ vec3 g=(p-VOO)/(VOX*float(1<<l)),m=n*n; g.y=max(g.y,.5); /* below the lowest voxel the texture would wrap around to the sky */ ivec3 s=ivec3(lessThan(n,vec3(0)))+ivec3(0,2,4)+l*6; return volFetch(g,s.x)*m.x+volFetch(g,s.y)*m.y+volFetch(g,s.z)*m.z; }
/* Far from the player: what the traced light comes to on average at this height (measured at seven places, 25000 points in the open),
   nearly halved: towers far away have to stand out dark against the haze, and the haze hides the difference. */
vec3 volFar(vec3 p,vec3 n){ vec3 m=n*n; float h=max(p.y,0.),s=1.-.75*exp(-h*.022);
  return .55*((n.y>0.?vec3(1.87,1.85,3.25)*(1.-.7*exp(-h*.033)):vec3(.42,.36,.44))*m.y+(vec3(1.65,1.54,2.34)*m.x+(n.z<0.?vec3(3.9,2.5,3.0):vec3(1.85,1.66,2.42))*m.z)*s); }
/* 0 at the edge of level l, 1 from some voxels inwards */
float volIn(vec3 p,int l){ vec3 q=min(p-uVolA[l],uVolB[l]-p)/(VOX*float(1<<l)*vec3(9.,7.,9.)); float w=sat(min(q.x,min(q.y,q.z))); return w*w*(3.-2.*w); }
vec4 volAt(vec3 p,vec3 n,int l){ vec4 a=volLevel(p+n*(float(1<<l)-1.)*1.2,n,l); return vec4(a.rgb/max(a.a,.02),smoothstep(0.,.06,a.a)); }
vec3 volTone(vec3 r){ r*=1.55; return mix(r,lum(r)*vec3(.70,1.,1.46),.34); }
/* the finest level that reaches here, its rim and its blind spots filled by the next one, the rest by the analytic sky */
vec3 volIrr(vec3 p,vec3 n){ int l=0; float w=volIn(p,0); if(w<=0.){ l=1; w=volIn(p,1); if(w<=0.){ l=2; w=volIn(p,2); } }
  vec4 a=volAt(p,n,l); w*=a.w; vec3 r=a.rgb*w; float k=1.-w; if(k<.004)return volTone(r);
  if(l<2){ l++; a=volAt(p,n,l); w=k*volIn(p,l)*a.w; r+=a.rgb*w; k-=w; } return volTone(r)+volFar(p,n)*k; }
/* the same for things seen in reflections: one level only. Every call is copied into the shader, so this one has to be short */
vec3 volIrr1(vec3 p,vec3 n){ int l=volIn(p,0)>.5?0:volIn(p,1)>.5?1:2; vec4 a=volAt(p,n,l); return mix(volFar(p,n),volTone(a.rgb),a.w*(l<2?1.:volIn(p,2))); }
`;

// one plane of voxels, traced. The picture is 64 x 64: the two axes of the plane in wrapped order
export const TRACE = /* glsl */`
uniform int uAxis,uLev; uniform vec3 uBase,uIdx,uLo,uHi; uniform sampler2D uEmT,uEmG; uniform vec4 uEmB;
uniform int uRays; /* slot 0 stays empty: ANGLE compiles once for slot 0 alone and once for all of them */
layout(location=0) out vec4 oN; layout(location=1) out vec4 o0; layout(location=2) out vec4 o1; layout(location=3) out vec4 o2; layout(location=4) out vec4 o3; layout(location=5) out vec4 o4; layout(location=6) out vec4 o5;
void main(){ oN=vec4(0); vec2 s=floor(gl_FragCoord.xy); vec3 c=uAxis==0?vec3(0.,s.y,s.x):uAxis==1?vec3(s.x,0.,s.y):vec3(s.x,s.y,0.),n=vec3(${N.map((x) => x + '.').join(',')}); c=uBase+mod(c-uBase,n); if(uAxis==0)c.x=uIdx.x; else if(uAxis==1)c.y=uIdx.y; else c.z=uIdx.z;
  o0=o1=o2=o3=o4=o5=vec4(0); vec3 p=VOO+(c+.5)*VOX*float(1<<uLev); if(any(lessThan(c,uLo))||any(greaterThanEqual(c,uHi))||p.y<0.||inBox(p,.2))return;
  vec3 A=vec3(0),B=vec3(0),C=vec3(0),D=vec3(0),E=vec3(0),F=vec3(0),wa=vec3(1e-5),wb=vec3(1e-5); int K=uRays; float rot=h13(p)*6.283;
  int e0=0,eN=0; ivec2 g=ivec2(floor((p.xz-uEmB.xy)/32.)); if(all(greaterThanEqual(g,ivec2(0)))&&all(lessThan(g,ivec2(uEmB.zw)))){ vec2 r=texelFetch(uEmG,g,0).xy; e0=int(r.x); eN=int(r.y); }
  /* first rays all around, then one to every light source nearby: both share the one call that walks through the city */
  for(int k=0;k<K+eN;k++){ vec3 d,b=vec3(0); float t=1e5; bool em=k>=K;
    if(em){ int i=e0+k-K; vec4 a=texelFetch(uEmT,ivec2((i&511)*2,i>>9),0); b=texelFetch(uEmT,ivec2((i&511)*2+1,i>>9),0).rgb; d=a.xyz-p; float q=length(d),d2=q*q,rr=a.w*a.w; d/=q; b*=rr/(d2+rr)*exp(-d2*.0004)*smoothstep(64.,46.,q); if(b.r+b.g+b.b<.003)continue; t=max(q-a.w,.1); }
    else { float y=1.-(float(k)+.5)*2./float(K),q=sqrt(1.-y*y),a=float(k)*2.39996323+rot; d=vec3(q*cos(a),y,q*sin(a)); }
    int id=traceBoxes(p,d,t);
    if(em){ if(id<0){ b*=float(K)*.0796; /* undoes the division by the ray weights below */ vec3 u=max(d,0.)*.8+.12,v=max(-d,0.)*.8+.12; A+=b*u.x;B+=b*v.x;C+=b*u.y;D+=b*v.y;E+=b*u.z;F+=b*v.z; } continue; }
    float tg=d.y<-1e-4?-p.y/d.y:1e6; bool wall=id>=0&&t<tg; t=min(t,tg); vec3 L;
    if(t<1e5){ vec3 h=p+d*t,m=wall?boxNormal(h,id):vec3(0,1,0),irr=uSunCol*max(dot(m,uSunDir),0.)*sunVis1(h+m*.6)+volIrr1(h+m*2.5,m);
      if(wall){ bool gl=BOXA(id).w<.5; L=(m.y>.5?vec3(.1):gl?vec3(.07,.08,.085):vec3(.40,.34,.27))*irr/PI; if(m.y<.5)L+=vec3(1.,.66,.36)*.055; /* lit offices */
        if(gl){vec3 r2=reflect(d,m);L+=.22*sky(normalize(vec3(r2.x,abs(r2.y)+.05,r2.z)),6.)*smoothstep(20.,240.,h.y);} }
      else L=vec3(.055)*irr/PI*2.+vec3(.040,.022,.011)*roadGlow(h.xz); }
    else L=sky(d,5.5);
    vec3 u=max(d,0.),v=max(-d,0.); A+=L*u.x;B+=L*v.x;C+=L*u.y;D+=L*v.y;E+=L*u.z;F+=L*v.z; wa+=u; wb+=v; }
  wa=PI/wa; wb=PI/wb; A*=wa.x;B*=wb.x;C*=wa.y;D*=wb.y;E*=wa.z;F*=wb.z;
  o0=vec4(A,1);o1=vec4(B,1);o2=vec4(C,1);o3=vec4(D,1);o4=vec4(E,1);o5=vec4(F,1); }`;

const COPY_VS = `#version 300 es
void main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }`, COPY_FS = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D t0,t1,t2,t3,t4,t5; uniform ivec2 uK; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; layout(location=4) out vec4 o4; layout(location=5) out vec4 o5;
void main(){ ivec2 f=ivec2(gl_FragCoord.xy); if(uK.x==0)f=ivec2(uK.y,f.y); else if(uK.x==1)f=ivec2(f.x,uK.y); o0=texelFetch(t0,f,0);o1=texelFetch(t1,f,0);o2=texelFetch(t2,f,0);o3=texelFetch(t3,f,0);o4=texelFetch(t4,f,0);o5=texelFetch(t5,f,0); }`;

const wrap = (a, n) => ((a % n) + n) % n;
export class Volume {
  // kit: { pass, draw } from core.js
  constructor(renderer, emitters, { pass, draw }) {
    this.r = renderer; this.draw = draw; const gl = this.gl = renderer.getContext(); this.rows = 0; this.planes = 0;
    const near = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false, colorSpace: THREE.NoColorSpace };
    this.S = new THREE.WebGLRenderTarget(64, 64, { ...near, count: 7 }); this.S.scissorTest = true; renderer.initRenderTarget(this.S);
    this.V = new THREE.WebGL3DRenderTarget(NX, NY, DEPTH, { ...near, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); renderer.initRenderTarget(this.V);
    this.setEmitters(emitters);
    const u = this.u = { uRays: { value: RAYS }, uAxis: { value: 0 }, uLev: { value: 0 }, uBase: { value: new THREE.Vector3() }, uIdx: { value: new THREE.Vector3() }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, ...this.E }; this.m = pass(TRACE, u, { light: true, name: 'bounce' });
    // finished planes are copied into the volume, all six sides of a slice at once
    const sh = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); return q; }, pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, COPY_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, COPY_FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) console.error('volume copy: ' + gl.getProgramInfoLog(pr)); gl.useProgram(pr); for (let i = 0; i < 6; i++) gl.uniform1i(gl.getUniformLocation(pr, 't' + i), i); this.uK = gl.getUniformLocation(pr, 'uK');
    const tex = renderer.properties.get(this.V.texture).__webglTexture; this.vao = gl.createVertexArray(); this.att = [0, 1, 2, 3, 4, 5].map((i) => gl.COLOR_ATTACHMENT0 + i);
    this.F = Array.from({ length: NL * (NZ + 2) }, (_, q) => { const l = Math.floor(q / (NZ + 2)), z = q % (NZ + 2), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (let d = 0; d < 6; d++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, this.att[d], tex, 0, (l * 6 + d) * (NZ + 2) + z); gl.drawBuffers(this.att); return f; }); renderer.resetState();
    this.L = Array.from({ length: NL }, (_, i) => ({ i, p: P0.map((x) => x * (1 << i)), lo: [0, 0, 0], hi: [0, 0, 0], d: null, e0: [0, 0, 0], e1: [0, 0, 0] })); this.job = null;
    VOL.uVol.value = this.V.texture;
  }
  // light sources, findable by place: cells of 32 m list every source that reaches them
  setEmitters(list) {
    const R = 64; let x0 = 0, z0 = 0, x1 = 1, z1 = 1; for (const e of list) { x0 = Math.min(x0, e.p[0] - R); x1 = Math.max(x1, e.p[0] + R); z0 = Math.min(z0, e.p[2] - R); z1 = Math.max(z1, e.p[2] + R); } x0 = Math.floor(x0 / 32) * 32; z0 = Math.floor(z0 / 32) * 32; const nx = Math.ceil((x1 - x0) / 32), nz = Math.ceil((z1 - z0) / 32), cell = Array.from({ length: nx * nz }, () => []);
    for (const e of list) for (let k = Math.max(0, Math.floor((e.p[2] - R - z0) / 32)); k < nz && k * 32 + z0 < e.p[2] + R; k++) for (let i = Math.max(0, Math.floor((e.p[0] - R - x0) / 32)); i < nx && i * 32 + x0 < e.p[0] + R; i++) cell[k * nx + i].push(e);
    const sum = cell.reduce((a, c) => a + c.length, 0), h = Math.max(1, Math.ceil(sum / 512)), T = new Float32Array(1024 * h * 4), G = new Float32Array(nx * nz * 4); let q = 0; cell.forEach((c, i) => { G[i * 4] = q; G[i * 4 + 1] = c.length; for (const e of c) { T.set([e.p[0], e.p[1], e.p[2], e.r, e.c[0], e.c[1], e.c[2], 0], q * 8); q++; } });
    const t = (d, w, hh) => { const x = new THREE.DataTexture(d, w, hh, THREE.RGBAFormat, THREE.FloatType); x.minFilter = x.magFilter = THREE.NearestFilter; x.needsUpdate = true; return x; }; this.E ||= { uEmT: { value: null }, uEmG: { value: null }, uEmB: { value: new THREE.Vector4() } }; this.E.uEmT.value?.dispose(); this.E.uEmG.value?.dispose(); this.E.uEmT.value = t(T, 1024, h); this.E.uEmG.value = t(G, nx, nz); this.E.uEmB.value.set(x0, z0, nx, nz);
  }
  // rows r0..r1 of the plane that job j describes
  trace(j, r0, r1) { const u = this.u, L = this.L[j.l], S = this.S; u.uAxis.value = j.a; u.uLev.value = j.l; u.uBase.value.fromArray(L.lo); u.uIdx.value.setScalar(j.k); u.uLo.value.fromArray(j.lo); u.uHi.value.fromArray(j.hi); S.scissor.set(0, r0, 64, r1 - r0); this.draw(this.r, this.m, S); this.rows += r1 - r0; }
  store(j) {
    const gl = this.gl, r = this.r, P = r.properties; r.setRenderTarget(null); gl.useProgram(this.pr); gl.bindVertexArray(this.vao); for (let i = 0; i < 6; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, P.get(this.S.textures[i + 1]).__webglTexture); if (gl.bindSampler) gl.bindSampler(i, null); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); gl.viewport(0, 0, NX, NY); gl.enable(gl.SCISSOR_TEST); const s = wrap(j.k, N[j.a]); if (j.a === 0) gl.scissor(s, 0, 1, NY); else if (j.a === 1) gl.scissor(0, s, NX, 1); else gl.scissor(0, 0, NX, NY);
    const put = (slot, z) => { gl.bindFramebuffer(gl.FRAMEBUFFER, this.F[j.l * (NZ + 2) + slot]); gl.uniform2i(this.uK, j.a, z); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const each = (z) => { put(z + 1, z); if (z === 0) put(NZ + 1, z); if (z === NZ - 1) put(0, z); }; if (j.a === 2) each(s); else for (let z = 0; z < NZ; z++) each(z);
    gl.bindVertexArray(null); gl.disable(gl.SCISSOR_TEST); r.resetState(); this.planes++;
  }
  // the plane that is missing most, or null
  next() { let best = null, bw = 0; for (const L of this.L) for (let a = 0; a < 3; a++) { const w = (N[a] - (L.hi[a] - L.lo[a])) / N[a] * (1 + L.i * .5); if (w <= bw || !L.d) continue; const up = L.d[a] + N[a] - L.hi[a], dn = L.lo[a] - L.d[a]; if (up <= 0 && dn <= 0 || L.hi[a] - L.lo[a] >= N[a]) continue; best = { l: L.i, a, k: up >= dn ? L.hi[a] : L.lo[a] - 1, up: up >= dn, lo: L.lo.slice(), hi: L.hi.slice() }; best.lo[a] = best.k; best.hi[a] = best.k + 1; bw = w; } return best; }
  commit(j) { const L = this.L[j.l]; if (j.up) { if (L.hi[j.a] === j.k) L.hi[j.a]++; } else if (L.lo[j.a] === j.k + 1) L.lo[j.a]--; }
  // now: finish everything before the picture is drawn. quick: the same with fewer rays, for jumps during play
  follow(p, now, quick) {
    this.u.uRays.value = now && !quick ? RAYS : FAST;
    const c = [p.x, p.y, p.z];
    for (const L of this.L) { const want = c.map((x, a) => (x - O[a]) / L.p[a] - N[a] / 2); let cut = !L.d; L.d ||= want.map(Math.round); for (let a = 0; a < 3; a++) { if (a === 1 && L.i) { L.d[1] = 0; continue; } if (Math.abs(want[a] - L.d[a]) > .75) L.d[a] = Math.round(want[a]); if (a === 1 && L.d[1] < 0) L.d[1] = 0; if (L.d[a] >= L.hi[a] - 4 || L.d[a] + N[a] <= L.lo[a] + 4) cut = true; }
      if (cut) { this.fill(L, now && !quick ? 3 : 1); this.job = null; continue; }
      // planes that the visible edge has passed are given up, so that their place can be reused
      for (let a = 0; a < 3; a++) { const e = L.p[a], lo = now ? L.d[a] : Math.min(L.d[a], Math.floor((L.e0[a] - O[a]) / e + .01)), hi = L.d[a] + N[a], h = now ? hi : Math.max(hi, Math.ceil((L.e1[a] - O[a]) / e - .01)); if (L.lo[a] < lo) L.lo[a] = lo; if (L.hi[a] > h) L.hi[a] = h; } }
    let rows = now ? 1e9 : quality.rows; if (now) this.job = null;
    while (rows > 0) { const j = this.job || (this.job = this.next()); if (!j) break; if (j.r === undefined) { j.r = 0; j.n = j.a === 1 ? NZ : NY; } const q = Math.min(rows, j.n - j.r); this.trace(j, j.r, j.r + q); j.r += q; rows -= q; if (j.r >= j.n) { this.store(j); this.commit(j); this.job = null; if (!now) break; } }
    for (const L of this.L) this.ease(L, now);
  }
  // a whole box at once, front to back, then again with the light bounced between its own walls
  fill(L, passes) { for (let a = 0; a < 3; a++) { L.lo[a] = L.d[a]; L.hi[a] = L.d[a] + N[a]; } const A = VOL.uVolA.value[L.i], B = VOL.uVolB.value[L.i]; A.set(1e9, 1e9, 1e9); B.set(-1e9, -1e9, -1e9); for (let q = 0; q < passes; q++) { for (let z = 0; z < NZ; z++) { const k = L.d[2] + z, j = { l: L.i, a: 2, k, lo: [L.lo[0], L.lo[1], k], hi: [L.hi[0], L.hi[1], k + 1] }; this.trace(j, 0, NY); this.store(j); if (z % 16 === 0) this.gl.flush(); } this.ease(L, true); } }
  // what the shaders may look at: the finished part, its edges sliding rather than jumping
  ease(L, now) { const A = VOL.uVolA.value[L.i], B = VOL.uVolB.value[L.i]; for (let a = 0; a < 3; a++) { const p = L.p[a], lo = O[a] + Math.max(L.lo[a], L.d[a]) * p, hi = O[a] + Math.min(L.hi[a], L.d[a] + N[a]) * p, s = (x, y) => { const q = y - x, m = Math.max(p * .2, Math.abs(q) * .15); return now || Math.abs(q) <= m ? y : x + Math.sign(q) * m; }; L.e0[a] = s(L.e0[a], lo); L.e1[a] = s(L.e1[a], hi); A.setComponent(a, L.e0[a] + p * .5); B.setComponent(a, L.e1[a] - p * .5); } A.y = L.lo[1] <= 0 ? -1e4 : A.y; }
}
