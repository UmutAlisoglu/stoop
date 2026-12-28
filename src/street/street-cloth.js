import * as THREE from 'three';
import { pass, draw } from '../engine/core.js';

// Creases of worn cloth, painted once as single strokes: where a sleeve bends, where a trouser leg breaks over the shoe, where a coat
// hangs from the shoulders. Every stroke is a ridge or a sharp valley with a soft end, so they read as folds and not as noise.
// layers: 0 long coat, 1 sleeve and trouser leg, 2 short jacket, 3 one quilted chamber. x runs around the body and repeats, y from hem to top.
// rg slope around and along (0.5 is flat), b light that still reaches the surface, a wear
export const FOLD = 1.7, LAYERS = 4;
const FS = /* glsl */`
uniform int uL,uN; out vec4 o;
void main(){ vec2 q=vUv; float h=0.,occ=0.,A=uL==0?.95:uL==1?1.85:uL==2?.62:.075;
  for(int i=0;i<uN;i++){ float fi=float(i)+float(uL)*131.; vec3 a=h31(fi*1.37+2.),b=h31(fi*2.11+71.),c=h31(fi*3.71+19.); float u0=a.y,v0,th,l,w,k,m=1.; float s=b.z<.5?-1.:1.;
    if(uL==1){ if(a.x<.44){ v0=.46+(b.x+b.y-1.)*.15; th=(c.z-.5)*1.25; l=.12+.22*c.x; w=.020+.030*c.y; k=1.; } else if(a.x<.70){ v0=.015+.17*b.x*b.x; th=(c.z-.5)*.75; l=.14+.24*c.x; w=.018+.024*c.y; k=.95; } else { v0=b.x; th=s*(.95+.5*b.y); l=.22+.40*c.x; w=.028+.040*c.y; k=.55; } }
    else if(uL==3){ v0=b.x<.5?.05:.95; v0+=(b.y-.5)*.2; th=1.5708+(c.z-.5)*1.1; l=.012+.030*c.x; w=.0040+.0075*c.y; k=.55; m=smoothstep(.10,.75,abs(q.y-.5)*2.); }
    else { bool cut=uL==2; if(a.x<(cut?.50:.42)){ if(cut){ v0=.04+.30*b.x; th=(c.z-.5)*.9; l=.07+.16*c.x; w=.011+.018*c.y; k=1.; } else { v0=.06+.30*b.x; th=1.5708+(c.z-.5)*.30; l=.26+.40*c.x; w=.020+.034*c.y; k=1.05; m=smoothstep(.72,.22,q.y); } }
      else if(a.x<.80){ u0=(a.y<.5?.25:.75)+(b.y-.5)*.24; v0=(cut?.60:.70)+.24*b.x; th=s*(.45+.75*c.z); l=.09+.16*c.x; w=.010+.018*c.y; k=.9; }
      else if(a.x<.90){ v0=(cut?.32:.50)+.14*(b.x-.5); th=(c.z-.5)*.6; l=.06+.14*c.x; w=.009+.014*c.y; k=.8; } else { v0=.35+.5*b.x; th=1.5708+(c.z-.5)*.8; l=.12+.22*c.x; w=.020+.026*c.y; k=.6; } }
    float dv=q.y-v0; if(uL==3)dv=fract(dv+.5)-.5; vec2 d=vec2(fract(q.x-u0+.5)-.5,dv*A); float cs=cos(th),sn=sin(th); vec2 e=vec2(d.x*cs+d.y*sn,d.y*cs-d.x*sn); e.y+=(b.y-.5)*1.6*e.x*e.x/max(l,.05); float t=e.x/l; if(abs(t)>1.)continue; float al=1.-t*t; al*=al*k*m; w*=.55+.45*(1.-t*t);
    float r=e.y/w; if(c.x*7.-floor(c.x*7.)<.36){ r/=.62; h-=al*w*.72*exp(-r*r); occ+=al*.95*exp(-r*r*.8); } else { r*=r>0.?1.35:.85; h+=al*w*exp(-r*r); r=abs(r)-1.45; occ+=al*.42*exp(-r*r*3.); } }
  vec2 g=vec2(dFdx(h),dFdy(h)/A)*512.; g=g/(1.+.25*length(g))/${FOLD.toFixed(2)}; o=vec4(sat(g*.5+.5),exp(-occ*.95),sat(.5+h*9.)); }`;

export const uFold = { value: null };
let ready = null;
// started with all other shaders, painted when the first picture is prepared
export function weave(renderer) { const m = pass(FS, { uL: { value: 0 }, uN: { value: 60 } }, { name: 'folds' }), s = new THREE.Scene(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q);
  const t = new THREE.WebGLArrayRenderTarget(512, 512, LAYERS, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: true, anisotropy: 8, colorSpace: THREE.NoColorSpace }); uFold.value = t.texture;
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(t, 0); renderer.compileAsync(s, new THREE.Camera()).catch(() => {}); renderer.setRenderTarget(old);
  ready = () => { ready = null; const r = renderer.getRenderTarget(); for (let i = 0; i < LAYERS; i++) { m.uniforms.uL.value = i; m.uniforms.uN.value = [64, 58, 72, 150][i]; t.texture.generateMipmaps = i === LAYERS - 1; draw(renderer, m, t, i); } renderer.setRenderTarget(r); m.dispose(); }; }
export const woven = () => { if (ready) ready(); };
