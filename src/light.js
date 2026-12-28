import * as THREE from 'three';
import { U, pass, draw } from './core.js';
import { depthMat } from './materials.js';

// ------------------------------------------------ static sun shadow map covering the whole canyon (rendered once)
export function buildSunShadow(renderer, scene) {
  const W = 4096, H = 8192; const S = U.uSunDir.value; const half = 175, y0 = -30, y1 = 640, far = 2600;
  const t = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  t.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
  const cam = new THREE.OrthographicCamera(-half, half, (y1 - y0) / 2, -(y1 - y0) / 2, 0, far + 500); const c = new THREE.Vector3(0, (y0 + y1) / 2, -60);
  cam.position.copy(c).addScaledVector(S, far); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); depthMat.uniforms.uLVP.value.copy(VP);
  scene.overrideMaterial = depthMat; const cull = []; scene.traverse((o) => { if (o.isMesh) { cull.push([o, o.frustumCulled]); o.frustumCulled = false; } });
  renderer.setRenderTarget(t); renderer.clear(true, true, false); renderer.render(scene, cam); scene.overrideMaterial = null; cull.forEach(([o, f]) => (o.frustumCulled = f)); renderer.setRenderTarget(null);
  U.uShadowMap.value = t.depthTexture; U.uShadowMat.value.copy(new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)).multiply(VP);
  const range = far + 500; U.uShadowInfo.value.set(1 / (2 * half), 1 / (y1 - y0), .35 / range, range);
  return t;
}

// ------------------------------------------------ irradiance volume: ambient cube per voxel, sky + sun bounce + street glow, 2 bounces
export function buildVolume(renderer, emitters) {
  const NX = 40, NY = 112, NZ = 96; U.uVolMin.value.set(-80, 0, -470); U.uVolSize.value.set(160, 720, 620);
  const mk = () => new THREE.WebGL3DRenderTarget(NX, NY, NZ * 6, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const A = mk(), B = mk(); const E = emitters.slice(0, 24); const ep = Array.from({ length: 24 }, (_, i) => E[i] ? new THREE.Vector4(...E[i].p, E[i].r) : new THREE.Vector4(0, -1e4, 0, 1)), ec = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(...(E[i] ? E[i].c : [0, 0, 0])));
  const u = { uSlice: { value: 0 }, uDir: { value: 0 }, uN: { value: new THREE.Vector3(NX, NY, NZ) }, uEP: { value: ep }, uEC: { value: ec }, uBounce: { value: 0 } };
  const m = pass(/* glsl */`uniform float uSlice; uniform int uDir; uniform vec3 uN; uniform vec4 uEP[24]; uniform vec3 uEC[24]; uniform float uBounce; out vec4 o;
  void main(){ vec3 q=vec3(gl_FragCoord.xy,uSlice+.5)/uN; vec3 p=uVolMin+q*uVolSize; float inside=0.;
    for(int i=0;i<uBoxN;i++){vec3 a=uBoxMin[i].xyz-.2,b=uBoxMax[i].xyz+.2; if(all(greaterThan(p,a))&&all(lessThan(p,b)))inside=1.;}
    if(inside>.5){o=vec4(0);return;}
    vec3 N=uDir==0?vec3(1,0,0):uDir==1?vec3(-1,0,0):uDir==2?vec3(0,1,0):uDir==3?vec3(0,-1,0):uDir==4?vec3(0,0,1):vec3(0,0,-1);
    vec3 T=abs(N.y)>.5?vec3(1,0,0):vec3(0,1,0),Bn=cross(N,T); vec3 acc=vec3(0); const int K=72; float rot=h13(p)*6.283;
    for(int k=0;k<K;k++){ float r=sqrt((float(k)+.5)/float(K)),a=float(k)*2.39996+rot; vec3 d=normalize(T*r*cos(a)+Bn*r*sin(a)+N*sqrt(max(0.,1.-r*r)));
      float t=1e5; int id=traceBoxes(p,d,t); float tg=d.y<-1e-4?-p.y/d.y:1e6; vec3 L;
      if(id>=0&&t<tg){ vec3 h=p+d*t,n=boxNormal(h,id); float gl=uBoxMin[id].w<.5?1.:0.; vec3 alb=n.y>.5?vec3(.1):mix(vec3(.40,.34,.27),vec3(.07,.08,.085),gl); vec3 irr=uSunCol*max(dot(n,uSunDir),0.)*sunVis1(h+n*.6); if(uBounce>.5)irr+=volIrr(h+n*2.5,n);
        L=alb*irr/PI; if(n.y<.5)L+=vec3(1.,.66,.36)*.055; // lit offices
        if(gl>.5){vec3 r2=reflect(d,n);L+=.22*sky(normalize(vec3(r2.x,abs(r2.y)+.05,r2.z)),6.)*smoothstep(20.,240.,h.y);} }
      else if(tg<1e5){ vec3 h=p+d*tg; vec3 irr=uSunCol*uSunDir.y*sunVis1(h+vec3(0,.5,0)); if(uBounce>.5)irr+=volIrr(h+vec3(0,2.5,0),vec3(0,1,0)); L=vec3(.055)*irr/PI*2.+vec3(.040,.022,.011)*step(abs(h.x),14.); }
      else L=sky(d,5.5); acc+=L; }
    vec3 I=acc/float(K)*PI;
    for(int i=0;i<24;i++){ vec3 l=uEP[i].xyz-p; float d2=dot(l,l)+uEP[i].w*uEP[i].w; float c=max(dot(normalize(l),N),0.)*.8+.12; I+=uEC[i]*c*uEP[i].w*uEP[i].w/d2*exp(-d2*.0004); }
    o=vec4(I,1);} `, u, { light: true, name: 'volbake' });
  const bake = (dst, src) => { U.uVol.value = src ? src.texture : null; u.uBounce.value = src ? 1 : 0; for (let d = 0; d < 6; d++) for (let z = 0; z < NZ; z++) { u.uDir.value = d; u.uSlice.value = z; draw(renderer, m, dst, d * NZ + z); if (z % 24 === 0) renderer.getContext().flush(); } };
  bake(A, null); bake(B, A); bake(A, B); B.dispose(); m.dispose(); renderer.setRenderTarget(null); U.uVol.value = A.texture; U.uVolOn.value = 1; return A;
}
