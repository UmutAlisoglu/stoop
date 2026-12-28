import * as THREE from 'three';
import { U, pass, draw, rt, COMMON } from '../engine/core.js';
import { kitModules } from './kit.js';

// Photographs every facade module straight on, with its neighbours, into three texture arrays that the flat walls ray-march:
//   A = colour (sqrt of half) + height      B = normal.xy, roughness, baked AO      C = masonry mask, metal, glass, accent colour
// and writes the module sizes and pane rectangles into a small float texture, one row per module:
//   0 = W, H, panes, curtain wall?   1 = lowest and highest point, ground floor?, share of vision glass   2 = rib half width, height, spacing   3.. = pane x, y, w, h   11.. = pane z, kind, bays
export const ZLO = -.55, ZSPAN = 1.75, KSIZE = 256, INFO_W = 19;
export const KU = { uKA: { value: null }, uKB: { value: null }, uKC: { value: null }, uKI: { value: null }, uKV: { value: null }, uKit: { value: new THREE.Vector4(0, 0, 0, 0) }, uPix: { value: .001 } };
/* A bay stands there as real geometry when it is close enough and seen squarely enough for its uprights to be some pixels apart. Everywhere else the flat
   wall draws it, which knows how to average what is finer than a pixel. Both sides ask the same question, so exactly one of them draws the bay.
   c: middle of the bay, N outwards, gap: distance between uprights, id: bay and storey. uKit: range of storeys and of ground floors; uPix: angle of one pixel */
export const REAL = `uniform vec4 uKit; uniform float uPix;
bool realBay(vec3 c,vec3 N,float gap,bool base,vec2 id,float seed,float k){ k*=.86+.12*h12(id+floor(seed*991.)); vec3 v=uCam-c; float d=length(v); return d<(base?uKit.y:uKit.x)*k&&d*d*uPix*3.4<max(dot(v,N),0.)*gap*k; }
`;

const VS = `in vec4 aM; in vec3 color; in vec4 aP; out vec3 vN,vC; out float vZ; flat out vec4 vM; uniform vec2 uWH; uniform float uGlass;
void main(){ vec4 p=instanceMatrix*vec4(position,1.); vN=normal; vC=uGlass>.5?vec3(0):color; vM=uGlass>.5?vec4(0,0,1,1):aM; vZ=p.z; gl_Position=vec4(p.xy/uWH*2.-1.,-p.z*.4,1.); }`;
const FS = `uniform float uGlass; uniform sampler2DArray uTexA,uTexB; in vec3 vN,vC; in float vZ; flat in vec4 vM; layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
void main(){ bool P=vM.x<-.5&&uGlass<.5,ac=vC.r<0.; float l=max(vM.x,0.); vec3 t=textureLod(uTexA,vec3(.5,.5,l),9.).rgb; float r=textureLod(uTexB,vec3(.5,.5,l),9.).z; vec3 k=ac?vec3(vC.g):vC; vec3 alb=P||ac?k*.35:k*t*t; if(uGlass>.5)alb=vec3(0);
  a=vec4(sqrt(sat(alb*.5)),sat((vZ-(${ZLO}))/${ZSPAN.toFixed(3)})); b=vec4(normalize(vN).xy*.5+.5,P?vM.z*.5:sat(r*vM.z),vM.w); c=vec4(P?1.:0.,vM.y,uGlass,ac?1.:0.); }`;

