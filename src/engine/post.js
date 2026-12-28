import * as THREE from 'three';
import { hide, show } from './cull.js';
import { U, pass, draw, rt } from './core.js';

const RECON = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uIPV; uniform vec2 uNF;
vec3 wpos(vec2 uv,float d){vec4 p=uIPV*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}
float lin(float d){float z=d*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
`;
// ------------------------------------------------------------------ screen space reflections + ambient occlusion
const SSR = RECON + /* glsl */`
uniform sampler2D tCol,tNrm,tFb,tVel; uniform mat4 uPV; uniform vec2 uRes; out vec4 o;
void main(){
  vec4 c=textureLod(tCol,vUv,0.); float d=textureLod(tDepth,vUv,0.).r; if(d>=1.){o=c;return;} vec4 g=textureLod(tNrm,vUv,0.); vec3 n=octD(g.xy),p=wpos(vUv,d); vec3 v=normalize(p-uCam); float z=lin(d); vec3 fb=textureLod(tFb,vUv,0.).rgb; float flag=textureLod(tVel,vUv,0.).z;
  vec2 px=gl_FragCoord.xy; float j=ign(px+5.588238*uFrame),j2=ign(px.yx+17.+3.1777*uFrame);
  // AO
  { float R=flag>.5?.028:clamp(z*.045,.05,2.6); float sr=min(R/z*uRes.y*.75,uRes.y*.09); float a=0.; for(int i=0;i<9;i++){float r=sqrt((float(i)+j)/9.),t=float(i)*2.39996+j2*6.283; vec2 uv=vUv+vec2(cos(t),sin(t))*r*sr/uRes; vec3 q=wpos(uv,textureLod(tDepth,uv,0.).r)-p; float l2=dot(q,q); a+=max(0.,dot(q,n)-.004*z-.02*R)/(l2+.02*R*R)*smoothstep(R*R*2.2,0.,l2);} 
    float ao=max(0.,1.-a*R*(flag>.5?.24:.30)); c.rgb=(c.rgb-fb)*mix(1.,ao,.85)+fb*mix(1.,ao,.5); }
  if(g.w>.012){ float rg=g.z; vec3 r; { float a=rg*rg; float u1=j*.92,u2=j2*6.2832; float ct=sqrt((1.-u1)/(1.+(a*a-1.)*u1)),st=sqrt(max(0.,1.-ct*ct)); vec3 T=normalize(cross(abs(n.y)>.9?vec3(0,0,1):vec3(0,1,0),n)),B=cross(n,T); vec3 h=normalize(T*st*cos(u2)+B*st*sin(u2)+n*ct); r=reflect(v,h); if(dot(r,n)<.0)r=reflect(v,n); }
    float maxD=min(260.,z*3.+30.); const int N=42; float hit=0.; vec2 huv; float t0=.0,t1=0.; float s0=max(z*.006,.03); float dl=z;
    for(int i=0;i<N;i++){ float a=(float(i)+j2)/float(N); t1=s0+maxD*a*a*a+a*z*.10; vec4 cp=uPV*vec4(p+n*z*.0012+r*t1,1.); if(cp.w<.05)break; vec3 s=cp.xyz/cp.w*.5+.5; if(any(lessThan(s.xy,vec2(0)))||any(greaterThan(s.xy,vec2(1))))break;
      float sd=lin(textureLod(tDepth,s.xy,0.).r),df=cp.w-sd; if(df>0.&&df<(t1-t0)*1.3+z*.008){ float lo=t0,hi=t1; for(int k=0;k<6;k++){float m=(lo+hi)*.5; vec4 q=uPV*vec4(p+n*z*.0012+r*m,1.); vec2 su=q.xy/q.w*.5+.5; if(q.w>lin(textureLod(tDepth,su,0.).r))hi=m;else lo=m;} vec4 q=uPV*vec4(p+n*z*.0012+r*hi,1.); huv=q.xy/q.w*.5+.5; float dd=q.w-lin(textureLod(tDepth,huv,0.).r); if(dd<z*.012+hi*.05){hit=1.;t1=hi;} break;} t0=t1; }
    if(hit>.5){ float hd=textureLod(tDepth,huv,0.).r; vec2 e=smoothstep(vec2(0),vec2(.09),huv)*smoothstep(vec2(1),vec2(.91),huv); float w=e.x*e.y; if(hd>=1.)w=0.; if(textureLod(tVel,huv,0.).z>.5)w*=.0; vec3 hc=textureLod(tCol,huv,0.).rgb; hc/=1.+max(0.,lum(hc)-6.)*(abs(n.y)<.5?.45:mix(.05,.16,sat(g.z*4.))); c.rgb+=(hc*g.w-fb)*w; } }
  o=vec4(max(c.rgb,vec3(0)),1); }`;

// ------------------------------------------------------------------ volumetric sun shafts in haze and street mist, half resolution
export const FOGLIB = /* glsl */`
uniform float uMist;
float phaseS(float mu){float g=.80,k=.25;return .80*mix((1.-g*g)/pow(1.+g*g-2.*g*mu,1.5),(1.-k*k)/pow(1.+k*k-2.*k*mu,1.5),.20)/(4.*PI);}
float density(vec3 p){ float h=.00021*exp(-max(p.y,0.)/420.); float st=exp(-max(p.y,0.)/13.)*smoothstep(26.,12.,abs(p.x)); if(st>.01){vec3 q=p*vec3(.075,.10,.045)+vec3(0,-uTime*.28,uTime*.10); float n=fbm3(q); st*=.0003+.0095*smoothstep(.44,.80,n);} h+=st*uMist; float mid=exp(-pow((p.y-70.)/95.,2.))*smoothstep(40.,14.,abs(p.x))*.0011; return h+mid; }
vec3 hazeCol(vec3 rd){vec3 c=sky(normalize(vec3(rd.x,max(rd.y,.0)+.030,rd.z)),4.5); return c*mix(vec3(1),vec3(1.06,.90,.76),smoothstep(-.2,1.,-rd.z));}
`;
const FOG = RECON + FOGLIB + /* glsl */`
out vec4 o; void main(){ float d=textureLod(tDepth,vUv,0.).r; vec3 p=wpos(vUv,min(d,.999999)); vec3 rd=p-uCam; float L=length(rd); rd/=L; if(d>=1.)L=1e5; float M=min(L,760.); float j=ign(gl_FragCoord.xy+5.588238*uFrame); const int N=44; float mu=dot(rd,uSunDir),ph=phaseS(mu); vec3 S=vec3(0);float T=1.; float t0=0.;
  for(int i=0;i<N;i++){ float a=(float(i)+j)/float(N); float t=M*a*a*(.35*a+.65); float dt=t-t0; t0=t; vec3 q=uCam+rd*t; if(q.y<0.)break; float s=density(q); if(s<1e-7)continue; float v=sunVis1(q); vec3 amb=q.y<600.?(volIrr(q,vec3(0,1,0))+volIrr(q,vec3(0,0,1)))*.5/PI*.55:sky(vec3(0,1,0),8.); vec3 Li=uSunCol*vec3(1.,.80,.58)*v*ph+amb*.9; float st=exp(-s*dt); S+=T*Li*(1.-st); T*=st; }
  o=vec4(S,T); }`;
const FOGUP = RECON + FOGLIB + /* glsl */`
layout(location=0) out vec4 o; layout(location=1) out vec4 oV; uniform sampler2D tCol,tFog,tVel; uniform vec2 uHalf;
void main(){ vec4 c=textureLod(tCol,vUv,0.); float d=textureLod(tDepth,vUv,0.).r,z=lin(d); vec2 h=vUv*uHalf-.5; vec2 b=floor(h),f=fract(h); vec4 s=vec4(0); float w=0.; for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 uv=(b+vec2(x,y)+.5)/uHalf; float zz=lin(textureLod(tDepth,uv,0.).r); float k=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)*(1./(.02+abs(zz-z)/z))+1e-5; s+=textureLod(tFog,uv,0.)*k; w+=k;} s/=w;
  vec3 rd=normalize(wpos(vUv,min(d,.999999))-uCam); 
  if(d<1.){ float L=z; float A=1.-exp(-max(L-60.,0.)*.00021*mix(1.25,.75,smoothstep(0.,350.,uCam.y+rd.y*L*.5))); c.rgb=mix(c.rgb,hazeCol(rd),A); }
  o=vec4(c.rgb*s.a+s.rgb,1); oV=vec4(textureLod(tVel,vUv,0.).xyz,1.); }`;

// ------------------------------------------------------------------ temporal AA (realtime path only)
const TAA = /* glsl */`
uniform sampler2D tCur,tHis,tVel,tDepth; uniform vec2 uRes; uniform float uReset; out vec4 o;
vec3 tm(vec3 c){return c/(1.+lum(c));} vec3 itm(vec3 c){return c/max(1.-lum(c),1e-4);}
vec3 ycc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0,-.5)),dot(c,vec3(-.25,.5,-.25)));} vec3 rgb(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
vec3 bic(sampler2D t,vec2 uv){vec2 s=uv*uRes,c=floor(s-.5)+.5,f=s-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,o12=w2/w12; vec2 a=(c-1.)/uRes,b=(c+o12)/uRes,d=(c+2.)/uRes;
  vec4 r=vec4(textureLod(t,vec2(b.x,a.y),0.).rgb,1)*w12.x*w0.y+vec4(textureLod(t,vec2(a.x,b.y),0.).rgb,1)*w0.x*w12.y+vec4(textureLod(t,b,0.).rgb,1)*w12.x*w12.y+vec4(textureLod(t,vec2(d.x,b.y),0.).rgb,1)*w3.x*w12.y+vec4(textureLod(t,vec2(b.x,d.y),0.).rgb,1)*w12.x*w3.y; return max(r.rgb/r.a,vec3(0)); }
void main(){ vec2 px=1./uRes; vec3 m1=vec3(0),m2=vec3(0),c; float md=2.; vec2 mo=vec2(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 u=vUv+vec2(x,y)*px; vec3 s=ycc(tm(textureLod(tCur,u,0.).rgb)); if(x==0&&y==0)c=s; m1+=s;m2+=s*s; float d=textureLod(tDepth,u,0.).r; if(d<md){md=d;mo=vec2(x,y)*px;}}
  m1/=9.; vec3 sg=sqrt(max(m2/9.-m1*m1,0.)); vec2 v=textureLod(tVel,vUv+mo,0.).xy; vec2 h=vUv-v; if(uReset>.5||any(lessThan(h,vec2(0)))||any(greaterThan(h,vec2(1)))){o=vec4(itm(rgb(c)),1);return;}
  vec3 H=ycc(tm(bic(tHis,h))); vec3 lo=m1-sg*1.35,hi=m1+sg*1.35; vec3 ce=(lo+hi)*.5,e=(hi-lo)*.5+1e-4; vec3 q=(H-ce)/e; float mm=max(abs(q.x),max(abs(q.y),abs(q.z))); if(mm>1.)H=ce+(H-ce)/mm; float sp=length(v*uRes); float a=mix(.08,.22,sat(sp/40.)); o=vec4(max(itm(rgb(mix(H,c,a))),vec3(0)),1); }`;

// ------------------------------------------------------------------ velocity-tile motion blur
const TILE1 = /* glsl */`uniform sampler2D tVel; uniform vec2 uRes; uniform float uScale; uniform vec2 uTile; out vec4 o; void main(){ ivec2 b=ivec2(gl_FragCoord.xy)*20; vec2 m=vec2(0);float l=0.; ivec2 S=ivec2(uRes)-1; for(int y=0;y<20;y+=3)for(int x=0;x<20;x+=3){vec2 v=texelFetch(tVel,min(b+ivec2(x,y),S),0).xy*uRes*uScale; float d=dot(v,v); if(d>l){l=d;m=v;}} o=vec4(m,0,1);} `;
const TILE2 = /* glsl */`uniform sampler2D tT; uniform vec2 uTile; out vec4 o; void main(){ ivec2 b=ivec2(gl_FragCoord.xy),S=ivec2(uTile)-1; vec2 m=vec2(0);float l=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 v=texelFetch(tT,clamp(b+ivec2(x,y),ivec2(0),S),0).xy; float d=dot(v,v); if(d>l){l=d;m=v;}} o=vec4(m,0,1);} `;
const MB = RECON + /* glsl */`uniform sampler2D tCol,tVel,tN; uniform vec2 uRes; uniform float uScale,uMax,uFr; out vec4 o;
// Two layers, both as true coverage so that neighbouring sub-frames add up to an even streak:
//  own surface  : gathered along this pixel's own velocity, what it uncovers is filled from behind
//  foreground   : nearer things sweeping over this pixel, gathered along the dominant velocity of the neighbourhood
void main(){ vec3 c0=textureLod(tCol,vUv,0.).rgb; float j=ign(gl_FragCoord.xy+5.588238*uFr)-.5; vec2 tj=(vec2(h12(gl_FragCoord.xy+uFr),h12(gl_FragCoord.yx+uFr+7.))-.5)*14.; vec2 vm=textureLod(tN,vUv+tj/uRes,0.).xy; float lm=length(vm); if(lm<.75){o=vec4(c0,1);return;} vm*=min(1.,uMax/lm); lm=min(lm,uMax);
  vec2 v0=textureLod(tVel,vUv,0.).xy*uRes*uScale; float l0=length(v0); v0*=min(1.,uMax/max(l0,1e-3)); l0=min(l0,uMax); float z0=lin(textureLod(tDepth,vUv,0.).r); vec3 base=c0;
  if(l0>1.){ const int N=13; vec3 s=vec3(0),b=vec3(0); float ws=0.,wb=0.,wt=0.; for(int i=0;i<N;i++){ float t=(float(i)+.5+j)/float(N)-.5; vec2 u=vUv+v0*t/uRes; if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))continue; float k=1.-abs(t)*2.+1e-3; float z=lin(textureLod(tDepth,u,0.).r); vec3 c=textureLod(tCol,u,0.).rgb; float bk=smoothstep(.02,.07,(z-z0)/min(z,z0)),fr=smoothstep(.02,.07,(z0-z)/min(z,z0)); s+=c*k*(1.-bk)*(1.-fr); ws+=k*(1.-bk)*(1.-fr); b+=c*k*bk; wb+=k*bk; } s+=c0*.02; ws+=.02; base=(s+b)/(ws+wb); }
  { const int N=20; vec3 f=vec3(0); float wf=0.; float dx=lm/float(N); for(int i=0;i<N;i++){ float t=(float(i)+.5+j)/float(N)-.5; vec2 u=vUv+vm*t/uRes; if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))continue; float z=lin(textureLod(tDepth,u,0.).r); float fr=smoothstep(.02,.07,(z0-z)/min(z,z0)); if(fr<=0.)continue; vec2 v=textureLod(tVel,u,0.).xy*uRes*uScale; float l=length(v),h=max(min(l,uMax)*.5,.5),ds=abs(t)*lm; float a=fr*sat(1.-ds/h)*min(dx/h,1.)*smoothstep(.2,.8,abs(dot(v,vm))/max(l*lm,1e-3)); f+=textureLod(tCol,u,0.).rgb*a; wf+=a; } if(wf>0.)base=mix(base,f/wf,sat(wf)); }
  o=vec4(base,1); }`;

// ------------------------------------------------------------------ bloom
const DOWN = /* glsl */`uniform sampler2D t; uniform vec2 uPx; uniform float uFirst; out vec4 o; vec3 S(vec2 d){vec3 c=min(textureLod(t,vUv+d*uPx,0.).rgb,vec3(400.));return uFirst>.5?c/(1.+lum(c)*.04):c;} void main(){ vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1)); o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1);} `;
const UP = /* glsl */`uniform sampler2D t,tB; uniform vec2 uPx; uniform float uK; out vec4 o; void main(){ vec3 s=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; s+=textureLod(t,vUv+vec2(x,y)*uPx,0.).rgb*w;} o=vec4(mix(textureLod(tB,vUv,0.).rgb,s,uK),1);} `;
const ACC = /* glsl */`uniform sampler2D t; uniform float uW; out vec4 o; void main(){ vec3 c=textureLod(t,vUv,0.).rgb; if(any(isnan(c))||any(isinf(c)))c=vec3(0); o=vec4(min(c,vec3(260.))*uW,uW);} `;

// ------------------------------------------------------------------ lens + film
const FINAL = /* glsl */`
uniform sampler2D tCol,tBloom,tBloomS; uniform vec2 uRes; uniform float uExp,uT; uniform vec3 uSunS; out vec4 o;
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
void main(){ vec2 q=vUv-.5; float asp=uRes.x/uRes.y; float r2=dot(q*vec2(asp,1.),q*vec2(asp,1.)); vec2 ca=q*r2*.0016;
  vec3 c=vec3(textureLod(tCol,vUv-ca,0.).r,textureLod(tCol,vUv,0.).g,textureLod(tCol,vUv+ca,0.).b);
  // gentle capture sharpening
  vec2 px=1./uRes; vec3 nb=(textureLod(tCol,vUv+vec2(px.x,0),0.).rgb+textureLod(tCol,vUv-vec2(px.x,0),0.).rgb+textureLod(tCol,vUv+vec2(0,px.y),0.).rgb+textureLod(tCol,vUv-vec2(0,px.y),0.).rgb)*.25; c+=clamp(c-nb,-.12*c-.004,.12*c+.004)*.7;
  vec3 b=textureLod(tBloom,vUv,0.).rgb,bs=textureLod(tBloomS,vUv,0.).rgb; c=mix(c,b,.060)+bs*.026;
  // veiling glare and a faint ghost chain when the sun is in frame
  if(uSunS.z>0.){ vec2 s=uSunS.xy-.5; float vis=uSunS.z; vec2 d=(vUv-uSunS.xy)*vec2(asp,1.); float r=length(d); c+=vec3(1.,.50,.20)*vis*(.10*exp(-r*2.8)+.012); 
    for(int i=0;i<4;i++){float k=-.35-.42*float(i); vec2 g=(vUv-.5-s*k)*vec2(asp,1.); float rr=.018+.022*float(i*i%5); float m=smoothstep(rr,rr*.86,length(g)); c+=m*vis*(i==1?vec3(.012,.020,.016):i==3?vec3(.010,.012,.022):vec3(.022,.012,.006));} }
  c*=uExp; c*=mix(1.,.62,smoothstep(.18,1.05,r2));
  c=aces(c*1.35);
  // print grade: cool toe, warm shoulder
  float l=lum(c); c=mix(c,c*vec3(.80,1.0,1.30),(1.-smoothstep(0.,.36,l))*.80); c=mix(c,c*vec3(1.045,1.,.93),smoothstep(.35,.95,l)); c=mix(vec3(l),c,1.06); c=c*.985+.0045*vec3(.8,.95,1.2);
  vec3 s=mix(c*12.92,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(.0031308,c));
  float g=(h13(vec3(gl_FragCoord.xy,uT))+h13(vec3(gl_FragCoord.yx+31.,uT+3.)))-1.; s+=g*mix(.030,.012,l)*.8; o=vec4(s,1); }`;

export class Post {
  constructor(renderer) { this.r = renderer; this.m = {}; const T = () => ({ value: null }); const rec = { tDepth: T(), uIPV: { value: new THREE.Matrix4() }, uNF: { value: new THREE.Vector2() } }; this.rec = rec; const res = { value: new THREE.Vector2() }; this.res = res; U.uRes = res; this.half = { value: new THREE.Vector2() }; this.mist = { value: 1 };
    const L = { light: true };
    this.m.ssr = pass(SSR, { ...rec, tCol: T(), tNrm: T(), tFb: T(), tVel: T(), uRes: res }, { ...L, name: 'ssr' });
    this.m.fog = pass(FOG, { ...rec, uMist: this.mist }, { ...L, name: 'fog' });
    this.m.fogup = pass(FOGUP, { ...rec, tCol: T(), tFog: T(), tVel: T(), uHalf: this.half, uMist: this.mist }, { ...L, name: 'fogup' });
    this.m.taa = pass(TAA, { tCur: T(), tHis: T(), tVel: T(), tDepth: rec.tDepth, uRes: res, uReset: { value: 1 } }, { name: 'taa' });
    this.tile = { value: new THREE.Vector2() }; const sc = { value: 1 }; this.scale = sc;
    this.m.t1 = pass(TILE1, { tVel: T(), uRes: res, uScale: sc, uTile: this.tile }); this.m.t2 = pass(TILE2, { tT: T(), uTile: this.tile });
    this.m.mb = pass(MB, { ...rec, tCol: T(), tVel: T(), tN: T(), uRes: res, uScale: sc, uMax: { value: 240 }, uFr: U.uFrame }, { name: 'mb' });
    this.m.down = pass(DOWN, { t: T(), uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }); this.m.up = pass(UP, { t: T(), tB: T(), uPx: { value: new THREE.Vector2() }, uK: { value: .6 } });
    this.m.acc = pass(ACC, { t: T(), uW: { value: 1 } }, { blending: THREE.CustomBlending }); Object.assign(this.m.acc, { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.m.fin = pass(FINAL, { tCol: T(), tBloom: T(), tBloomS: T(), uRes: res, uExp: { value: 1 }, uT: { value: 0 }, uSunS: { value: new THREE.Vector3() } }, { name: 'final' });
  }
  resize(w, h) { this.dispose(); this.w = w; this.h = h; this.res.value.set(w, h); const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); this.half.value.set(hw, hh); const N = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.G = rt(w, h, { count: 4, depthBuffer: true, ...N }); this.G.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.G.depthTexture.minFilter = this.G.depthTexture.magFilter = THREE.NearestFilter;
    this.S = rt(w, h, N); this.F = rt(hw, hh); this.C = rt(w, h, { count: 2 }); this.H = [rt(w, h), rt(w, h)]; this.B = rt(w, h); this.A = rt(w, h, { type: THREE.FloatType, ...N }); const tw = Math.ceil(w / 20), th = Math.ceil(h / 20); this.tile.value.set(tw, th); this.T1 = rt(tw, th, N); this.T2 = rt(tw, th, N);
    this.D = []; this.Up = []; let a = w, b = h; for (let i = 0; i < 8; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.D.push(rt(a, b)); this.Up.push(rt(a, b)); } this.reset = true; }
  dispose() { for (const k of ['G', 'S', 'F', 'C', 'B', 'A', 'T1', 'T2']) this[k]?.dispose(); this.H?.forEach((x) => x.dispose()); this.D?.forEach((x) => x.dispose()); this.Up?.forEach((x) => x.dispose()); }
  // scene → lit, fogged HDR in this.C
  scene(scene, fx, cam) { const r = this.r, m = this.m, G = this.G; r.setRenderTarget(G); r.clear(true, true, false); hide(); r.render(scene, cam); show(); this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    this.rec.tDepth.value = G.depthTexture; this.rec.uIPV.value.copy(U.uPV.value).invert(); this.rec.uNF.value.set(cam.near, cam.far); const t = G.textures;
    let u = m.ssr.uniforms; u.tVel.value = t[0]; u.tCol.value = t[1]; u.tNrm.value = t[2]; u.tFb.value = t[3]; draw(r, m.ssr, this.S); draw(r, m.fog, this.F); u = m.fogup.uniforms; u.tCol.value = this.S.texture; u.tFog.value = this.F.texture; u.tVel.value = t[0]; draw(r, m.fogup, this.C);
    if (fx) { r.setRenderTarget(this.C); r.render(fx, cam); } }
  blur(src, scale, dst) { const r = this.r, m = this.m; this.scale.value = scale; m.t1.uniforms.tVel.value = this.C.textures[1]; draw(r, m.t1, this.T1); m.t2.uniforms.tT.value = this.T1.texture; draw(r, m.t2, this.T2); const u = m.mb.uniforms; u.uMax.value = this.h * .16; u.tCol.value = src; u.tVel.value = this.C.textures[1]; u.tN.value = this.T2.texture; draw(r, m.mb, dst); }
  taa() { const u = this.m.taa.uniforms; u.tCur.value = this.C.textures[0]; u.tHis.value = this.H[1].texture; u.tVel.value = this.C.textures[1]; u.uReset.value = this.reset ? 1 : 0; draw(this.r, this.m.taa, this.H[0]); this.H.reverse(); this.reset = false; return this.H[1].texture; }
  accumulate(src, w, first) { const r = this.r; if (first) { r.setRenderTarget(this.A); r.setClearColor(0, 0); r.clear(true, false, false); } this.m.acc.uniforms.t.value = src; this.m.acc.uniforms.uW.value = w; draw(r, this.m.acc, this.A); return this.A.texture; }
  final(src, exp, sunS, t, target = null) { const r = this.r, d = this.m.down.uniforms, up = this.m.up.uniforms; let s = src, w = this.w, h = this.h; for (let i = 0; i < 8; i++) { d.t.value = s; d.uPx.value.set(1 / w, 1 / h); d.uFirst.value = i === 0 ? 1 : 0; draw(r, this.m.down, this.D[i]); s = this.D[i].texture; w = this.D[i].width; h = this.D[i].height; }
    let p = this.D[7]; for (let i = 6; i >= 0; i--) { up.t.value = p.texture; up.tB.value = this.D[i].texture; up.uPx.value.set(1 / p.width, 1 / p.height); up.uK.value = i > 4 ? .62 : .56; draw(r, this.m.up, this.Up[i]); p = this.Up[i]; }
    const u = this.m.fin.uniforms; u.tCol.value = src; u.tBloom.value = this.Up[0].texture; u.tBloomS.value = this.Up[1].texture; u.uExp.value = exp; u.uSunS.value.copy(sunS); u.uT.value = (t * 60) % 977; draw(r, this.m.fin, target); }
}
