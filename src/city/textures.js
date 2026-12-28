import * as THREE from 'three';
import { U, pass, draw, rt } from '../engine/core.js';
import { bakeKit, early as earlyKit } from './kitbake.js';

// Tiling PBR texture set baked on the GPU into two texture arrays:
//   A = albedo (sqrt encoded) + height,  B = normal.xy, roughness, cavity AO
export const L = { LIME: 0, GRANITE: 1, BRICK: 2, CONCRETE: 3, ASPHALT: 4, GRAVEL: 5, COPPER: 6, WOOD: 7, RUST: 8, METAL: 9, PAVE: 10, TAR: 11, PALE: 12, STONE: 13 }; // PALE (brick) and STONE (sandstone, terracotta) are near white, the building's tint colours them
export const TILE = [4.8, 3.2, 1.72, 4.0, 3.0, 2.0, 3.0, 2.24, 2.0, 3.0, 3.0, 4.0, 1.72, 3.6];
const NLAYER = 14, SIZE = 1024;

const FS = /* glsl */`
uniform int uL; uniform int uPass; uniform sampler2D uH; out vec4 o;
// periodic noises
float ph(vec2 i,float P){i=mod(i,P);return h12(i+P*3.1);}
float pn(vec2 p,float P){p*=P;vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ph(i,P),ph(i+vec2(1,0),P),f.x),mix(ph(i+vec2(0,1),P),ph(i+vec2(1,1),P),f.x),f.y);}
float pn2(vec2 p,vec2 P){p*=P;vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define HH(a) h12(mod(i+a,P)+P*1.7)
 return mix(mix(HH(vec2(0)),HH(vec2(1,0)),f.x),mix(HH(vec2(0,1)),HH(vec2(1,1)),f.x),f.y);}
float pf(vec2 p,float P,int oc){float a=.5,s=0.,w=0.;for(int i=0;i<oc;i++){s+=a*pn(p+float(i)*.173,P);w+=a;P*=2.;a*=.55;}return s/w;}
vec3 pw(vec2 p,float P){p*=P;vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 c=mod(i+g,P);vec2 r=g+h22(c+P)-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h12(c+P*2.+5.);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
// returns albedo, height; r = roughness
vec4 surf(vec2 u,out float r){
  vec3 c=vec3(.5);float h=.5;r=.8;
  if(uL==0){ // limestone ashlar
    vec2 g=u*vec2(4.,8.);float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 id=vec2(mod(floor(g.x),4.),row);vec2 f=fract(g);vec2 e=min(f,1.-f)*vec2(1.2,.6);float j=smoothstep(.004,.013,min(e.x,e.y)+(.5-pn(u,64.))*.004);
    float n=pf(u,8.,7),fi=pf(u+.3,48.,5);float pit=smoothstep(.62,.90,pn(u,160.))*.5+smoothstep(.70,.96,pn(u,96.))*.75; /* no finer than the texture can draw softly: the falcon sits on this stone */float t=h12(id+3.);
    c=mix(vec3(.45,.385,.30),vec3(.57,.51,.415),t*.55+n*.45);c*=.80+.4*fi;c=mix(c,c*vec3(.78,.75,.72),smoothstep(.5,.75,pf(u+.7,3.,5))*.7);c*=1.-.28*pit;c=mix(vec3(.19,.17,.145),c,j);
    h=.55*j+.12*t*j+.14*n+.14*fi-.10*pit;r=.80+.12*fi-.06*n;
  }else if(uL==1){ // granite slabs
    vec2 g=u*vec2(2.,4.);vec2 id=floor(g);vec2 f=fract(g);vec2 e=min(f,1.-f)*vec2(1.6,.8);float j=smoothstep(.003,.009,min(e.x,e.y));
    vec3 w=pw(u,330.),w2=pw(u+.37,210.); /* grains of 1 and 1.5 cm */float s=w.z,s2=w2.z;c=mix(vec3(.20,.175,.165),vec3(.40,.34,.31),s);c=mix(c,vec3(.075,.068,.068),step(.76,s2)*.8);c=mix(c,vec3(.54,.49,.45),step(.90,s)*.7);c*=.86+.28*pf(u+.2,14.,5);
    c*=.82+.3*h12(id+1.)+.15*(pf(u,4.,4)-.5);c=mix(vec3(.05),c,j);h=.7*j+.012*s+.02*pf(u,20.,4);r=.34+.22*pf(u,6.,6)+.10*s;
  }else if(uL==2){ // brick
    vec2 g=u*vec2(8.,24.);float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 id=vec2(mod(floor(g.x),8.),row);vec2 f=fract(g);vec2 e=min(f,1.-f)*vec2(.215,.0717);float wob=(pn(u,90.)-.5)*.006;float j=smoothstep(.0035,.0085,min(e.x,e.y)+wob);
    float t=h12(id+2.),t2=h12(id+9.);float n=pf(u,40.,5);c=mix(vec3(.205,.075,.048),vec3(.36,.15,.095),t);c=mix(c,vec3(.115,.055,.045),step(.86,t2)*.8);c=mix(c,vec3(.42,.22,.15),step(.93,t)*.6);c*=.72+.55*n;
    float so=smoothstep(.45,.8,pf(u+.2,3.,6));c*=1.-.35*so;c=mix(vec3(.30,.275,.245)*(.7+.5*n),c,j);h=.55*j+.12*t*j+.25*n;r=.84+.1*n;
  }else if(uL==3){ // concrete
    float n=pf(u,5.,8),f2=pf(u+.4,60.,4);vec2 g=fract(u*vec2(2.,2.));vec2 e=min(g,1.-g)*2.;float j=smoothstep(.004,.012,min(e.x,e.y));vec2 q=abs(fract(u*4.)-.5);float tie=smoothstep(.018,.012,length(q));
    c=vec3(.36,.35,.33)*(.68+.62*n)*(.9+.2*f2);c=mix(c*.55,c,j);c*=1.-.5*tie;float pit=smoothstep(.78,.86,pn(u,110.));c*=1.-.3*pit;h=.6*j+.2*n+.08*f2-.2*pit-.3*tie;r=.74+.2*f2-.1*n;
  }else if(uL==4){ // asphalt
    vec3 w=pw(u,190.),w2=pw(u+.5,95.);float ag=1.-w.x,ag2=(1.-w2.x);float n=pf(u,4.,7);c=mix(vec3(.030,.031,.033),vec3(.075,.074,.072),w.z*.6+w2.z*.4);c=mix(c,vec3(.15,.145,.14),step(.94,w.z)*.6);c*=.7+.6*n;
    float cr=abs(pf(u+.13,5.,6)-.5);float crack=smoothstep(.010,.002,cr)*smoothstep(.5,.62,pf(u+.7,3.,3));c*=1.-.65*crack;h=.35*ag*ag+.35*ag2*ag2+.3*n-.4*crack;r=.72+.18*w.z-.1*n;
  }else if(uL==5){ // roof gravel
    vec3 w=pw(u,62.),w2=pw(u+.31,120.);float s=sqrt(max(0.,1.-w.x*w.x*1.5));float n=pf(u,4.,5);c=mix(vec3(.17,.155,.14),vec3(.44,.41,.37),w.z);c=mix(c,vec3(.10,.09,.085),step(.8,fract(w.z*7.)));c*=.45+.62*s;c*=.88+.24*n;
    float bare=smoothstep(.56,.80,pf(u+.6,3.,5));c=mix(c,vec3(.085,.080,.076)*(1.+w2.z),bare*.55);h=mix(.75*s+.1*w.z,.12*w2.z,bare);r=.90-.08*w.z;
  }else if(uL==6){ // verdigris copper, standing seams
    float sx=fract(u.x*6.);float seam=smoothstep(.05,.02,abs(sx-.5));float n=pf(u,6.,7),st=pn2(u,vec2(64.,4.))*.6+pn2(u+.2,vec2(150.,9.))*.4,f2=pf(u,70.,3);
    float big=pf(u+.61,2.,5);vec3 pat=mix(vec3(.19,.36,.31),vec3(.33,.53,.46),n*.7+st*.3);vec3 brown=vec3(.115,.082,.060);float k=smoothstep(.34,.62,big*.55+n*.30+st*.15);c=mix(brown,pat,k*.50+.46);
    float run=smoothstep(.58,.90,pn2(u+.5,vec2(28.,2.)));c=mix(c,c*vec3(.62,.58,.56),run*.55);c=mix(c,vec3(.46,.60,.54),smoothstep(.62,.92,pn2(u+.3,vec2(36.,2.)))*.28);c*=.90+.18*f2;c*=1.-.45*smoothstep(.10,.05,abs(sx-.5))*(1.-seam);
    h=.12*n+.05*f2+.7*seam;r=mix(.46,.80,k)+.06*f2;
  }else if(uL==7){ // weathered cedar staves
    float b=u.x*16.;float id=mod(floor(b),16.);float fx=fract(b);float gap=smoothstep(.0,.06,min(fx,1.-fx));float gr=pn2(vec2(u.x+h11(id)*3.,u.y+h11(id+5.)),vec2(420.,6.));float gr2=pn2(vec2(u.x,u.y+h11(id+2.)),vec2(150.,3.));float t=h11(id+11.);
    c=mix(vec3(.15,.098,.062),vec3(.30,.225,.165),t*.6+gr*.4);c=mix(c,vec3(.24,.225,.205),smoothstep(.35,.8,gr2)*.55);c*=.6+.6*gr;c*=mix(.25,1.,gap);float dr=smoothstep(.55,.8,pn2(u,vec2(48.,2.)));c*=1.-.45*dr;h=.65*gap+.22*gr+.1*t;r=.80+.12*gr-.12*dr;
  }else if(uL==8){ // rusted painted steel
    float n=pf(u,7.,8),f2=pf(u+.2,60.,4);float k=smoothstep(.42,.60,n+.18*(f2-.5));vec3 paint=vec3(.055,.052,.05);vec3 rust=mix(vec3(.15,.055,.022),vec3(.34,.145,.055),f2);c=mix(paint,rust,k);c*=.75+.4*f2;h=.4+.25*f2*k-.15*k+.1*n;r=mix(.42,.90,k);
  }else if(uL==9){ // coated metal panel
    float n=pf(u,3.,5),b=pn2(u,vec2(6.,512.));vec2 g=fract(u*vec2(2.,1.));vec2 e=min(g,1.-g)*vec2(1.5,3.);float j=smoothstep(.003,.008,min(e.x,e.y));c=vec3(.50,.51,.52)*(.86+.12*n+.08*b);float dr=smoothstep(.5,.85,pn2(u,vec2(80.,2.)));c*=1.-.28*dr;c*=mix(.35,1.,j);h=.5*j+.12*n+.02*b;r=.37+.05*n+.08*dr; /* even on purpose: where roughness crosses the limit for mirroring, stains would show */
  }else if(uL==10){ // sidewalk flags
    vec2 g=u*2.;vec2 id=floor(g),f=fract(g);vec2 e=min(f,1.-f)*1.5;float j=smoothstep(.006,.014,min(e.x,e.y));float n=pf(u,6.,8),f2=pf(u+.6,90.,3);c=vec3(.29,.28,.265)*(.6+.35*h12(id+4.)+.42*n)*(.88+.24*f2);float gum=smoothstep(.86,.9,pn(u,46.));c*=1.-.55*gum;c=mix(vec3(.05),c,j);h=.6*j+.15*n+.12*f2+.04*h12(id);r=.70+.18*f2-.1*gum;
  }else if(uL==12){ // pale face brick
    vec2 g=u*vec2(8.,24.);float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 id=vec2(mod(floor(g.x),8.),row);vec2 f=fract(g);vec2 e=min(f,1.-f)*vec2(.215,.0717);float wob=(pn(u,90.)-.5)*.005;float j=smoothstep(.003,.0075,min(e.x,e.y)+wob);
    float t=h12(id+2.),t2=h12(id+9.),n=pf(u,40.,5);c=mix(vec3(.50,.485,.46),vec3(.66,.65,.62),t);c=mix(c,vec3(.40,.375,.35),step(.90,t2)*.6);c*=.80+.38*n;c*=1.-.22*smoothstep(.45,.8,pf(u+.2,3.,6));c=mix(vec3(.33,.32,.30)*(.8+.4*n),c,j);h=.5*j+.12*t*j+.2*n;r=.70+.14*n;
  }else if(uL==13){ // smooth sandstone or terracotta blocks
    vec2 g=u*vec2(3.,6.);float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 id=vec2(mod(floor(g.x),3.),row);vec2 f=fract(g);vec2 e=min(f,1.-f)*vec2(1.2,.6);float j=smoothstep(.003,.010,min(e.x,e.y));float n=pf(u,6.,7),bed=pn2(u,vec2(3.,90.))*.6+pn2(u+.3,vec2(7.,210.))*.4,f2=pf(u+.5,70.,3);
    c=vec3(.60,.585,.56)*(.78+.16*h12(id+3.)+.22*n+.10*bed);c*=.92+.16*f2;c*=1.-.30*smoothstep(.60,.82,pf(u+.7,4.,5));c=mix(c*.42,c,j);h=.5*j+.14*n+.10*bed+.08*f2;r=.74+.12*f2;
  }else { // tar paper rolls
    float g=u.y*4.;float id=floor(g),f=fract(g);float seam=smoothstep(.0,.02,f)*smoothstep(1.,.985,f);float n=pf(u,5.,7),f2=pf(u,120.,2);float wr=pow(pn2(u+vec2(n*.05),vec2(5.,60.)),3.);c=vec3(.052,.051,.052)*(.6+.8*n)*(.85+.3*f2);c=mix(c,vec3(.14,.135,.13),smoothstep(.55,.8,pf(u+.4,3.,5))*.55);c*=mix(.45,1.,seam);c*=.85+.25*h11(id);h=.35*seam+.15*f<1.?.35*seam+.2*f+.18*wr+.12*n:0.;r=.80-.22*smoothstep(.5,.7,n);
  }
  return vec4(c,h);}
void main(){
  if(uPass==0){float r;o=surf(vUv,r);return;}
  ivec2 p=ivec2(gl_FragCoord.xy);const int S=${SIZE};
  #define T(a,b) texelFetch(uH,(p+ivec2(a,b)+S)%S,0)
  vec4 c=T(0,0);
  if(uPass==1){o=vec4(sqrt(sat(c.rgb)),sat(c.a));return;}
  float r;surf(vUv,r);
  float k=uL==0?5.:uL==1?2.2:uL==2?5.:uL==3?3.6:uL==4?3.4:uL==5?7.:uL==6?3.4:uL==7?4.5:uL==8?3.:uL==9?1.6:uL==10?4.:4.;
  float dx=(T(1,0).a-T(-1,0).a)+.5*(T(1,1).a-T(-1,1).a+T(1,-1).a-T(-1,-1).a),dy=(T(0,1).a-T(0,-1).a)+.5*(T(1,1).a-T(1,-1).a+T(-1,1).a-T(-1,-1).a);
  vec3 n=normalize(vec3(-dx*k*.5,-dy*k*.5,1.));
  float ao=0.;for(int i=0;i<16;i++){float a=float(i)*2.39996,q=2.+float(i)*.9;ao+=max(0.,T(int(cos(a)*q),int(sin(a)*q)).a-c.a);}
  o=vec4(n.xy*.5+.5,r,sat(1.-ao/16.*3.2));
}`;

