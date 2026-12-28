import * as THREE from 'three';
import { mat, U } from '../engine/core.js';
import { SURF } from './textures.js';
import { KU, REAL } from './kitbake.js';

// ------------------------------------------------------------------ textured solids
// painted timber and canvas, picked per bay
export const ACCENT = /* glsl */`vec3 accent(vec2 k){ float r=h11(k.x*3.7+k.y*97.+.5); vec3 c=r<.18?vec3(.10,.25,.15):r<.34?vec3(.42,.07,.08):r<.50?vec3(.07,.12,.30):r<.66?vec3(.09,.09,.09):r<.76?vec3(1.25,1.12,.86):r<.86?vec3(.10,.30,.32):r<.94?vec3(.80,.10,.06):vec3(.95,.60,.10); return c*(.8+.4*fract(r*37.)); }
`;
const SKIP = 'if(aO.w<-.5){ mat3 b=mat3(instanceMatrix); if(!realBay(instanceMatrix[3].xyz+.5*(b[0]*abs(aI.w)+b[1]*abs(aO.y)),b[2],aO.x,aO.y<0.,aI.xy,aI.z,1.)){ gl_Position=vec4(2.,2.,2.,1.); return; } } /* the flat wall draws this one */';
const SOLID_VS = REAL + /* glsl */`
in vec4 aM; in vec3 color;
#ifdef USE_INSTANCING
in vec4 aI; in vec4 aT; in vec4 aO; // aO.w: 1 nothing special, -1 bay of a facade (rib spacing, height of the storey, negative for ground floors, rib height), 2 trim stretched along a wall (aO.x: metres added to its length, for the mitre), above 2.5 the same but melting into the wall at aO.w * 100 m
#endif
#ifdef MOVING
uniform mat4 uPrevModel;
#endif
out vec3 vP,vN,vC; out vec2 vU; flat out vec4 vM; out float vAO; flat out float vSeed; out float vSun;
uniform vec3 uSunDir;
` + ACCENT + /* glsl */`
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; vC=color; vSeed=0.; vM=aM; vSun=1.;
  #ifdef USE_INSTANCING
  ${SKIP}
  #endif
  #ifdef USE_INSTANCING
  mat3 im=mat3(instanceMatrix); if(aO.w>1.5){ float k=aO.w>2.5?1.-smoothstep(.72,.97,distance(instanceMatrix[3].xyz,uCam)/(aO.w*100.)):1.; p.z*=k; p.x+=aO.x*k/length(im[0]); }
  p=instanceMatrix*p; n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))); vSeed=aI.z;
  if(aM.x<-1.5){ vM.x=aI.x; vC*=mix(vec3(1),aT.rgb,aI.y); } else if(color.r<0.)vC=color.g*accent(aI.xz); else vC*=aT.rgb; if(aM.x>-1.5&&aM.x<-.5)vM.x=-aT.w; /* -1: masonry of the building, -2: its trim */
  /* a rib is lit from the side only where it stands clear of the shadow of the one before it. The main street has that in its shadow map (aI.w > 0) */
  if(aO.w<-.5&&aI.w<0.&&abs(normal.x)>.5){ vec3 T=normalize(im[0]),N=normalize(im[2]); vSun=(position.z-aO.z+.012+aO.x*max(dot(uSunDir,N),0.)/max(abs(dot(uSunDir,T)),.02))/.02; }
  #endif
  vec4 w=modelMatrix*p; vN=normalize(mat3(modelMatrix)*n); vP=w.xyz; vU=uv; vAO=aM.w;
  vCur=uVP*w;
  #ifdef MOVING
  vPrv=uPrevVP*(uPrevModel*p);
  #else
  vPrv=uPrevVP*w;
  #endif
  gl_Position=uPV*w;
}`;
// shared by every solid surface. weather: soot under ledges, run-off streaks, broad tonal drift. roofTop: sheets, patches and standing water where the noise dips
export const WEATHER = /* glsl */`
/* light that skims along a wall only reaches the tips of its texture: a bumpy surface cannot catch much more sun than the flat one would */
float graze(vec3 ng,vec3 n){ return sat((max(dot(ng,uSunDir),0.)*5.+.002)/max(dot(n,uSunDir),1e-3)); }
void weather(vec2 uvm,float py,float seed,float metal,inout vec3 alb,inout float r){ float s=vn2(vec2(uvm.x*1.7,py*.035))*.55+vn2(vec2(uvm.x*6.3,py*.12+3.))*.45; float st=smoothstep(.48,.82,s);
    float drift=vn2(uvm*vec2(.09,.05)+seed*13.); st*=1.-.75*sat(metal*2.); /* sheet metal is washed by every rain, stone soaks it up */ alb*=mix(1.,.52,st*.75)*mix(.80,1.14,drift); r*=mix(1.,.62,st*.8);
    alb*=mix(vec3(1),vec3(.93,.96,1.02),st); }
void roofTop(vec3 P,float layer,inout vec3 alb,inout float r,inout vec2 nxy,inout float ao){ vec2 q=P.xz; float wf=fbm2(q*.13+P.y*1.3)+.05*(vn2(q*1.9)-.5); float w=smoothstep(.580,.625,wf),silt=smoothstep(.535,.590,wf)*(1.-w)*(.5+.5*vn2(q*5.)); float damp=smoothstep(.44,.66,fbm2(q*.11+P.y*.7+5.));
      // roofing sheets, patched seams, ponding stains and a walkway of pavers
      vec2 rs=vec2(q.x/1.05,q.y/11.); rs.y+=.5*mod(floor(rs.x),2.); vec2 rf=fract(rs); float seam=layer==11.?1.-.45*smoothstep(.05,.0,min(rf.x,1.-rf.x)*1.05)-.35*smoothstep(.06,.0,min(rf.y,1.-rf.y)*11.):1.; vec2 pc=floor(q/vec2(4.7,3.9)); float patchy=step(.86,h12(pc+floor(P.y))); 
      alb*=seam*mix(1.,.80+.4*h12(floor(rs)),layer==11.?1.:0.)*mix(1.,.62,patchy*step(.12,fract(q.x/4.7))*step(.16,fract(q.y/3.9)))*mix(1.,.72,damp)*(.82+.36*vn2(q*.045+P.y)); 
      alb=mix(alb,vec3(.20,.18,.155),silt*.55); alb*=mix(1.,.55,w); r=mix(mix(r,r*.8,damp),.045,w); nxy*=1.-.96*w; ao=mix(ao,1.,w);}
`;
export const SHADE = /* glsl */`
float gSun=1.; /* extra sun occlusion known to the caller */
vec3 shadeSolid(vec3 p,vec3 ng,vec3 n,vec3 alb,float rough,float metal,float ao,float rnd,out vec3 fb,out float F){
  vec3 v=normalize(uCam-p); vec3 f0=mix(vec3(.04),alb,metal),dif=alb*(1.-metal);
  float nl=dot(n,uSunDir); float sv=gSun>0.&&dot(ng,uSunDir)>-.02&&nl>0.?sunVis(p,ng,rnd)*min(gSun,1.):0.; vec3 irr=ambient(p,n);
  vec3 bounce=glassCaustics(p,n);
  vec3 c=dif/PI*(irr*ao+uSunCol*max(nl,0.)*sv+bounce); c+=sunSpec(n,v,f0,rough,nl)*sv;
  float nv=max(dot(n,v),.03); vec3 r=reflect(-v,n); vec3 eb=envBRDF(f0,rough,nv); float so=sat(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao);
  vec3 sp;
  sp=ambient(p,normalize(mix(r,n,rough*rough)))/PI*(1.+.5*(1.-rough));
  #ifdef TRACE
  /* smooth surfaces mirror the city; the change comes in gradually, or stains on metal would get hard edges */
  float ht; if(rough<.42)sp=mix(sp,traceRefl(p,ng,normalize(mix(r,n,rough*rough*.5)),rough,.002,ht),smoothstep(.42,.27,rough));
  #endif
  fb=sp*eb*so; F=rough<.45?lum(eb)*so:0.; return c+fb;}
`;
// cut stone on ledges, copings and cornices: one stone after another along the wall, seen from a metre away when the falcon sits on it. q: along, across. s: place in the stone, id: which one
const LEDGE = /* glsl */`
const float LEN=1.12;
/* round pits, at most one in a cell: how deep, and which way its side leans */
vec3 pits(vec2 p,float many){ vec2 i=floor(p),h=h22(i); float k=h12(i+17.); if(k>many)return vec3(0); k/=many; float R=.10+.22*k*k; vec2 v=fract(p)-.5-(h-.5)*.36; v*=mat2(1.,.35*(h.x-.5),.35*(h.y-.5),.8+.4*h.x); float l=1.-min(dot(v,v)/(R*R),1.); return vec3(l,v/R*l); }
void ledge(vec2 q,float s,float id,vec2 sg,float d,float wide,inout vec3 alb,inout float r,inout vec2 nxy,inout float ao){
  float e=min(s,LEN-s),k=h11(id*1.7+3.),near=1.-smoothstep(3.,11.,d);
  nxy*=.11; ao=mix(1.,ao,.35); alb*=.88+.22*k;
  /* rain leaves its marks across the stone, soot gathers in the lee of the joints */
  float run=vn2(vec2(q.x*7.+id,q.y*.9)),blot=vn2(q*vec2(2.3,3.1)+id*5.); alb*=mix(vec3(1),vec3(.70,.71,.73),.55*smoothstep(.50,.85,run*.6+blot*.4)); alb*=1.-(.18+.34*blot)*exp(-e*e*160.);
  /* pits of a few millimetres and the grain left by the saw */
  if(near>0.){ vec2 m=vec2(s+fract(id*.37)*7.,mod(q.y,8.)); const mat2 R=mat2(.8,.6,-.6,.8); vec3 a=pits(m*97.,.30),b=pits(R*m*57.,.16); a.yz+=b.yz*R; float g=vn2(m*61.)+vn2(R*m*173.); nxy-=near*a.yz*sg*.42; alb*=1.-near*(.42*max(a.x,b.x)+.17*(g-1.)); }
  /* mortar 6 mm wide, a hair below the stone; further away it only darkens the pixels it touches */
  float w=max(.0032,wide*.6),j=smoothstep(w*1.35,w*.65,e+.0016*(h11(floor(q.y*70.)+id)-.5)*near)*min(1.,.0032/w*1.3); alb=mix(alb,vec3(.105,.098,.088),j*.85); nxy.x+=(s<LEN*.5?-1.:1.)*sg.x*near*.30*exp(-(e-.004)*(e-.004)*90000.); r=mix(.86,.95,j); }
`;
const SOLID_FS = SURF + WEATHER + LEDGE + SHADE + /* glsl */`
in vec3 vP,vN,vC; in vec2 vU; flat in vec4 vM; in float vAO; flat in float vSeed; in float vSun;
uniform float uEmis;
void main(){
  vec3 ng=normalize(vN); if(!gl_FrontFacing)ng=-ng; float layer=floor(vM.x+.01); bool meshuv=fract(vM.x)>.25;
  vec3 an=abs(ng); vec2 uvm=meshuv?vU:(an.y>.7?vP.xz:(an.x>an.z?vec2(vP.z,vP.y):vec2(vP.x,vP.y)));
  if(!meshuv)uvm+=floor(vSeed*37.)*vec2(.77,0.);
  float metal=vM.y; bool trim=metal>.02&&metal<.2,cut=!meshuv&&(layer<1.5||layer==13.||layer==3.&&trim)&&(trim||an.y>.7); vec2 wm=uvm,lq; float ls,li,lw;
  { /* which way the ledge runs: the way u grows */ vec3 a=dFdx(vP),b=dFdy(vP),t=cross(b,ng)*dFdx(vU.x)+cross(ng,a)*dFdy(vU.x); bool X=abs(t.x)>abs(t.z); lq=vec2(X?vP.x:vP.z,an.y>.7?(X?vP.z:vP.x):vP.y); lw=length(vec2(X?a.x:a.z,X?b.x:b.z)); li=floor(lq.x/LEN); ls=lq.x-li*LEN; }
  vec2 sg=vec2(h11(li+.5)<.5?1.:-1.,fract(lq.y/.84+h11(li*3.1))*2.-1.); if(cut)uvm=vec2(.04+(sg.x>0.?ls:LEN-ls),.04+.42*abs(sg.y)); /* a piece of the texture without joints, another one for every stone */
  vec3 alb;float h,r,ao;vec2 nxy; sampleSurf(layer,uvm,alb,h,nxy,r,ao);
  alb*=vC; r*=vM.z; ao*=vAO; if(cut){ if(trim&&layer!=6.)metal=0.; ledge(lq,ls,li,sign(sg),distance(vP,uCam),lw,alb,r,nxy,ao); }
  if(an.y<.7)weather(wm,vP.y,vSeed,layer==9.?1.:metal,alb,r); else if(!cut&&(layer==5.||layer==11.||layer==3.))roofTop(vP,layer,alb,r,nxy,ao);
  vec3 n=bumpN(ng,vP,uvm,nxy);
  float d=distance(vP,uCam); r=clamp(sqrt(r*r+min(.18,d*.0006)*.4),.04,1.);
  vec3 fb;float F; gSun=sat(vSun)*graze(ng,n); vec3 c=shadeSolid(vP,ng,n,alb,r,metal,ao,ign(gl_FragCoord.xy+5.588*uFrame),fb,F);
  c+=alb*uEmis; emitG(c,n,r,F,fb,0.);
}`;
export const solidMat = (o = {}) => mat(SOLID_VS, SOLID_FS, { name: 'solid', defines: Object.assign({ TRACE: 1 }, o.moving ? { MOVING: 1 } : {}), side: o.side ?? THREE.FrontSide, uniforms: Object.assign({ uEmis: { value: o.emis || 0 }, uKit: KU.uKit, uPix: KU.uPix }, o.moving ? { uPrevModel: { value: new THREE.Matrix4() } } : {}) });

