import * as THREE from 'three';
import { pass, draw, rt } from '../engine/core.js';

// Bakes everything the steam needs once at load:
//  noise : tileable 3D noise (gradient fbm, billow, fine billow, fine fbm)
//  A, B  : a flipbook atlas of ray-marched steam puffs. Every tile stores how much light reaches the visible part of
//          the puff from the six axis directions (A = right, up, front | B = left, down, back) and its coverage.
//          Rows run through VARIANTS different puffs, each ageing from a tight cauliflower head to torn wisps over FRAMES tiles.
export const TILES = 8, FRAMES = 16, VARIANTS = 4, TILE = 256;

const NOISE = /* glsl */`
vec3 gh(vec3 i,float p){return h33(mod(i,p)+p*3.17)*2.-1.;}
float gn(vec3 x,float p){vec3 i=floor(x),f=fract(x);vec3 u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(dot(gh(i,p),f),dot(gh(i+vec3(1,0,0),p),f-vec3(1,0,0)),u.x),mix(dot(gh(i+vec3(0,1,0),p),f-vec3(0,1,0)),dot(gh(i+vec3(1,1,0),p),f-vec3(1,1,0)),u.x),u.y),
 mix(mix(dot(gh(i+vec3(0,0,1),p),f-vec3(0,0,1)),dot(gh(i+vec3(1,0,1),p),f-vec3(1,0,1)),u.x),mix(dot(gh(i+vec3(0,1,1),p),f-vec3(0,1,1)),dot(gh(i+vec3(1,1,1),p),f-vec3(1,1,1)),u.x),u.y),u.z);}
float wn(vec3 x,float p){vec3 i=floor(x),f=fract(x);float d=9.;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 g=vec3(a,b,c);vec3 o=h33(mod(i+g,p)+p*1.71)+g-f;d=min(d,dot(o,o));}return 1.-min(sqrt(d),1.);}
float gf(vec3 q,float p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*gn(q*p,p);p*=2.;a*=.5;}return sat(s*1.05+.5);}
float wf(vec3 q,float p){return wn(q*p,p)*.625+wn(q*p*2.,p*2.)*.25+wn(q*p*4.,p*4.)*.125;}
`;

const PUFF = /* glsl */`
uniform sampler3D tN; uniform float uSlice,uF; uniform vec3 uSeed; out vec4 o;
vec4 N(vec3 p){return textureLod(tN,p,0.);}
void main(){ vec3 p=vec3(vUv,uSlice)*2.-1.; float f=uF; vec3 s=uSeed;
  // the puff turns itself inside out as it ages: noise domains slide against each other
  vec3 e1=vec3(.03,-.16,.05)*f*2.2, e2=vec3(-.09,.12,-.10)*f*2.4;
  vec3 w=vec3(N(p*.17+s+e1).r,N(p.yzx*.17+s.zxy+e1.yzx).r,N(p.zxy*.17+s.yzx+e1).r)-.5;
  vec3 q=p+w*mix(.85,1.75,f); vec3 w2=vec3(N(q*.42+s.yxz+e2).r,N(q.zxy*.42+s+e2).r,N(q.yzx*.42+s.zyx+e2).r)-.5; q+=w2*mix(.22,.70,f);
  float r=length(q*vec3(1.,1.06,1.)); 
  float bil=N(q*.30+s+e2).g, bil2=N(q*.62+s.zxy-e1).b, n=N(q*.36+s.yzx+e1).r, fi=N(q*.95+s+e2*1.5).a;
  float d=mix(.62,.50,f)-r; d+=(bil-.46)*mix(1.05,.55,f)+(bil2-.42)*mix(.46,.30,f)+(n-.5)*mix(.55,1.7,f)+(fi-.5)*mix(.18,.62,f);
  float c=smoothstep(.0,mix(.30,.62,f),d); c*=c*.35+.65; float R=length(p); c*=smoothstep(.97,.70,R);
  o=vec4(c,0,0,1); }`;

