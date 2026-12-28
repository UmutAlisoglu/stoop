import * as THREE from 'three';
import { U, pass, draw, rt } from './core.js';

// Physically based sunset sky baked once into an HDR equirect map: single scattering + ozone + a multiple
// scattering term, with a raymarched altocumulus deck and high cirrus lit from below by the low sun.
export const SUN_ELEV = 3.6 * Math.PI / 180, SUN_AZ = 0.55 * Math.PI / 180;

const FS = /* glsl */`
out vec4 o; uniform vec3 uS; uniform float uE;
const float Re=6371e3,Ra=6451e3; const vec3 bR=vec3(5.802e-6,13.558e-6,33.1e-6); const float bM=9.5e-6; const vec3 bO=vec3(.65e-6,1.881e-6,.085e-6);
vec2 rsi(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8e3),exp(-h/1200.),max(0.,1.-abs(h-25e3)/15e3));}
vec3 ext(vec3 d){return bR*d.x+vec3(bM*1.1)*d.y+bO*d.z;}
vec3 trans(vec3 p,vec3 d){float t=rsi(p,d,Ra).y;vec3 s=vec3(0);float dt=t/14.;for(int i=0;i<14;i++){vec3 q=p+d*dt*(float(i)+.5);s+=ext(dens(max(length(q)-Re,0.)))*dt;}
  float g=dot(normalize(p),d); float horizon=-sqrt(max(0.,1.-pow(Re/length(p),2.))); return exp(-s)*smoothstep(horizon-.018,horizon+.008,g);}
vec3 atmo(vec3 ro,vec3 rd,float tmax,out vec3 T){
  vec2 g=rsi(ro,rd,Re);float t=rsi(ro,rd,Ra).y;if(g.x>0.)t=min(t,g.x);t=min(t,tmax);
  float mu=dot(rd,uS); float pR=3./(16.*PI)*(1.+mu*mu); float gg=.80; float pM=3./(8.*PI)*((1.-gg*gg)*(1.+mu*mu))/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));
  vec3 L=vec3(0);T=vec3(1);float p=0.;const int N=48;
  for(int i=0;i<N;i++){float a=float(i+1)/float(N);float x=t*a*a;float dt=x-p;vec3 q=ro+rd*(p+dt*.5);p=x;vec3 d=dens(max(length(q)-Re,0.));vec3 e=ext(d);
    vec3 sT=trans(q,uS); vec3 up=normalize(q); 
    vec3 ms=(bR*d.x+bM*d.y)*mix(vec3(.026,.041,.076),vec3(.078,.036,.020),exp(-max(length(q)-Re,0.)/2100.)*(.35+.65*sat(.55+.6*mu)))*smoothstep(-.12,.15,dot(up,uS)+.06);
    vec3 S=(bR*d.x*pR+bM*d.y*pM)*sT+ms; vec3 st=exp(-e*dt); L+=T*S*(1.-st)/max(e,1e-9); T*=st;}
  return L*uE;}
float cfbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn3(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.52;}return s;}
float deck(vec3 q,float base,float thick){ // broken altocumulus: small wind-combed cells in a few loose banks
  float h=(q.y-base)/thick; if(h<0.||h>1.)return 0.;
  vec2 p=q.xz/1000.; p=mat2(.92,.39,-.39,.92)*p; p+=(vec2(vn2(p*.35),vn2(p*.35+7.))-.5)*1.1;
  float bank=smoothstep(.50,.74,vn2(p*.085+vec2(2.3,5.1))*.72+vn2(p*.21+4.)*.36);
  if(bank<=0.)return 0.;
  float n=cfbm(vec3(p.x*1.15,h*.5,p.y*2.1)); float prof=smoothstep(0.,.22,h)*smoothstep(1.,.35,h);
  return sat((n-.80+bank*.33)*5.)*prof;}
void main(){
  float th=vUv.y*PI,ph=(vUv.x-.5)*2.*PI; vec3 rd=vec3(sin(th)*sin(ph),cos(th),-sin(th)*cos(ph));
  vec3 ro=vec3(0,Re+350.,0); vec3 vd=rd; bool below=rd.y<-.004; if(below)vd=normalize(vec3(rd.x,.0035,rd.z)); 
  vec3 T; vec3 c=atmo(ro,vd,1e9,T);
  // clouds
  if(vd.y>.004){
    float mu=dot(vd,uS); float ph1=mix(.25,1.,.5)*.08+.9*(1.-.7*.7)/(4.*PI*pow(1.+.49-1.4*mu,1.5))+.25*(1.-.36)/(4.*PI*pow(1.+.36+1.2*mu*-1.,1.5));
    // cirrus veil
    {float H=9200.;float t=H/(vd.y+.02);vec2 p=vd.xz*t/9000.; p=mat2(.94,.34,-.34,.94)*p; float w=vn2(p*.7)*.5; 
     float s=fbm2(vec2(p.x*.55+w,p.y*3.1+w*2.))*.65+fbm2(vec2(p.x*2.2+w*3.,p.y*9.))*.35; float cv=smoothstep(.50,.95,s)*smoothstep(.38,.80,vn2(p*.33+8.)); 
     vec3 lc=trans(vec3(0,Re+9200.,0),uS)*uE*vec3(1.,.70,.52); vec3 cc=lc*ph1*.62+c*.45; float a=cv*.42*exp(-t/2.6e5); c=mix(c,cc,a);}
    float B=4300.,TH=520.; float t0=B/(vd.y+.012),t1=(B+TH)/(vd.y+.012);
    if(t0<2.2e5){const int N=40;float dt=(t1-t0)/float(N);float Tr=1.;vec3 L=vec3(0);vec3 base=trans(vec3(0,Re+B+200.,0),uS)*uE*vec3(1.,.60,.40); vec3 amb=vec3(.085,.10,.15)*.55*uE*.12;
      float jit=h12(vUv*4096.);
      for(int i=0;i<N;i++){float t=t0+dt*(float(i)+jit);vec3 q=vec3(0)+vd*t;q.y=B+TH*(float(i)+jit)/float(N);float d=deck(q,B,TH);if(d>.003){
        float s=0.;vec3 ld=normalize(vec3(uS.x,.0,uS.z)); for(int j=1;j<=5;j++)s+=deck(q+ld*float(j)*float(j)*26.-vec3(0,float(j)*22.,0),B,TH)*float(j)*13.;
        float e=d*.011; float be=exp(-s*.012)*.8+exp(-s*.0022)*.28; vec3 S=base*be*(ph1*.95+.022)+amb*.8; float st=exp(-e*min(dt,70.)); L+=Tr*S*(1.-st);Tr*=st;if(Tr<.02)break;}}
      float hz=exp(-t0/7.5e4); c=mix(c,c*Tr+L,hz);}
  }
  { float w=exp(-max(rd.y,0.)*6.5)*smoothstep(-.7,1.,dot(vd,uS)); c*=mix(vec3(1),vec3(1.06,.74,.46),w*.85); }
  if(below){float k=smoothstep(-.004,-.35,rd.y); c=mix(c,vec3(.055,.06,.075),k);}
  o=vec4(min(c,vec3(160.)),1);
}`;