// ------------------------------------------------------------------ window and curtain-wall glass with interior mapping
const GLASS_VS = REAL + /* glsl */`
in vec4 aI; in vec4 aT; in vec4 aO; in vec4 aP; // aP: pane size xy, kind (0 vision, 1 spandrel, 2 storefront), room bays
out vec3 vP,vN,vL,vLD; out vec2 vU; flat out vec4 vI; flat out vec4 vT; flat out vec4 vPane; flat out vec2 vDim;
void main(){ ${SKIP}
  vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); mat3 im=mat3(instanceMatrix); vec3 sc=vec3(length(im[0]),length(im[1]),length(im[2])); mat3 R=mat3(im[0]/sc.x,im[1]/sc.y,im[2]/sc.z);
  vP=w.xyz; vN=R*normal; vU=uv; vI=aI; vT=aT; vPane=aP; vL=position*sc; vLD=(w.xyz-uCam)*R; vDim=vec2(sc.x,sc.y);
  vCur=uVP*w; vPrv=uPrevVP*w; gl_Position=uPV*w; }`;
export const INTERIOR = /* glsl */`
// ray/box room lookup behind a window. o: entry point in room space (x 0..W, y 0..H, z=0 at glass, -z inside)
vec3 room(vec3 o,vec3 d,vec3 dim,float seed,float litP,out float isLit){
  vec4 h=vec4(h31(seed*117.3),h11(seed*51.7)); isLit=step(h.x,litP);
  d=normalize(d); d=mix(vec3(-1),vec3(1),step(0.,d))*max(abs(d),vec3(2e-4)); vec3 inv=1./d; float tx=((d.x>0.?dim.x:0.)-o.x)*inv.x,ty=((d.y>0.?dim.y:0.)-o.y)*inv.y,tz=(-dim.z-o.z)*inv.z; float t=min(tx,min(ty,tz)); vec3 q=o+d*t;
  vec3 warm=mix(vec3(1.,.54,.21),vec3(1.,.78,.52),h.y); warm=mix(warm,vec3(.90,.96,1.),step(.90,h.z)); float pw=mix(.62,2.2,h.w*h.w)*isLit;
  vec3 wall=mix(vec3(.62,.57,.5),vec3(.40,.42,.42),step(.6,h.w)); vec3 c; vec2 cl=fract(vec2(q.x/1.8,q.z/2.1)); 
  float panel=step(.22,cl.x)*step(cl.x,.72)*step(.30,cl.y)*step(cl.y,.58);
  float fall=.35+.65*exp(-abs(q.z+dim.z*.5)*.18); 
  if(t==ty){ if(d.y>0.)c=mix(vec3(.55)*warm*pw*.55,warm*pw*5.*mix(.10,1.,smoothstep(.05,.42,d.y)),panel); else { float rug=step(.5,h11(floor(q.x/2.4)+floor(q.z/2.4)*7.+seed)); c=mix(vec3(.26,.24,.22),vec3(.17,.19,.22),rug)*warm*pw*1.15; } }
  else if(t==tz){ /* back wall in fields of 2.6 m: bare, picture, white board, book shelf, door */
    float wx=q.x/2.6+h.z,k=h12(vec2(floor(wx),seed*61.)),x=(fract(wx)-.5)*2.6; vec3 ck=h31(k*91.+seed); float sd=min(q.x,dim.x-q.x),occ=(.62+.38*smoothstep(0.,.7,sd))*(.70+.30*smoothstep(0.,.5,dim.y-q.y))*(.75+.25*smoothstep(0.,.35,q.y));
    vec3 a=wall*(.92+.16*vn2(q.xy*1.3+seed*7.)); a*=1.-.35*step(q.y,.12); vec2 b=abs(vec2(x,q.y-1.55));
    if(k<.24){ vec2 z=vec2(.30+.25*ck.x,.38); float fr=step(b.x,z.x)*step(b.y,z.y),mt=step(b.x,z.x-.03)*step(b.y,z.y-.03),in_=step(b.x,z.x-.11)*step(b.y,z.y-.11); vec3 art=mix(vec3(lum(ck)),ck,.35)*(.35+.5*step(.5,vn2(vec2(x,q.y)*3.+k*50.))); a=mix(a*(1.-.35*step(b.x,z.x+.03)*step(abs(q.y-1.52),z.y+.02)),vec3(.05),fr); a=mix(a,vec3(.66,.64,.60),mt); a=mix(a,art,in_); }
    else if(k<.38){ float in_=step(b.x,.95)*step(b.y,.55); float sc=step(.55,vn2(vec2(x*9.,floor(q.y/.13)*5.)+k*70.))*step(.35,fract(q.y/.13))*step(fract(q.y/.13),.5)*step(b.x,.75); a=mix(a,vec3(.72,.73,.74)*(1.-.45*sc),in_); a*=1.-.5*step(abs(b.y-.55),.015)*step(b.x,.96); }
    else if(k<.56){ float in_=step(b.x,.90)*step(q.y,1.95); vec2 g=vec2(x/.045,q.y/.36),f=fract(g); vec3 bk=h32(floor(g)+seed*17.); vec3 v=mix(vec3(lum(bk)),bk*vec3(1.,.7,.5),.45)*.42*step(f.y,.58+.3*bk.x)*step(.08,f.y)*step(.12,f.x)*step(.18,h12(floor(vec2(x/.32,g.y))+k))+.025; v=mix(v,vec3(.20,.13,.08),max(step(f.y,.08),step(.46,abs(fract(x/.9+.5)-.5)))); a=mix(a,v,in_); }
    else if(k<.72){ float in_=step(abs(x),.46)*step(q.y,2.12),fr=step(abs(x),.55)*step(q.y,2.2); a=mix(a,wall*.45,fr); a=mix(a,mix(vec3(.16,.10,.06),vec3(.30,.29,.27),step(.5,ck.x))*(.8+.4*q.y/2.1),in_); a=mix(a,vec3(.55),step(length(vec2(x-.37,q.y-1.02)),.035)); a=mix(a,vec3(.9)*(.5+.5*h.y),step(abs(x-.05),.10)*step(abs(q.y-1.55),.32)*step(.5,ck.y)); }
    c=a*warm*pw*(.55+.5*q.y/dim.y)*occ*1.12; }
  else c=wall*warm*pw*(.5+.4*q.y/dim.y)*fall*(1.-.35*step(q.y,.12))*(.75+.25*smoothstep(0.,.6,dim.z+q.z));
  /* a row of desks with real depth: top, front edge and legs, screens, chairs, people. Half of the rows face the window */
  if(d.z<0.&&h.x>.05){ float zd=-1.95-1.1*h.y,back=step(.5,h.z); vec3 wp=warm*pw; vec3 top=mix(vec3(.40,.28,.18),vec3(.60,.58,.55),step(.45,h.w));
    float ts=(.74-o.y)*inv.y; if(ts>0.&&ts<t){ vec3 m=o+d*ts; float cx=floor(m.x/1.6),fx=(fract(m.x/1.6)-.5)*1.6,dz=m.z-zd; if(abs(dz)<.38&&abs(fx)<.77&&h11(cx*3.1+seed)>.2){ t=ts; vec2 pc=vec2(fx,dz)/vec2(.23,.31)+.5; float pa=step(h12(floor(pc)+cx*7.+seed*3.),.26)*step(abs(fract(pc.x)-.5),.40)*step(abs(fract(pc.y)-.5),.42); c=mix(top,vec3(.72,.71,.68),pa)*wp*(1.-.45*exp(-dot(vec2(fx+.2,dz)*vec2(2.6,5.),vec2(fx+.2,dz)*vec2(2.6,5.))))*(d.y<0.?.95:.18); } }
    for(int i=0;i<3;i++){ float zl=i==0?zd+.38:i==1?zd+(back>.5?-.12:.10):zd+(back>.5?.78:-.72),tl=(zl-o.z)*inv.z; if(tl<=0.||tl>=t)continue; vec3 m=o+d*tl; float cx=floor(m.x/1.6),fx=(fract(m.x/1.6)-.5)*1.6; vec4 k=vec4(h31(cx+seed*77.),h11(cx*3.1+seed)); if(k.w<=.2)continue;
      if(i==0){ float e=step(abs(m.y-.72),.022)*step(abs(fx),.77),l=step(m.y,.70)*step(abs(abs(fx)-.73),.025),mo=step(abs(m.y-.52),.18)*step(abs(fx),.70)*(1.-back); if(e+l+mo>.5){ t=tl; c=(e>.5?top*.8:l>.5?vec3(.10):top*.42*(.6+.8*m.y))*wp*.7; } }
      else if(i==1){ vec2 b=vec2(abs(abs(fx+.08)-.29*step(.5,k.x))-.0,m.y-1.07); float w=k.x>.5?.265:.31,sc=step(b.x,w)*step(abs(b.y),.175),st=step(b.x,.025)*step(abs(m.y-.82),.09)+step(b.x,.11)*step(abs(m.y-.75),.012); if(sc+st>.5&&k.z>.12){ t=tl; vec3 v=vec3(.045,.047,.05)*wp*(.8+1.5*(m.y-.8)); if(sc>.5&&back>.5&&b.x<w-.014&&abs(b.y)<.158&&k.w>.35){ float ln=step(.4,fract(m.y/.031))*step(fract(fx*1.9+floor(m.y/.031)*.37),.45+.5*h12(vec2(floor(m.y/.031),cx))); v=mix(vec3(.10,.16,.26),vec3(.62,.68,.74),mix(.35,.9,step(.5,k.y))*(1.-.55*ln))*.42*isLit; } else if(sc>.5)v*=1.+.6*step(length(vec2(b.x,b.y)),.02); c=v; } }
      else { float up=step(.90,k.y)*.42,y=m.y-up,x=fx+.02+.16*(k.z-.5); float sho=smoothstep(1.225,1.10,y),w=mix(.055,.215,sho)-.035*smoothstep(1.0,.7,y); bool per=k.y>.46; float tor=per?step(abs(x),w)*step(y,1.235)*step(.44,y):0.,hx=length(vec2(x,y-1.355)*vec2(1.42+.9*max(1.33-y,0.)*3.,1.)),hd=per?step(hx,.128):0.,leg=per&&up>0.?step(abs(abs(x)-.085),.07)*step(y,.46):0.;
        float ch=up>0.?0.:step(length(max(abs(vec2(fx,m.y-.82))-vec2(.17,.20),0.)),.06)+step(abs(fx),.03)*step(abs(m.y-.35),.28); bool front=back>.5; if(ch>.5&&(front||tor+hd<.5)){ t=tl; c=mix(vec3(.05,.052,.056),vec3(.16,.17,.19),step(.5,h.x))*wp*(.55+.45*sqrt(max(1.-fx*fx*17.,0.)))*(.6+.7*(m.y-.5)); }
        else if(tor+hd+leg>.5){ t=tl; vec3 sh=k.x<.35?vec3(.50,.52,.55):k.x<.6?vec3(.10,.13,.20):k.x<.8?vec3(.045,.045,.05):vec3(.32,.16,.12),sk=mix(vec3(.46,.29,.20),vec3(.17,.09,.055),step(.6,fract(k.z*7.))),hr=mix(vec3(.035,.022,.015),vec3(.20,.12,.06),step(.65,fract(k.x*9.)));
          if(hd>.5){ /* ceiling light: bright brow and nose, eyes, mouth and jaw in shade, head turned a little */ float tn=k.z-.5,xf=x-tn*.055,ax=abs(xf),cap=front?step(1.27,y):smoothstep(-.008,.008,y-1.436+14.*xf*xf+.5*tn*x);
            float fc=(.62+.62*smoothstep(1.24,1.44,y))*(1.-.62*exp(-(ax-.036)*(ax-.036)*2600.-(y-1.372)*(y-1.372)*5200.))*(1.-.45*exp(-xf*xf*1300.-(y-1.292)*(y-1.292)*15000.))*(1.+.35*exp(-xf*xf*9000.-(y-1.352)*(y-1.352)*1400.))*(1.-.45*smoothstep(-.02,.09,x*sign(tn)));
            c=mix(mix(vec3(lum(sk)),sk,.8)*fc,hr*(.5+.9*smoothstep(1.38,1.49,y)),cap)*(.55+.45*sqrt(max(1.-hx*hx*61.,0.))); } else if(leg>.5&&tor<.5)c=vec3(.04,.042,.055)*.8; else { float r=x/w; c=mix(sh,sk,step(1.175,y)*step(abs(x),.07))*(.45+.55*sqrt(max(1.-r*r,0.)))*(.62+.55*smoothstep(.6,1.2,y)); c*=(1.-.45*smoothstep(.022,.0,abs(abs(x)-.150+.03*(y-.9)))*step(y,1.10))*(.80+.40*vn2(vec2(x*11.+k.x*40.,y*7.-abs(x)*9.)))*(1.-.72*smoothstep(1.150,1.20,y)*step(abs(x),.075)); if(!front)c=mix(c,k.x>.35&&k.x<.8?vec3(.26,.25,.24):c,smoothstep(.006,-.006,abs(x+.01)-.030*smoothstep(.98,1.18,y))*step(y,1.18)); }
          c*=wp*.95; } } } }
  return c+wall*.010; }
`;
// Everything about a pane except the ray it reflects: normal, Fresnel, dirt, and what is seen through it. Shared by the real panes and the flat walls.
// I: bay, storey, seed, module width. T4: tint, .w > .5 curtain wall. Pn: pane size, kind, bays per room. Lp: position in the bay. far: 0 sharp .. 1 only the average of many windows
export const GLASS = /* glsl */`
vec3 deck(vec3 o,vec3 d,vec3 dim,float seed){ // parking deck: slab, strip lights, the tops of parked cars
  d=mix(vec3(-1),vec3(1),step(0.,d))*max(abs(d),vec3(2e-4)); vec3 iv=1./d; float ty=((d.y>0.?dim.y:0.)-o.y)*iv.y,tz=(-dim.z-o.z)*iv.z,t=min(ty,tz); vec3 q=o+d*t,l=vec3(1.,.93,.80); float on=step(.12,h11(seed*3.1));
  vec2 g=vec2(abs(fract(q.x/2.9)-.5)*2.9,abs(fract(q.z/6.)-.5)*6.); vec3 c=vec3(.17,.165,.155)*l*(.35+.65*exp(-g.y*.5)); if(t==ty&&d.y>0.)c=mix(c*.8,l*4.5*on,step(g.x,.07)*step(g.y,1.)); else if(t==ty)c*=.5;
  for(int i=0;i<2;i++){ float zt=(-1.6-float(i)*6.5-o.z)*iv.z; vec3 m=o+d*zt; if(zt<t&&m.y<1.5){ float k=floor(m.x/2.75),r=h12(vec2(k,seed*31.+float(i))),x=abs(fract(m.x/2.75)-.5)*2.75; if(r<.72){ float cab=step(x,.62)*step(m.y,1.42),bod=step(x,.92)*step(m.y,.86); vec3 pc=r<.2?vec3(.5):r<.4?vec3(.05):r<.55?vec3(.14,.17,.24):vec3(.26,.05,.04); if(cab+bod>.5){ c=bod>.5?pc*l*.30:mix(vec3(.02),pc*l*.3,step(.54,x)+step(1.34,m.y)); t=zt; } } } }
  return c*(.55+.6*on); }
float slab(vec3 o,vec3 iv,vec3 a,vec3 b,out vec3 n){ vec3 t0=(a-o)*iv,t1=(b-o)*iv,l=min(t0,t1),h=max(t0,t1); float e=max(l.x,max(l.y,l.z)),f=min(h.x,min(h.y,h.z)); n=e==l.x?vec3(1,0,0):e==l.y?vec3(0,1,0):vec3(0,0,1); return f>e&&e>0.?e:1e5; }
/* entrance hall of a big building: stone walls washed with light from a cove, lifts at the back, a desk, a polished floor, a few people */
vec3 hall(vec3 o,vec3 d,vec3 dim,float seed){
  vec4 h=vec4(h31(seed*37.7),h11(seed*91.3)); d=mix(vec3(-1),vec3(1),step(0.,d))*max(abs(d),vec3(2e-4)); vec3 iv=1./d; float tx=((d.x>0.?dim.x:0.)-o.x)*iv.x,ty=((d.y>0.?dim.y:0.)-o.y)*iv.y,tz=(-dim.z-o.z)*iv.z,t=min(tx,min(ty,tz)); vec3 n=t==tx?vec3(1,0,0):t==ty?vec3(0,1,0):vec3(0,0,1),nd;
  vec3 stone=h.x<.3?vec3(.52,.44,.34):h.x<.55?vec3(.11,.14,.12):h.x<.8?vec3(.26,.14,.07):vec3(.58,.56,.53),warm=mix(vec3(1.,.72,.42),vec3(1.,.88,.70),h.y); float cx=dim.x*(.35+.3*h.z),id=0.;
  float td=slab(o,iv,vec3(cx-1.7,0.,-dim.z*.62-.75),vec3(cx+1.7,1.12,-dim.z*.62),nd); if(td<t){ t=td; n=nd; id=1.; }
  vec3 q=o+d*t; float mir=0.; if(id<.5&&n.y>.5&&d.y<0.){ /* the floor mirrors the back wall */ mir=.10+.55*pow(1.-min(abs(d.y),1.),4.); }
  vec3 c; float cove=exp(-(dim.y-q.y)*.55);
  if(id>.5){ float top=step(1.06,q.y); c=mix(stone.zyx*.5+.04,vec3(.5,.47,.42),top)*warm*(n.y>.5?1.2:.55+.35*q.y); c+=warm*.9*step(abs(q.y-.10),.03)*step(.5,n.z); }
  else if(n.y>.5&&d.y>0.){ vec2 g=abs(fract(vec2(q.x/2.4+h.x,q.z/2.6))-.5); c=vec3(.16,.14,.12)*warm+warm*7.*step(g.x,.045)*step(g.y,.36); }
  else if(n.y>.5){ vec2 g=abs(fract(q.xz/1.2)-.5); float v=vn2(q.xz*1.7+seed*9.); vec3 f=mix(vec3(.30,.27,.23),stone*.55,step(.78,h.w)*.8+.2)*(.75+.5*v)*(1.-.35*step(.485,max(g.x,g.y))); float sh=1.; for(int i=0;i<2;i++){ float zp=-1.7-float(i)*2.3-h.y,k=floor(q.x/1.9),r=h12(vec2(k,seed*53.+float(i)*7.)); if(r<.34){ vec2 e=vec2((fract(q.x/1.9)-.35-.3*fract(r*17.))*1.9,q.z-zp); sh*=1.-.75*exp(-dot(e*vec2(3.6,3.2),e*vec2(3.6,3.2)))-.2*exp(-dot(e,e)*2.); } } sh*=.55+.45*smoothstep(0.,1.1,min(min(q.x,dim.x-q.x),dim.z+q.z)); c=f*.72*warm*(.42+.38*exp(-abs(q.z+2.)*.25))*sh+mir*warm*(stone*.9+.25)*(.35+.6*exp(-abs(q.z)*.12)); }
  else { vec2 m=vec2(n.z>.5?q.x:q.z,q.y),g=abs(fract(m/vec2(1.8,1.35)+.5*vec2(0.,h.y))-.5); float v=fbm2(m*vec2(.9,1.6)+seed*17.); c=stone*(.72+.6*v)*(1.-.4*step(.488,max(g.x,g.y)))*warm*(.30+1.9*cove+.25*exp(-abs(m.y-2.4)*1.2));
    if(n.z>.5){ float lx=(fract(m.x/3.4+h.z)-.5)*3.4,dr=step(abs(lx),.62)*step(m.y,2.35),fr=step(abs(lx),.78)*step(m.y,2.55)*(1.-dr); vec3 br=mix(vec3(.62,.44,.22),vec3(.50,.51,.52),step(.5,h.w)); c=mix(c,br*warm*(.35+.5*pulse(abs(lx)*1.6,.1,.75,.1))*(1.-.7*step(abs(lx),.012)),dr); c=mix(c,br*.35*warm,fr); c+=warm*2.2*step(length(vec2(lx-.0,m.y-2.72)*vec2(1.,1.8)),.12); } }
  /* people, two rows */
  for(int i=0;i<2;i++){ float zp=-1.7-float(i)*2.3-h.y,tp=(zp-o.z)*iv.z; if(tp<t){ vec3 m=o+d*tp; float k=floor(m.x/1.9),r=h12(vec2(k,seed*53.+float(i)*7.)),x=(fract(m.x/1.9)-.35-.3*fract(r*17.))*1.9,sc=.94+.12*fract(r*29.); vec2 b=vec2(x,m.y/sc); if(r<.34&&abs(b.x)<.35&&b.y<1.8){ float leg=step(abs(abs(b.x+.05*(b.y-.8)*sign(b.x))-.075),.066)*step(b.y,.86),tor=step(abs(b.x),.235-.05*smoothstep(1.2,.85,b.y)-.12*smoothstep(1.36,1.5,b.y))*step(.80,b.y)*step(b.y,1.49),hd=step(length((b-vec2(.01,1.62))*vec2(1.25,1.)),.125); if(leg+tor+hd>.5){ vec3 cl=mix(vec3(.035,.04,.055),vec3(.22,.17,.12),step(.55,fract(r*41.))); c=(hd>.5?mix(vec3(.05,.03,.02),vec3(.42,.27,.19),step(b.y,1.65)):leg>.5&&tor<.5?vec3(.03,.032,.045):cl)*warm*(.42+.5*smoothstep(.2,1.6,b.y))*(.35+.75*sqrt(max(1.-b.x*b.x*(hd>.5?90.:19.),0.)))*(1.-.4*step(abs(abs(b.x)-.155),.007)*step(b.y,1.35)*step(.8,b.y)); t=tp; } } } }
  return c; }
void glassBody(vec3 P,vec3 ng,vec3 rd,vec2 uv,vec4 I,vec4 T4,vec4 Pn,vec3 Lp,vec3 LD,vec2 Dm,float fwy,float far,out vec3 body,out vec3 n,out vec3 F,out vec3 f0,out float rough,out float dirt){
  float curtain=step(.5,T4.w); float paneId=h12(I.xy*vec2(1.7,2.3)+I.z*57.+floor(Pn.xy*13.)+Pn.z*3.);
  // structural warp: each pane sits a hair out of plane and bows with its seals
  /* Panes are flat to a millimetre or two. So what they mirror is clear inside each pane, a little stretched or squeezed by its bow, and jumps in a straight line to the next one */
  vec2 tilt=(h22(I.xy*1.31+I.z*91.+Pn.xy)-.5)*.0064,bow=(uv-.5)*vec2(.0085,.0060)*(paneId*1.7-.6); bow.x+=(uv.y-.5)*(fract(paneId*31.)-.5)*.0034;
  vec2 w=(tilt+bow+vec2(0.,sin(Lp.y*11.+paneId*40.)*.00045))*(1.-far)*(1.-far)*(1.-far); /* gone before a pane is as small as a pixel */
  vec3 T=normalize(cross(vec3(0,1,0),ng)); n=normalize(ng+T*w.x+vec3(0,1,0)*w.y);
  float nv=max(dot(n,-rd),.0); f0=curtain>.5?mix(vec3(lum(T4.rgb)),T4.rgb,.55)*.36+.07:vec3(.06); /* coated glass tints what it mirrors only a little: lamps stay warm in it */ F=f0+(1.-f0)*pow(1.-nv,5.);
  float grime=vn2(vec2(Lp.x*2.7+I.x*3.1,Lp.y*.12+I.y*1.1+I.z*9.))*.6+.4*vn2(P.zy*3.); float edge=1.-smoothstep(.0,.07,min(min(uv.x,1.-uv.x)*Pn.x,min(uv.y,1.-uv.y)*Pn.y)); dirt=mix(sat(smoothstep(.45,.95,grime)*.55+edge*.35),.18,far);
  rough=mix(.018,.10,dirt);
  float lit=0.; vec3 day=ambient(P,ng)/PI; bool store=Pn.z>1.5&&Pn.z<2.5,lobby=Pn.z>3.5&&Pn.z<4.5;
  if(Pn.z>.5&&Pn.z<1.5){ body=T4.rgb*T4.rgb*.055*day; }
  else if(Pn.z>4.5)body=vec3(1.,.74,.40)*(.75+.35*uv.y+.4*paneId); /* floodlit from inside: crowns and clocks */
  else {
    float nb=Pn.w; float bay=floor(I.x/nb),W=Dm.x*abs(I.w); float seed=h13(vec3(bay,I.y,floor(I.z*991.)))+.013; vec3 dim=vec3(W*nb,Dm.y*(curtain>.5?3.9:3.6)-.45,4.2+3.*h11(seed*7.)); if(store)dim.y=4.4; if(lobby)dim=vec3(W*nb,Dm.y*4.7,8.5);
    vec3 o=vec3(Lp.x+mod(I.x,nb)*W,clamp(Lp.y-.15,.02,dim.y-.02),0.); /* who is still at work: offices keep or leave whole storeys, two or three of them together, flats decide one by one */
    float high=.62+.75*smoothstep(.22,.75,-rd.y); /* from above one sees lit floors and desks, not lamps: they carry the picture there */
    float ten=h12(vec2(floor((I.y+floor(I.z*77.))*(I.z>.5?.5:.34)),I.z*613.)),own=curtain>.5||nb>1.5?1.:.35,litP=Pn.z>1.5?.97:clamp(.36+.12*sin(I.z*40.)+own*(ten*ten*1.25-.42),.05,.93); 
    if(Pn.z>2.5&&Pn.z<3.5){ body=deck(vec3(o.x,Lp.y,0.),normalize(LD),vec3(W*nb,2.72*Dm.y,15.),seed); F=vec3(0); rough=.5; dirt=0.; }
    #ifndef NOSHOP
    else if(store)body=shop(o,normalize(LD+vec3(0,0,-1e-4)),dim,seed,Lp,Pn.xy,uv);
    #else
    else if(store){ float ty=h11(seed*7.7); vec3 warm=ty<.35?vec3(1.,.90,.74)*1.75:ty<.60?vec3(1.,.78,.54)*1.55:ty<.82?vec3(1.,.60,.30)*1.75:vec3(.90,.97,1.)*1.8; float sh=vn2(vec2(o.x*2.3,floor(o.y*2.5)*7.)+seed*40.); body=warm*mix(.05+.30*sh*step(.18,fract(o.y*2.5)),.34,smoothstep(2.4,3.1,o.y))*mix(1.,.8,far); }
    #endif
    else if(lobby)body=hall(o,normalize(LD+vec3(0.,0.,-1e-4)),dim,floor(I.z*991.)*.0137+.07)*1.15;
    else body=room(o,LD,dim,seed,litP,lit)*high;
    // roller shades / venetian blinds hang just inside the pane
    float b=h12(I.xy+I.z*13.+floor(Pn.x*7.)); float drop=b<(curtain>.5?.80:.42)?0.:fract(b*13.7)*.85; if(Pn.z>1.5)drop=0.; float yy=1.-uv.y; float sh=smoothstep(drop+.004,drop-.004,yy)*step(.001,drop);
    float slat=mix(1.,.55+.45*pulse(Lp.y/.055,.12,.88,fwy/.055),step(.7,b)); vec3 cloth=mix(vec3(.60,.55,.46),vec3(.34,.36,.37),fract(b*7.))*(curtain>.5?.62:1.); 
    /* daylight has to pass the tinted pane twice before a blind in a dark room shows */ body=mix(body,cloth*(day*(curtain>.5?.20:.42)+/* lamps light a blind from above, desks and people stand dark before it */ vec3(1.,.60,.27)*lit*.52*(.50+.72*uv.y)*(1.-.55*(1.-uv.y)*smoothstep(.42,.66,vn2(vec2(Lp.x*1.9+I.x*7.3,Lp.y*1.2+I.y*5.1)))))*slat,sh*.94);
    if(far>0.&&Pn.z<1.5)body=mix(body,vec3(1.,.66,.34)*litP*(curtain>.5?AVGC:AVGM)*2.4*high+vec3(.008),far);
    if(Pn.z<2.5||lobby)body*=curtain>.5?mix(vec3(1),T4.rgb*1.2,.34)*.84:vec3(.95);
  }
  body+=dirt*vec3(.080,.076,.068)*day; /* dust in daylight; the caller adds the sun */
}
`;
const GLASS_FS = INTERIOR + /* glsl */`// storefronts: delis, boutiques, restaurants, pharmacies
vec3 shelfWall(vec2 m,float seed,float k,vec3 warm,float sat_,float bright){ vec2 g=vec2(m.x/.15,m.y/.40),id=floor(g),f=fract(g); vec3 q=h32(id+seed*31.+k*7.); float grp=floor(m.x/.62); vec3 hue=h32(vec2(grp,id.y)+seed*13.); hue.g=min(hue.g,.35+.65*hue.r+.1); hue.b=min(hue.b,.25+.6*max(hue.r,hue.g)); vec3 goods=mix(hue*vec3(1.,.82,.62),vec3(lum(hue))*vec3(1.05,.95,.84),sat_); goods=mix(goods,q,.10); goods=mix(vec3(lum(goods))*vec3(1.08,.96,.80),goods,.42+.4*step(.86,q.z)); goods*=goods; goods*=vec3(1.05,.95,.80); 
  float item=smoothstep(.02,.10,f.x)*smoothstep(1.,.92,f.x)*step(.09,f.y)*step(f.y,.50+.36*hue.x+.08*q.x); float lab=step(.25,f.x)*step(f.x,.75)*step(.22,f.y)*step(f.y,.42); goods=mix(goods,vec3(.55,.52,.46),lab*step(.4,q.z)); float shade=mix(.45,1.1,f.y); vec3 c=mix(vec3(.035,.03,.026)*shade,goods*.8+.02,item); c+=vec3(.5,.45,.36)*step(f.y,.07); return c*warm*bright; }
// everything in a shop is a solid, because the camera looks down through the glass and flat cut-outs would vanish
float boxT(vec3 o,vec3 iv,vec3 a,vec3 b,out vec3 n){ vec3 t0=(a-o)*iv,t1=(b-o)*iv,lo=min(t0,t1),hi=max(t0,t1); float e=max(lo.x,max(lo.y,lo.z)),f=min(hi.x,min(hi.y,hi.z)); n=e==lo.x?vec3(1,0,0):e==lo.y?vec3(0,1,0):vec3(0,0,1); return f>e&&e>0.?e:1e5; }
float ellT(vec3 o,vec3 d,vec3 c,vec3 r){ o=(o-c)/r; d/=r; float a=dot(d,d),b=dot(o,d),h=b*b-a*(dot(o,o)-1.); return h<0.?1e5:(-b-sqrt(h))/a; }
// fixture i of a shop of kind K (0 deli, 1 boutique, 2 restaurant, 3 pharmacy)
void fixture(int i,int K,vec3 dim,vec4 h,out vec3 a,out vec3 b){ float N=clamp(floor(dim.x/2.3),1.,4.),x=(float(i)+.5)*dim.x/N; a=b=vec3(0,-9,0);
  if(K==0||K==3){ if(i<4){ if(float(i)<N){ a=vec3(x-.40,0,-dim.z+1.); b=vec3(x+.40,1.42,-1.75); } } else if(i==4){ a=vec3(.35,.0,-1.02); b=vec3(dim.x*(.55+.3*h.x),.82,-.22); } else { a=vec3(dim.x-1.5,0,-2.5); b=vec3(dim.x-.75,1.05,-1.15); } }
  else if(K==1){ if(i<4){ if(float(i)<N){ float z=-2.1-1.1*h11(float(i)+h.x*31.); a=vec3(x-.62,.70,z-.40); b=vec3(x+.62,.84,z+.40); } } else if(i==4){ a=vec3(.25,0,-1.0); b=vec3(dim.x-.25,.26,-.14); } else { a=vec3(dim.x*.3,0,-dim.z+.5); b=vec3(dim.x*.3+1.7,1.05,-dim.z+1.1); } }
  else { if(i<4){ if(float(i)<N){ a=vec3(x-.42,.70,-1.22); b=vec3(x+.42,.76,-.42); } } else if(i==4){ a=vec3(.2,0,-dim.z+1.1); b=vec3(dim.x-.9,1.10,-dim.z+1.65); } else { a=vec3(dim.x*.5-.42,.70,-2.95); b=vec3(dim.x*.5+.42,.76,-2.15); } } }
float sg(vec2 p,vec2 a,vec2 b){ p-=a; b-=a; return length(p-b*sat(dot(p,b)/dot(b,b))); }
vec3 shop(vec3 o,vec3 d,vec3 dim,float seed,vec3 lp,vec2 ps,vec2 uv){ float ty=h11(seed*7.7); int K=ty<.35?0:ty<.60?1:ty<.82?2:3; vec4 h=vec4(h31(seed*19.),h11(seed*41.));
  vec3 warm=K==0?vec3(1.,.90,.74):K==1?vec3(1.,.78,.54):K==2?vec3(1.,.60,.30):vec3(.90,.97,1.); float br=K==0?1.75:K==1?1.55:K==2?1.75:1.8;
  d=mix(vec3(-1),vec3(1),step(0.,d))*max(abs(d),vec3(2e-4)); vec3 iv=1./d,wt=(mix(vec3(0,0,-dim.z),vec3(dim.x,dim.y,1.),step(0.,d))-o)*iv; float t=min(wt.x,min(wt.y,wt.z)); vec3 n=t==wt.x?vec3(1,0,0):t==wt.y?vec3(0,1,0):vec3(0,0,1);
  int id=-1; vec3 fa=vec3(0),fb=vec3(1); for(int i=0;i<6;i++){ vec3 a,b,m; fixture(i,K,dim,h,a,b); float e=boxT(o,iv,a,b,m); if(e<t){ t=e; n=m; id=i; fa=a; fb=b; } }
  // customers, diners or mannequins: legs, torso, head
  vec4 pr=vec4(0); float part=-1.; for(int j=0;j<5;j++){ vec4 q=vec4(h32(vec2(float(j)*3.1,seed*77.)),h12(vec2(float(j)+3.,seed*57.))); if(q.w>(K==2?.86:K==1?.80:.62))continue; float N=clamp(floor(dim.x/2.3),1.,4.); vec3 c=vec3(q.x*(dim.x-1.)+.5,0,-1.35-q.y*(dim.z-2.6)); float sit=0.;
    if(K==1&&j<4)c=vec3((float(j)+.35+.3*q.x)*dim.x/4.,.26,-.55); if(K==2&&j<4){ float s=j%2==0?-1.:1.; c=vec3((mod(floor(float(j)*.5)+floor(q.y*2.),N)+.5)*dim.x/N+s*.62,0,-.82); sit=.42; }
    if(ellT(o,d,c+vec3(0,.92-sit*.7,0),vec3(.36,1.05,.24))>=t)continue; float sw=.03*(q.z-.5);
    for(int g=0;g<7;g++){ float sg_=g%2==0?-1.:1.; vec3 ce=g==0?vec3(0,1.29-sit,0):g==1?vec3(0,1.64-sit,.01):g==2?vec3(0,1.00-sit,0):g<5?vec3(sg_*.082,.48-sit*.4,sg_*sw):vec3(sg_*(.225+.02*q.x),1.13-sit,.02-sg_*sw*1.5),ra=g==0?vec3(.195,.215,.115):g==1?vec3(.082,.118,.098):g==2?vec3(.150,.20,.115):g<5?vec3(.078,.52-sit*.4,.085):vec3(.048,.31,.055); ce+=c;
      float e=ellT(o,d,ce,ra); if(e<t&&e>0.){ t=e; n=normalize((o+d*e-ce)/(ra*ra)); part=g==1?2.:g>2&&g<5?0.:1.; id=9; pr=q; } } }
  vec3 p=o+d*t; vec2 lg=fract(p.xz/vec2(1.55,1.7)+h.xy)-.5; float pool=.50+.85*exp(-dot(lg,lg)*10.); float up=n.y; vec3 alb=vec3(.3); bool stock=false; vec2 sc=vec2(0); float em=0.;
  if(id==9){ vec3 cl=vec3(.05,.055,.07)+.30*pr.xyz*pr.xyz*pr.y; cl=mix(vec3(lum(cl)),cl,.55); alb=part>1.5?(K==1?vec3(.55,.52,.48):mix(vec3(.10,.06,.04),vec3(.45,.27,.18),step(n.y,.35))):part>.5?cl:K==1?mix(vec3(.30,.26,.20),vec3(.05,.055,.075),step(.5,fract(pr.x*13.))):vec3(.05,.055,.075); up=n.y*.5+.5; alb*=.55+.45*sat(n.z+.35); }
  else if(id<0){
    if(n.y>.5&&d.y<0.){ vec2 f=p.xz; float ao=1.; for(int i=0;i<6;i++){ vec3 a,b; fixture(i,K,dim,h,a,b); if(b.y<0.)continue; vec2 e=max(abs(f-(a.xz+b.xz)*.5)-(b.xz-a.xz)*.5,0.); ao*=mix(a.y>.1?.45:.25,1.,smoothstep(0.,a.y>.1?.30:.55,length(e))); }
      if(K==0){ vec2 g=f/.45; float ck=mod(floor(g.x)+floor(g.y),2.); vec2 e=abs(fract(g)-.5); alb=mix(vec3(.26,.25,.23),vec3(.10,.10,.105),ck*step(.45,h.y))*(1.-.45*step(.475,max(e.x,e.y))); } else if(K==3)alb=vec3(.25,.26,.27)*(1.-.25*step(.48,max(abs(fract(f.x/.6)-.5),abs(fract(f.y/.6)-.5)))); else { float r=floor(f.x/.14); float s=h12(vec2(r,floor(f.y/1.3+h11(r)*3.))); alb=(K==1?vec3(.27,.18,.11):vec3(.11,.062,.036))*(.65+.6*s)*(1.-.5*step(.93,fract(f.x/.14))); }
      alb*=(.75+.5*vn2(f*2.3))*ao; float edge=min(min(f.x,dim.x-f.x),dim.z+f.y); alb*=mix(.5,1.,smoothstep(0.,.6,edge)); em=.22*exp(-dot(lg,lg)*60.)*ao; }
    else if(n.y>.5){ /* suspended ceiling: tiles, a duct, lamps that light the tiles around them */ vec2 g=abs(lg),q=abs(fract(p.xz/.6)-.5); float dc=abs(p.z+dim.z*(.3+.3*h.w))-.24; alb=vec3(K==0||K==3?.21:.10)*(1.-.45*step(.475,max(q.x,q.y)))*(.55+.5*exp(-dot(g,g)*7.)); if(dc<0.)alb=vec3(.16)*(.55+1.6*abs(dc)); else alb*=.6+.4*smoothstep(0.,.3,dc); em=step(max(g.x*1.55,g.y*1.7),.22)*2.6; }
    else { vec2 m=vec2(n.x>.5?p.z:p.x,p.y); pool=.8; up=.55; if((K==0||K==3)&&m.y<2.35){ stock=true; sc=m; } else if(K==1){ float rl=step(abs(m.y-1.30),.52)*step(.30,fract(m.x/1.9+h.z)); vec3 q=h32(vec2(floor(m.x/.07),seed)); vec3 cl=mix(vec3(lum(q)),q,.25)*lum(q)*.7; alb=mix(vec3(.36,.31,.26),cl*(.5+.9*abs(fract(m.x/.07)-.5)),rl); } else if(K==2){ if(n.z>.5&&m.y>1.15&&m.y<2.5){ stock=true; sc=m*vec2(1.7,1.1); } else { float sx=(fract(m.x/1.8+h.z)-.5)*1.8; vec2 fr=vec2(abs(abs(sx)-.9),abs(m.y-1.95)); alb=mix(vec3(.13,.06,.035),vec3(.17,.10,.065),step(1.1,m.y))*(1.-.4*step(.94,fract(m.x/.55))*step(m.y,1.1)); vec3 q=h32(vec2(floor(m.x/1.8+h.z+.5),seed*3.)); float in_=step(fr.x,.34)*step(fr.y,.44); alb=mix(alb,vec3(.03),in_); alb=mix(alb,mix(vec3(lum(q)),q,.4)*.35+.05,in_*step(fr.x,.27)*step(fr.y,.37)); vec2 w=vec2(sx,m.y-2.15); em=.55*exp(-dot(w*vec2(1.7,1.),w*vec2(1.7,1.))*2.2)*(1.-in_*.6)+3.*smoothstep(.10,.07,length(w*vec2(1.3,.7))); pool=.5; } } else { /* above the shelves: a coloured band with the names of the departments, boxes in store on top */ float y=m.y-2.42,wx=m.x/1.7+h.z,bx=floor(m.x/.52),bh=.16+.34*h11(bx*3.7+seed*9.); vec3 hue=mix(vec3(.05,.13,.09),mix(vec3(.30,.05,.035),vec3(.04,.08,.20),step(.4,h.w)),step(.3,h.z)); alb=vec3(.27,.26,.24)*(.55+.45*smoothstep(dim.y,dim.y-1.1,m.y)); if(y>0.&&y<.46){ float tx=step(abs(y-.23),.075)*step(abs(fract(wx)-.5),.16+.16*h11(floor(wx)+seed))*step(.3,vn2(vec2(m.x*17.,floor(wx)))); alb=mix(hue,vec3(.62,.60,.55),tx); } else if(y>.46&&y-.46<bh&&h11(bx+seed*5.)<.55)alb=vec3(.30,.22,.14)*(.5+.5*h11(bx*7.1))*(1.-.5*step(.44,abs(fract(m.x/.52)-.5))); } }
  } else if(n.y>.5){ vec2 f=p.xz-fa.xz; pool*=1.15;
    if((K==0||K==3)&&id==4){ vec2 g=f/vec2(.44,.40),c=floor(g),r=abs(fract(g)-.5); float kq=h12(c+seed*9.); vec3 fr=kq<.2?vec3(.62,.05,.03):kq<.4?vec3(.70,.27,.03):kq<.55?vec3(.62,.50,.06):kq<.78?vec3(.16,.30,.05):kq<.9?vec3(.30,.05,.12):vec3(.45,.36,.22); if(K==3)fr=mix(vec3(.5,.52,.54),fr*fr+vec3(.1,.13,.2),.45); vec2 k=fract(f/.075+vec2(0,.5*mod(floor(f.x/.075),2.)))-.5; float bl=sqrt(sat(1.-dot(k,k)*3.6)); alb=mix(fr*(.12+.95*bl)*(.75+.5*h12(floor(f/.075))),vec3(.16,.10,.055),step(.45,max(r.x,r.y))); }
    else if(K==1&&id<4){ vec2 g=f/vec2(.31,.40),r=abs(fract(g)-.5); vec3 q=h32(vec2(floor(g)+seed*5.)); vec3 cl=mix(vec3(lum(q)),q,.35)*(.15+.6*q.x); alb=mix(cl,vec3(.24,.15,.09),step(.38,max(r.x,r.y))); }
    else if(K==2&&id!=4){ vec2 e=f-(fb.xz-fa.xz)*.5; float pl=min(length(e-vec2(.22,0)),length(e+vec2(.22,0))); alb=mix(vec3(.20,.10,.055),vec3(.62,.60,.55),step(pl,.125)); alb=mix(alb,vec3(.35,.14,.05),step(pl,.07)); float cd=length(e); em=3.*smoothstep(.035,.015,cd)+.30*exp(-cd*9.); }
    else if(id<4){ vec2 g=f/vec2(.27,.34); float q=h12(floor(g)+seed*3.); alb=q<.55?vec3(.36,.25,.15)*(.6+.6*q):vec3(.10,.10,.105); alb*=1.-.6*step(.44,max(abs(fract(g.x)-.5),abs(fract(g.y)-.5))); }
    else alb=vec3(.17,.12,.085)*(.8+.4*vn2(f*vec2(3.,22.))); }
  else { up=.42; if((K==0||K==3)&&id<4){ stock=true; sc=vec2(n.x>.5?p.z:p.x,p.y+.02); pool*=.95; } else if(K==0||K==3)alb=vec3(.20,.13,.08)*(1.-.5*step(.9,fract(p.y/.14))); else alb=vec3(.16,.10,.065); }
  vec3 c=stock?shelfWall(sc,seed,float(id)+2.,warm,.30,br*pool*.80):alb*warm*br*pool*(.42+.80*up); c+=warm*em; c*=.55+.45*exp(p.z*.11);
  // pendant lamps in the window
  if(K==1||K==2){ float tz=(-.80-o.z)*iv.z; vec3 m=o+d*tz; if(tz<t){ vec2 l=vec2((fract(m.x/1.35+h.x)-.5)*1.35,m.y-(K==2?2.15:2.7)); c=mix(c,warm*6.5,smoothstep(.078,.055,length(l))); c*=1.-.8*step(abs(l.x),.007)*step(.07,l.y); } }
  // bills on the glass: a picture, a headline and fine print, all muted
  if(ps.y>1.5){ vec2 q=uv*ps,ce=vec2(.72,.98),pid=floor(vec2(q.x,lp.y)/ce),f=vec2(q.x,lp.y)-(pid+.5)*ce; vec4 r=vec4(h32(pid+seed*23.),h12(pid+seed*5.)); float dens=K==0?.24:K==3?.14:.05; vec2 hs=vec2(.17,.24)*(.75+.5*r.y);
    if(r.x<dens&&all(lessThan(abs(f),hs))&&(pid.x+1.)*ce.x<ps.x+.1){ vec2 e=f/hs; vec3 ink=r.w<.3?vec3(.42,.045,.03):r.w<.55?vec3(.03,.07,.17):r.w<.75?vec3(.50,.30,.05):vec3(.04,.12,.08); vec3 pap=vec3(.52,.49,.42); vec3 pic=mix(ink,pap*.8,smoothstep(-.3,1.1,e.y+.5*vn2(e*2.+r.xy*40.))); pic=mix(pic,ink*.35+vec3(.25,.16,.09)*r.z,smoothstep(.55,.45,length((e-vec2(.1*r.z,.25))*vec2(1.,1.15)))); vec3 pc=e.y>-.32?pic:pap; pc=mix(pc,ink,step(abs(e.y+.50),.09)*step(abs(e.x),.72)); pc=mix(pc,pap*.62,step(e.y,-.66)*step(.5,fract(e.y*11.))*step(abs(e.x),.75)); pc=mix(pc,pap,step(.93,max(abs(e.x),abs(e.y)))); c=pc*(warm*br*.24+.05); }
    // OPEN in tube neon
    if(h.y<.45&&floor(o.x/max(ps.x,.1)+.02)==floor(h.z*2.99)){ vec2 z=(q-vec2(ps.x*.5,1.72))/.085; float w=abs(length(max(abs(z)-vec2(3.5,1.05),0.))+min(max(abs(z.x)-3.5,abs(z.y)-1.05),0.)-.55); vec2 a=z+vec2(3.,0),b=z+vec2(1.05,0),k=z-vec2(.75,0),m=z-vec2(2.75,0); float l=abs(length(a*vec2(1.25,.85))-.72); l=min(l,min(sg(b,vec2(-.5,-.85),vec2(-.5,.85)),abs(length((b-vec2(-.05,.40))*vec2(.95,1.))-.45)+step(b.x,-.5)*9.)); l=min(l,min(min(sg(k,vec2(-.5,-.85),vec2(-.5,.85)),sg(k,vec2(-.5,.85),vec2(.5,.85))),min(sg(k,vec2(-.5,0),vec2(.35,0)),sg(k,vec2(-.5,-.85),vec2(.5,-.85))))); l=min(l,min(min(sg(m,vec2(-.55,-.85),vec2(-.55,.85)),sg(m,vec2(.55,-.85),vec2(.55,.85))),sg(m,vec2(-.55,.85),vec2(.55,-.85)))); vec3 nc=vec3(.12,.45,1.); c+=nc*(4.*smoothstep(.16,.06,w)+.35*exp(-w*2.5)); c+=vec3(1.,.10,.05)*(6.*smoothstep(.17,.07,l)+.5*exp(-l*2.5)); } }
  return c; }
` + SURF + '\n#define AVGC 0.\n#define AVGM 0.\n' + GLASS + /* glsl */`
in vec3 vP,vN,vL,vLD; in vec2 vU; flat in vec4 vI; flat in vec4 vT; flat in vec4 vPane; flat in vec2 vDim;
void main(){
  vec3 ng=normalize(vN),rd=normalize(vP-uCam),body,n,F,f0; float rough,dirt;
  glassBody(vP,ng,rd,vU,vI,vT,vPane,vL,vLD,vDim,fwidth(vL.y),0.,body,n,F,f0,rough,dirt);
  float ht; vec3 rr=reflect(rd,n); vec3 sp=traceRefl(vP,ng,rr,rough,.0012,ht);
  vec3 fb=sp*F; vec3 c=body*(1.-F)+fb;
  float nl=dot(n,uSunDir); float sv=dot(ng,uSunDir)>-.01?sunVis1(vP+ng*.3):0.; c+=sunSpec(n,-rd,f0,rough,nl)*sv;
  c+=dirt*vec3(.0255,.0242,.0216)*uSunCol*max(nl,0.)*sv;
  emitG(c,n,rough,lum(F)*step(rough,.4),fb,0.);
}`;
export const glassMat = () => mat(GLASS_VS, GLASS_FS, { name: 'glass', uniforms: { uKit: KU.uKit, uPix: KU.uPix } });