const copyMat = (u) => pass(`uniform sampler2D t; out vec4 o; void main(){ vec2 p=1./vec2(textureSize(t,0)); o=.25*(texture(t,vUv+p*vec2(1,1))+texture(t,vUv+p*vec2(-1,1))+texture(t,vUv+p*vec2(1,-1))+texture(t,vUv+p*vec2(-1,-1))); }`, u, { name: 'kitcopy' });
const seeMat = (u) => pass(`uniform sampler2DArray uKA,uKC; uniform vec4 uK; uniform float uL; uniform vec2 uM; out vec4 o; void main(){ vec2 s=min((gl_FragCoord.xy-.5)/15.,vec2(.965)); s=s/(1.-s); float g=0.,g0=0.,side=0.,lit=0.; for(int k=0;k<144;k++){ vec2 q=(vec2(mod(float(k),12.),floor(float(k)/12.))+.5)/12.; g0+=textureLod(uKC,vec3(q,uL),1.).b; float dz=(uK.w-uK.z)/56.; vec3 p=vec3(q*uK.xy,uK.w); float gl=0.; for(int i=0;i<57;i++){ float r=textureLod(uKA,vec3(p.xy/uK.xy,uL),0.).a*${ZSPAN.toFixed(3)}+(${ZLO}); if(p.z<=r+.004){ gl=textureLod(uKC,vec3(p.xy/uK.xy,uL),0.).b; if(p.z<r-1.4*dz){ side+=1.; gl=0.; if(p.z>uM.x&&s.x>s.y*.5)lit+=1.; } break; } p+=vec3(s*dz,-dz); } g+=gl; } o=vec4(g0>.5?min(g/g0,1.):1.,side/144.,lit/144.,1.); }`, u, { name: 'kitsee' });
export const early = () => [copyMat({}), seeMat({})];
export function bakeKit(renderer) {
  const M = kitModules(), n = M.length, S = KSIZE, big = S * 4;
  const arr = (an) => new THREE.WebGLArrayRenderTarget(S, S, n, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: an, colorSpace: THREE.NoColorSpace });
  const T = [arr(8), arr(4), arr(8)], G = rt(big, big, { count: 3, type: THREE.UnsignedByteType, depthBuffer: true });
  const u = { uWH: { value: new THREE.Vector2() }, uGlass: { value: 0 }, uTexA: U.uTexA, uTexB: U.uTexB };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: COMMON + FS, uniforms: u, name: 'kitbake' });
  const scene = new THREE.Scene(), cam = new THREE.Camera(), info = new Float32Array(INFO_W * n * 4);
  const cu = { t: { value: null } }, copy = copyMat(cu);
  const inst = (geo) => { const m = new THREE.InstancedMesh(geo, mat, 9), q = new THREE.Matrix4(); m.frustumCulled = false; m.userData.q = q; scene.add(m); return m; };
  M.forEach((k, i) => {
    const place = (m) => { for (let a = 0; a < 9; a++) m.setMatrixAt(a, m.userData.q.makeTranslation((a % 3 - 1) * k.W, (Math.floor(a / 3) - 1) * k.H, 0)); return m; };
    const solid = place(inst(k.geo)), glass = k.pg ? place(inst(k.pg)) : null; u.uWH.value.set(k.W, k.H);
    renderer.setRenderTarget(G); renderer.setClearColor(0, 0); renderer.clear(true, true, false);
    u.uGlass.value = 0; if (glass) glass.visible = false; mat.uniformsNeedUpdate = true; renderer.render(scene, cam);
    if (glass) { u.uGlass.value = 1; solid.visible = false; glass.visible = true; mat.uniformsNeedUpdate = true; renderer.render(scene, cam); }
    for (let t = 0; t < 3; t++) { T[t].texture.generateMipmaps = i === n - 1; cu.t.value = G.textures[t]; draw(renderer, copy, T[t], i); }
    scene.clear(); solid.dispose(); glass?.dispose();
    const o = i * INFO_W * 4; info.set([k.W, k.H, k.panes.length, k.glass], o); info.set([k.lo, k.hi, k.base, k.vision], o + 4); info.set([...k.rib, 0], o + 8); k.panes.forEach(([x0, y0, x1, y1, z, kind, bays], j) => { info.set([x0, y0, x1 - x0, y1 - y0], o + (3 + j) * 4); info.set([z, kind, bays, 0], o + (11 + j) * 4); });
  });
  // How much glass is left to see from the side: piers, ribs and reveals cover the panes. x, y = slope of the view across and up (s / (1 + s)), measured once by marching the relief
  const V = new THREE.WebGLArrayRenderTarget(16, 16, n, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
  const vu = { uKA: { value: T[0].texture }, uKC: { value: T[2].texture }, uK: { value: new THREE.Vector4() }, uL: { value: 0 }, uM: { value: new THREE.Vector2() } }, see = seeMat(vu);
  M.forEach((k, i) => { vu.uK.value.set(k.W, k.H, k.lo, k.hi); vu.uL.value = i; vu.uM.value.set(k.rib[1] - .012 - k.rib[2] * .0096, 0); draw(renderer, see, V, i); }); see.dispose(); KU.uKV.value = V.texture;
  const tex = new THREE.DataTexture(info, INFO_W, n, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  renderer.setRenderTarget(null); G.dispose(); mat.dispose(); copy.dispose();
  KU.uKA.value = T[0].texture; KU.uKB.value = T[1].texture; KU.uKC.value = T[2].texture; KU.uKI.value = tex;
}