export function buildSky(renderer) {
  const S = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_ELEV), Math.sin(SUN_ELEV), -Math.cos(SUN_AZ) * Math.cos(SUN_ELEV));
  U.uSunDir.value.copy(S);
  const E = 26;
  // sun colour at ~300 m through the same atmosphere model
  const Re = 6371e3, Ra = 6451e3; let sum = [0, 0, 0]; const p = [0, Re + 300]; const d = [Math.cos(SUN_ELEV), Math.sin(SUN_ELEV)];
  const b = p[0] * d[0] + p[1] * d[1], c = p[1] * p[1] - Ra * Ra, T = -b + Math.sqrt(b * b - c); const N = 400;
  for (let i = 0; i < N; i++) { const t = T * (i + .5) / N; const h = Math.max(0, Math.hypot(p[0] + d[0] * t, p[1] + d[1] * t) - Re); const r = Math.exp(-h / 8e3), m = Math.exp(-h / 1200), o = Math.max(0, 1 - Math.abs(h - 25e3) / 15e3);
    const bR = [5.802e-6, 13.558e-6, 33.1e-6], bO = [.65e-6, 1.881e-6, .085e-6]; for (let k = 0; k < 3; k++) sum[k] += (bR[k] * r + 9.5e-6 * 1.1 * m + bO[k] * o) * T / N; }
  const col = sum.map((s) => Math.exp(-s) * E); U.uSunCol.value.setRGB(col[0] * 1.15, col[1] * 1.12, col[2] * 1.6);
  const tex = rt(4096, 2048, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping });
  const m = pass(FS, { uS: { value: S }, uE: { value: E } }, { name: 'skybake' });
  // bake in strips so a single draw never stalls the driver
  renderer.autoClear = false; const strips = 16;
  for (let i = 0; i < strips; i++) { tex.scissorTest = true; tex.scissor.set(0, i * 128, 4096, 128); tex.texture.generateMipmaps = i === strips - 1; draw(renderer, m, tex); renderer.getContext().flush(); }
  tex.scissorTest = false; m.dispose();
  U.uSky.value = tex.texture;
  return tex;
}

// a twin of each material used for baking, so that main.js can start its shader early
export const early = () => [pass(FS, { uS: { value: null }, uE: { value: 0 } }, { name: 'skybake' })];