// ------------------------------------------------------------------ mid/far city massing: whole facades resolved in the shader
const FAR_VS = /* glsl */`
in vec4 aI; in vec4 aT; out vec3 vP,vN; flat out vec4 vI; flat out vec4 vT; out vec3 vQ; flat out vec3 vS;
void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vI=aI; vT=aT; vS=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z); vQ=position*vS; vCur=uVP*w; vPrv=uPrevVP*w; gl_Position=uPV*w; }`;
const FAR_FS = SURF + /* glsl */`
in vec3 vP,vN; flat in vec4 vI; flat in vec4 vT; in vec3 vQ; flat in vec3 vS;
void main(){ vec3 n=normalize(vN); vec3 rd=normalize(vP-uCam); float dist=distance(vP,uCam); float sv=sunVis(vP,n,ign(gl_FragCoord.xy+5.588*uFrame)); float nl=max(dot(n,uSunDir),0.);
  vec3 irr=ambient(vP,n); vec3 c,fb=vec3(0); float F=0.,rough=.8; vec3 alb;
  if(n.y>.5){ float h,r,ao;vec2 nxy; float layer=vI.y>.5?5.:11.; sampleSurf(layer,vP.xz,alb,h,nxy,r,ao); vec2 e=vS.xz*.5-abs(vQ.xz); float par=step(min(e.x,e.y),.45); 
    float w=smoothstep(.60,.70,fbm2(vP.xz*.17+vP.y)); float pch=step(.84,h12(floor(vP.xz/vec2(5.1,4.3))+vI.z*31.)); alb*=mix(1.,.62,w)*mix(1.,.66,pch)*(.76+.42*vn2(vP.xz*.05+vI.z*9.)); r=mix(r,.05,w); alb=mix(alb,vT.rgb*.5,par); n=bumpN(n,vP,vP.xz,nxy*(1.-w)); rough=max(r,.06);
    c=alb*ao*(irr+uSunCol*max(dot(n,uSunDir),0.)*sv)/PI; vec3 rr=reflect(rd,n); vec3 eb=envBRDF(vec3(.04),rough,max(dot(n,-rd),.02)); fb=(rough<.3?sky(normalize(vec3(rr.x,abs(rr.y)+.02,rr.z)),rough*7.)*.8:irr/PI)*eb; c+=fb; F=rough<.3?lum(eb):0.; }
  else { bool gl=vI.x<.5; vec2 q=(abs(n.x)>.5?vP.zy:vP.xy); vec2 per=gl?vec2(1.5,3.9):(vI.x<1.5?vec2(3.2,3.7):vec2(2.6,3.3)); vec2 fw=max(vec2(fwidth(q.x),fwidth(q.y)),dist*.0002)/per*1.2; vec2 g=q/per; vec2 id=floor(g),f=fract(g);
    float gx=gl?pulse(g.x,.04,.96,fw.x):pulse(g.x,.24,.76,fw.x),gy=gl?pulse(g.y,.05,.78,fw.y):pulse(g.y,.26,.82,fw.y); float base=smoothstep(4.,4.4,vP.y); float win=gx*gy; 
    float far=smoothstep(.5,1.6,max(fw.x,fw.y)); float rid=h12((gl?floor(id/vec2(4.,1.)):floor(id/vec2(2.,1.)))+vI.z*77.); float lit=mix(step(gl?.66:.58,rid),gl?.34:.42,far); float lv=mix(.3+1.1*fract(rid*13.)*fract(rid*13.),.6,far)*(gl?.42:.9);
    vec3 warm=mix(vec3(1.,.66,.36),vec3(1.,.86,.66),fract(rid*31.)); warm=mix(warm,vec3(.86,.95,1.),step(.86,fract(rid*17.))); float h,r,ao;vec2 nxy; sampleSurf(gl?9.:(vI.x<1.5?0.:2.),q,alb,h,nxy,r,ao); alb*=gl?vT.rgb*.5:vT.rgb; float drift=vn2(q*vec2(.08,.03)+vI.z*9.); alb*=.7+.5*drift; if(gl){ float fin=pulse(g.x+.5,.46,.54,fw.x); alb*=1.+.9*fin; } 
    // vertical piers catch grazing light
    float pier=gl?0.:pulse(g.x+.5,.38,.62,fw.x); alb*=1.+.22*pier; float shade=mix(1.,.72,gl?0.:pulse(g.y,.82,.98,fw.y)*(1.-pier));
    vec3 wall=alb*ao*shade*(irr+uSunCol*nl*sv+glassCaustics(vP,n))/PI;
    vec2 tl=(h22(id+vI.z*31.)-.5)*(gl?.014:.012)*(1.-far)+(f-.5)*(gl?.014:.0)*(1.-far); vec3 T=cross(vec3(0,1,0),n); vec3 gn=normalize(n+T*tl.x+vec3(0,tl.y,0)); float nv=max(dot(gn,-rd),0.); vec3 f0=gl?vT.rgb*.44+.10:vec3(.05); vec3 Fr=f0+(1.-f0)*pow(1.-nv,5.);
    vec3 rr=reflect(rd,gn); float ht; vec3 sp;
    #ifdef NEARBOX
    sp=dist<420.?traceRefl(vP,n,rr,.03,.002,ht):sky(normalize(vec3(rr.x,abs(rr.y)*.8+.03,rr.z)),2.)*mix(.35,1.,smoothstep(10.,190.,vP.y+rr.y*150.));
    #else
    sp=sky(normalize(vec3(rr.x,abs(rr.y)*.8+.03,rr.z)),2.)*mix(.35,1.,smoothstep(10.,190.,vP.y+rr.y*150.));
    #endif
    float blind=mix(step(.45,fract(rid*5.3)),.5,far)*step(f.y,.8-.5*fract(rid*3.1)); vec3 inside=warm*lit*lv*(.35+.65*blind)*.75; if(gl){ float strip=pulse(g.y,.60,.68,fw.y)*pulse(g.x+fract(rid*3.7),.12,.62,fw.x); inside=mix(warm*lit*(.05+.11*fract(rid*9.))+mix(vec3(1.,.86,.66),warm,.4)*lit*strip*(1.1+1.2*fract(rid*5.)),inside*.55,far*.6); } sp=mix(vec3(lum(sp)),sp,.70); vec3 glass=inside*(1.-Fr)+sp*Fr; glass+=sunSpec(gn,-rd,f0,.05,dot(gn,uSunDir))*sv;
    c=mix(wall,glass,win); fb=sp*Fr*win; F=lum(Fr)*win; rough=mix(.8,.03,win); if(win<.6)F=0.,fb*=0.; }
  emitG(c,n,rough,F,fb,0.); }`;
