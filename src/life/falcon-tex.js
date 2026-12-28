import * as THREE from 'three';
import { pass, draw } from '../engine/core.js';

// ------------------------------------------------ feather vanes drawn barb by barb into a texture array
// 0 outer primary, 1 inner primary, 2 secondary, 3 rectrix, 4/5 back & covert, 6/7 breast, 8 head, 9 loose/downy, 10 scapular/tertial, 11 worn outer primary
export const NFEATH = 12;
export const FEATHER = /* glsl */`
// rachis x at base, rachis drift to tip, barb rise (leading web), barb rise (trailing web)
const vec4 FA[12]=vec4[12](vec4(-.52,-.10,.055,.085),vec4(-.40,-.06,.07,.095),vec4(-.26,-.02,.12,.14),vec4(-.12,.02,.10,.10),vec4(.02,-.03,.24,.24),vec4(-.03,.04,.26,.22),
  vec4(.0,.05,.28,.28),vec4(.03,-.05,.26,.30),vec4(.0,.0,.30,.30),vec4(.0,.08,.34,.32),vec4(-.10,-.02,.15,.16),vec4(-.52,-.12,.055,.085));
void fcoord(int L,vec2 X,out float dx,out float D,out float y0){ vec4 a=FA[L]; float xr=a.x+a.y*X.y*X.y; dx=X.x-xr; float w=dx<0.?1.+xr:1.-xr; D=abs(dx)/w; y0=X.y-(dx<0.?a.z:a.w)*D*(1.+.35*D); }
`;
const GEN = FEATHER + /* glsl */`
uniform int uL; out vec4 o;
// tip start, tip roundness, barbs, looseness | split amount, downy zone, clumps, seed
const vec4 FB[12]=vec4[12](vec4(.56,1.55,330.,.08),vec4(.74,1.9,260.,.08),vec4(.80,2.1,190.,.10),vec4(.86,2.3,230.,.10),vec4(.52,2.0,96.,.24),vec4(.56,2.1,90.,.30),
  vec4(.44,1.9,74.,.60),vec4(.48,1.8,70.,.70),vec4(.40,1.7,40.,.6),vec4(.30,1.6,60.,1.1),vec4(.62,2.0,150.,.18),vec4(.54,1.5,320.,.14));
const vec4 FC[12]=vec4[12](vec4(.35,.03,13.,1.3),vec4(.40,.05,11.,5.1),vec4(.42,.06,9.,9.7),vec4(.42,.04,11.,3.3),vec4(.35,.22,6.,2.2),vec4(.60,.24,5.,7.9),
  vec4(.55,.26,6.,4.4),vec4(.75,.28,5.,8.1),vec4(.5,.2,4.,6.6),vec4(1.,.5,6.,1.9),vec4(.45,.12,8.,5.5),vec4(1.,.04,15.,12.4));
vec4 smp(vec2 X){
  float dx,D,y0; fcoord(uL,X,dx,D,y0); vec4 b=FB[uL],c=FC[uL]; float s=c.w+(dx<0.?37.:0.); float y=X.y;
  float tp=sat((y-b.x)/(.992-b.x)); float L=pow(max(0.,1.-pow(tp,b.y)),.56); L*=smoothstep(-.015,.10+.06*c.y,y);
  // outer primaries are emarginated: the leading web steps in past the first third
  if(uL==0||uL==11){ if(dx<0.)L*=mix(1.,.70,smoothstep(.36,.52,y)); else L*=mix(1.,.86,smoothstep(.55,.70,y)); }
  float cc=y0*c.z+.8*vn1(y0*c.z*1.9+s); float id=floor(cc),fc=fract(cc),hc=h11(id*1.7+s); float hc2=h11(id*3.3+s+5.);
  float D1=D/max(L,1e-3); 
  float gap=c.x*step(.5,hc2)*.30*pow(sat((D1-.12-.5*hc)/.88),1.4); float ag=smoothstep(-.004*c.z,.012*c.z,min(fc,1.-fc)-gap*.5+.004*c.z*step(gap,.0001)*4.);
  float bb=y0*b.z+(vn1(D*5.+id*7.)-.5)*.9*b.w+.35*sin(D*9.+id*2.); float bi=floor(bb),f=fract(bb); float hb=h11(bi*.77+s);
  float len=L*(1.-.13*b.w*hc)*(1.-(.035+.13*b.w)*hb*hb); float e=1.-D/max(len,1e-3); float ridge=1.-abs(2.*f-1.);
  float down=smoothstep(c.y,c.y*.35,y0)*step(.1,c.y); float open=sat(b.w*smoothstep(.52,1.,D1)*.95+down*.75*smoothstep(.1,.6,D1)); float wd=mix(1.3,.42,open);
  float ab=smoothstep(1.-wd-.18,1.-wd+.18,ridge); float a=smoothstep(0.,.03,e)*ab*ag*step(0.,y0+.02);
  float rw=mix(.052,.010,pow(y,.8))*(uL<4?1.:uL==10?1.05:.95); float ra=smoothstep(rw*1.1,rw*.8,abs(dx))*step(y,.965); a=max(a,ra);
  float tone=.5+.26*(ridge-.5)*mix(1.,1.5,open)+.16*(hb-.5)+.20*(hc-.5)+.14*(vn1(bb*.21+s)-.5); tone=mix(tone,.62,ra);
  float sl=clamp((f-.5)*1.1+(hc-.5)*.3,-1.,1.); sl=mix(sl,0.,ra);
  float ed=sat(e); return vec4(tone,sl*.5+.5,ed,a); }
void main(){ vec4 s=vec4(0); vec2 px=1./vec2(256.,1024.); for(int i=0;i<4;i++)for(int j=0;j<4;j++){ vec2 u=vUv+(vec2(i,j)-1.5)*.25*px; s+=smp(vec2(u.x*2.-1.,u.y)); } o=s/16.; }`;
export function buildFeatherTex(renderer) {
  const t = new THREE.WebGLArrayRenderTarget(256, 1024, NFEATH, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, colorSpace: THREE.NoColorSpace });
  t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping; t.texture.anisotropy = 8;
  const m = pass(GEN, { uL: { value: 0 } }, { name: 'feathers' });
  for (let i = 0; i < NFEATH; i++) { m.uniforms.uL.value = i; draw(renderer, m, t, i); }
  renderer.setRenderTarget(null); m.dispose(); return t.texture;
}

// a twin of each material used for baking, so that main.js can start its shader early
export const early = () => [pass(GEN, { uL: { value: 0 } }, { name: 'feathers' })];