const MARCH = /* glsl */`
uniform sampler3D tV; uniform float uK; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
float D(vec3 p){return textureLod(tV,p*.5+.5,0.).r;}
float od(vec3 p,vec3 l,float j){float s=0.;float t=.02;for(int i=0;i<9;i++){float dt=.028*pow(1.42,float(i));s+=D(p+l*(t+dt*(.5)))*dt;t+=dt;}return s;}
float tr(float x){return .62*exp(-x)+.26*exp(-x*.33)+.12*exp(-x*.09);}
void main(){ vec2 q=vUv*2.-1.; float j=h12(gl_FragCoord.xy); const int NS=84; float dt=2./float(NS); float T=1.,W=0.; vec3 a=vec3(0),b=vec3(0); 
  for(int i=0;i<NS;i++){ vec3 p=vec3(q,1.-(float(i)+j)*dt); float d=D(p); if(d<.004)continue; float s=1.-exp(-d*uK*dt); float w=T*s; 
    a+=w*vec3(tr(od(p,vec3(1,0,0),j)*uK),tr(od(p,vec3(0,1,0),j)*uK),tr(od(p,vec3(0,0,1),j)*uK)); b+=w*vec3(tr(od(p,vec3(-1,0,0),j)*uK),tr(od(p,vec3(0,-1,0),j)*uK),tr(od(p,vec3(0,0,-1),j)*uK)); W+=w; T*=1.-s; if(T<.003)break; }
  float al=1.-T; vec3 fa=W>1e-4?a/W:vec3(.95),fb=W>1e-4?b/W:vec3(.95); oA=vec4(fa,al); oB=vec4(fb,al); }`;

const noiseMat = (u) => pass(NOISE + `uniform float uZ; out vec4 o; void main(){ vec3 q=vec3(vUv,uZ); o=vec4(gf(q,4.,4),wf(q,4.),wf(q,8.),gf(q,12.,3)); }`, u, { name: 'steam-noise' });
// twins that main.js uses to start the shaders early
export const early = () => [noiseMat({}), pass(PUFF, {}, { name: 'steam-puff' }), pass(MARCH, {}, { name: 'steam-march' })];
export function bakeSteam(renderer) {
  const S = 64, noise = new THREE.WebGL3DRenderTarget(S, S, S, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: true });
  noise.texture.wrapR = THREE.RepeatWrapping; noise.texture.colorSpace = THREE.NoColorSpace;
  const nm = noiseMat({ uZ: { value: 0 } });
  for (let z = 0; z < S; z++) { noise.texture.generateMipmaps = z === S - 1; nm.uniforms.uZ.value = (z + .5) / S; draw(renderer, nm, noise, z); } nm.dispose();

  const V = 72, vol = new THREE.WebGL3DRenderTarget(V, V, V, { type: THREE.UnsignedByteType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const atlas = rt(TILES * TILE, TILES * TILE, { count: 2, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const pm = pass(PUFF, { tN: { value: noise.texture }, uSlice: { value: 0 }, uF: { value: 0 }, uSeed: { value: new THREE.Vector3() } }, { name: 'steam-puff' });
  const mm = pass(MARCH, { tV: { value: vol.texture }, uK: { value: 6.5 } }, { name: 'steam-march' });
  const n = TILES * TILES; for (let i = 0; i < n; i++) { const v = Math.floor(i / FRAMES), f = (i % FRAMES) / (FRAMES - 1); pm.uniforms.uF.value = f; pm.uniforms.uSeed.value.set(.137 + v * .271, .613 + v * .417, .291 + v * .173);
    for (let z = 0; z < V; z++) { pm.uniforms.uSlice.value = (z + .5) / V; draw(renderer, pm, vol, z); }
    mm.uniforms.uK.value = 7.5 - 3.6 * f; const x = (i % TILES) * TILE, y = Math.floor(i / TILES) * TILE; atlas.viewport.set(x, y, TILE, TILE); atlas.scissor.set(x, y, TILE, TILE); atlas.scissorTest = true; for (const t of atlas.textures) t.generateMipmaps = i === n - 1; draw(renderer, mm, atlas); if (i % 4 === 3) renderer.getContext().flush(); }
  atlas.scissorTest = false; atlas.viewport.set(0, 0, atlas.width, atlas.height); vol.dispose(); pm.dispose(); mm.dispose(); renderer.setRenderTarget(null);
  return { noise: noise.texture, A: atlas.textures[0], B: atlas.textures[1] };
}