export const farMat = () => mat(FAR_VS, FAR_FS, { name: 'far', defines: { NEARBOX: 1 } });

// ------------------------------------------------------------------ the river past the edge of the grid: wind chop averaged into a stretched sky reflection
export const riverMat = () => mat(/* glsl */`out vec3 vP; void main(){ vP=position; vCur=uVP*vec4(vP,1.); vPrv=uPrevVP*vec4(vP,1.); gl_Position=uPV*vec4(vP,1.); }`, /* glsl */`
in vec3 vP; void main(){ vec3 rd=normalize(vP-uCam); float nv=max(-rd.y,.004); float w=vn2(vP.xz*vec2(.0021,.0009)+3.)*.6+vn2(vP.xz*vec2(.009,.004))*.4; float s=mix(.05,.13,w); 
  vec3 r=normalize(vec3(rd.x,abs(rd.y)+s*1.1,rd.z)); vec3 F=vec3(.02+.98*pow(1.-max(nv,s*.8),5.)); vec3 c=sky(r,3.)*F*.86+vec3(.012,.020,.024)*uSunCol.g*.2; 
  vec3 h=normalize(uSunDir-rd); float nh=h.y; float t2=(1.-nh*nh)/(nh*nh)/(s*s); c+=uSunCol*exp(-t2)/(4.*PI*s*s*pow(nh,4.))*(.02+.98*pow(1.-max(dot(h,-rd),0.),5.))/max(nv,.05)*uSunDir.y*(.6+.8*w); 
  float wob=fbm2(vP.xz*.0011)*700.+fbm2(vP.xz*.006)*120.-420.; float land=max(smoothstep(-6330.,-6360.,vP.z+wob),smoothstep(4130.,4160.,abs(vP.x)+wob)); vec3 la=mix(vec3(.060,.056,.048),vec3(.030,.040,.026),fbm2(vP.xz*.004))*(.6+.8*vn2(vP.xz*.03)); c=mix(c,la*(sky(vec3(0,1,0),6.)*2.2+uSunCol*uSunDir.y)/PI,land);
  emitG(c,vec3(0,1,0),.5,0.,vec3(0),0.); }`, { name: 'river' });

// ------------------------------------------------------------------ depth only (sun shadow map)
export const depthMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, colorWrite: false,
  vertexShader: `uniform mat4 uLVP; void main(){vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;
  #endif
  gl_Position=uLVP*modelMatrix*p;}`, fragmentShader: `precision highp float; out vec4 o; void main(){o=vec4(1);}`, uniforms: { uLVP: { value: new THREE.Matrix4() } } });