export function buildTextures(renderer) {
  const mk = () => { const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, NLAYER, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: 8, colorSpace: THREE.NoColorSpace }); return t; };
  const A = mk(), B = mk();
  const tmp = rt(SIZE, SIZE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const u = { uL: { value: 0 }, uPass: { value: 0 }, uH: { value: null } };
  const m = pass(FS, u, { name: 'texbake' });
  for (let i = 0; i < NLAYER; i++) {
    u.uL.value = i; A.texture.generateMipmaps = B.texture.generateMipmaps = i === NLAYER - 1;
    u.uPass.value = 0; u.uH.value = null; draw(renderer, m, tmp);
    u.uH.value = tmp.texture; u.uPass.value = 1; draw(renderer, m, A, i); u.uPass.value = 2; draw(renderer, m, B, i);
  }
  renderer.setRenderTarget(null); tmp.dispose(); m.dispose();
  U.uTexA.value = A.texture; U.uTexB.value = B.texture;
  bakeKit(renderer);
}

// Surface sampling shared by all solid materials. vM: x=layer(+.5 → use mesh uv), y=metalness, z=roughness scale, w=baked AO
export const SURF = /* glsl */`
uniform sampler2DArray uTexA,uTexB;
const float TILE[${NLAYER}]=float[${NLAYER}](${TILE.map((x) => x.toFixed(2)).join(',')});
void sampleSurf(float layer,vec2 m,out vec3 alb,out float h,out vec2 nxy,out float r,out float ao){
  int li=int(layer+.01); vec2 u=m/TILE[li]; vec4 a=texture(uTexA,vec3(u,layer)),b=texture(uTexB,vec3(u,layer));
  vec2 u2=u*.217+vec2(.37,.11); vec4 a2=texture(uTexA,vec3(u2,layer));
  alb=a.rgb*a.rgb; float l2=lum(a2.rgb*a2.rgb); float avg=lum(textureLod(uTexA,vec3(.5,.5,layer),9.).rgb); alb*=mix(1.,clamp(l2/max(avg*avg,1e-3),.5,1.6),.45);
  h=a.a; nxy=b.xy*2.-1.; r=b.z; ao=b.w; }
/* the same with gradients in metres given by the caller, for ray-marched walls whose positions jump from pixel to pixel */
void sampleSurfG(float layer,vec2 m,vec2 gx,vec2 gy,out vec3 alb,out float h,out vec2 nxy,out float r,out float ao){
  int li=int(layer+.01); float s=1./TILE[li]; vec2 u=m*s; gx*=s; gy*=s; vec4 a=textureGrad(uTexA,vec3(u,layer),gx,gy),b=textureGrad(uTexB,vec3(u,layer),gx,gy);
  vec2 u2=u*.217+vec2(.37,.11); vec4 a2=textureGrad(uTexA,vec3(u2,layer),gx*.217,gy*.217);
  alb=a.rgb*a.rgb; float l2=lum(a2.rgb*a2.rgb); float avg=lum(textureLod(uTexA,vec3(.5,.5,layer),9.).rgb); alb*=mix(1.,clamp(l2/max(avg*avg,1e-3),.5,1.6),.45);
  h=a.a; nxy=b.xy*2.-1.; r=b.z; ao=b.w; }
vec3 bumpN(vec3 n,vec3 p,vec2 uv,vec2 nxy){vec3 q1=dFdx(p),q2=dFdy(p);vec2 s1=dFdx(uv),s2=dFdy(uv);vec3 r1=cross(q2,n),r2=cross(n,q1);vec3 T=r1*s1.x+r2*s2.x,B=r1*s1.y+r2*s2.y;float d=max(dot(T,T),dot(B,B));if(d<1e-20)return n;float s=inversesqrt(d);
  return normalize(n*sqrt(max(.05,1.-dot(nxy,nxy)))+(T*nxy.x+B*nxy.y)*s);}
`;

// a twin of each material used for baking, so that main.js can start its shader early
export const early = () => [pass(FS, { uL: { value: 0 }, uPass: { value: 0 }, uH: { value: null } }, { name: 'texbake' }), ...earlyKit()];
