import * as THREE from 'three';
import { mat } from '../engine/core.js';
import { SURF } from '../city/textures.js';
import { SHADE } from '../city/materials.js';
import { canvasTex, SUNSOFT, chunks, noisy, low, uNz } from './street-kit.js';
import { HALF, WALK, BLOCK, COL, SIDE_WALK, EXTENT, GRID, GLOW, uGlow } from './street-grid.js';

// ------------------------------------------------------------------ rain water, shared by the road and by every lamp that lands on it
export const WET = /* glsl */`
float ab(float x){return sqrt(x*x+1e-9);} // sidesteps a D3D compiler fault with abs() in select chains
float trackAt(vec2 m){ float k=floor(m.x/104.+.5),ax=ab(m.x-k*104.),zc=m.y-floor(m.y/120.+.5)*120.,az=ab(zc); bool mn=k==0.; if(!mn&&ax<9.&&az>9.4){ return ax>5.5?0.:exp(-pow((abs(ax-1.68)-.80)/.24,2.)); } float q=az<9.4&&ax>(mn?14.:9.)?az:ax; if(q>9.3)return 0.; float l=q<3.14?1.6:q<6.28?4.72:7.75; return exp(-pow((abs(q-l)-.80)/.24,2.)); }
// x damp film, y standing water
vec2 wetAt(vec2 m){ float k=floor(m.x/104.+.5),ax=ab(m.x-k*104.),az=ab(m.y-floor(m.y/120.+.5)*120.); if(k!=0.)ax+=ax<9.?3.8:5.; bool mn=ax<14.,cr=az<14.; vec2 w=m+vec2(vn2(m*.37),vn2(m*.41+5.))*1.7; float gut=smoothstep(8.0,9.35,mn?ax:az)*(cr&&mn?0.:1.);
  float low=fbm2(w*vec2(.31,.12)+3.)*.72+vn2(m*1.7)*.10+vn2(m*4.3)*.05+.085*trackAt(m)+.20*gut; return vec2(smoothstep(.30,.50,low),smoothstep(.545,.585,low)); }
`;

// ------------------------------------------------------------------ painted legends
function legends() { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; const word = (s, X) => { x.save(); x.translate(X + 128, 256); x.scale(1, 3.1); x.font = '700 104px "Arial Narrow",Arial'; x.fillText(s, 0, 4, 236); x.restore(); }; word('BUS', 0); word('ONLY', 256);
  const arrow = (X, turn) => { x.save(); x.translate(X + 128, 0); if (!turn) { x.fillRect(-16, 190, 32, 290); x.beginPath(); x.moveTo(0, 30); x.lineTo(64, 215); x.lineTo(-64, 215); x.fill(); } else { x.fillRect(-16, 230, 32, 250); x.beginPath(); x.moveTo(-16, 250); x.quadraticCurveTo(-16, 130, 40, 130); x.lineTo(40, 175); x.quadraticCurveTo(16, 180, 16, 260); x.fill(); x.beginPath(); x.moveTo(112, 152); x.lineTo(34, 60); x.lineTo(34, 245); x.fill(); } x.restore(); }; arrow(512, 0); arrow(768, 1); return canvasTex(c); }

const ROAD_VS = /* glsl */`in float aS; in float aE; out vec3 vP,vN; out float vE; flat out float vS; void main(){ vec4 w=vec4(position,1.);
#ifdef USE_INSTANCING
w.xyz+=instanceMatrix[3].xyz;
#endif
 vP=w.xyz; vN=normal; vE=aE; vS=aS; vCur=uVP*w; vPrv=uPrevVP*w; gl_Position=uPV*w; }`;
const HEAD = SURF + low(SHADE) + WET + GLOW + /* glsl */`
in vec3 vP,vN; in float vE; flat in float vS; uniform sampler2D uLeg;
float bar(float x,float c,float hw,float fw){return smoothstep(hw+fw,hw-fw,abs(x-c))*min(1.,hw/fw);}
float rectM(vec2 p,vec2 c,vec2 h,vec2 fw){vec2 e=smoothstep(h+fw,h-fw,abs(p-c));return e.x*e.y;}
`;
const ROAD_FS = HEAD + /* glsl */`
void main(){ vec2 m=vP.xz; float d=distance(vP,uCam); vec2 f2=max(vec2(.004),.6*(abs(dFdx(m))+abs(dFdy(m)))); float fw=max(f2.x,f2.y);
  gridAt(m); float zi=gZ,zc=gC,sx=gS,ax=ab(sx),az=ab(zc); bool ave=gK==0.,main_=ax<gH,cross_=az<14.,side_=main_&&!ave; float far=smoothstep(30.,220.,d);
  vec3 alb;float h,r,ao;vec2 nxy; sampleSurf(4.,m,alb,h,nxy,r,ao); vec2 W=wetAt(m); float damp=W.x,pud=W.y; float tr=trackAt(m); float q=cross_&&!main_?az:ax; float lc=q<3.14?1.6:q<6.28?4.72:7.75; if(side_&&!cross_)lc=q<3.4?1.68:4.46; bool pave=ax>gW&&az>9.4;
  float macro=fbm2(m*vec2(.055,.021)+7.); alb*=mix(.62,1.42,macro)*(1.+.24*tr); float oil=exp(-pow((q-lc)/.34,2.))*(.35+.65*smoothstep(46.,14.,main_?az:ax))*(.4+.8*vn2(m*vec2(1.1,.35)+3.)); alb*=1.-.52*oil; r*=1.-.25*oil;
  // utility cuts: broad resurfaced panels, long narrow trenches, small square keyholes, each with a bituminous seal
  for(int k=0;k<3;k++){ vec2 cs=k==0?vec2(6.3,31.):k==1?vec2(3.14,47.):vec2(4.2,11.); vec2 g=m/cs+float(k)*vec2(.0,.37),id=floor(g),f=fract(g); vec3 j=h32(id+float(k)*17.+3.); if(j.x<(k==0?.62:k==1?.60:.66))continue; vec2 hs=k==0?vec2(.30+.18*j.y,.12+.30*j.z)*cs:k==1?vec2(.42,.20+.27*j.z)*cs*vec2(.55,1.):vec2(.55+.35*j.y,.6+.6*j.z); vec2 c=k==2?mix(hs/cs,1.-hs/cs,j.yz)*cs:cs*.5; vec2 e=hs-abs(f*cs-c)+(vn2(m*3.)-.5)*.05; float ed=min(e.x,e.y),in_=smoothstep(-fw,fw,ed); float sd=smoothstep(.075+fw,.02,abs(ed))*min(1.,.05/fw+.25); float tone=fract(j.y*7.3); alb*=mix(1.,tone<.45?.58:tone<.7?1.38:.80,in_); nxy*=mix(1.,.7,in_); h=mix(h,.5,in_*.5); alb*=1.-.62*sd; r=mix(r,.34,sd*.8); nxy*=1.-.7*sd; }
  // crack sealant snaking along old joints
  { vec2 w=m+vec2(fbm2(m*.31+2.),fbm2(m*.29+8.))*3.2; float c1=abs(vn2(w*vec2(.62,.10))-.5),c2=abs(vn2(w*vec2(.13,.40)+31.)-.5); float zone=smoothstep(.50,.62,vn2(m*vec2(.07,.021)+4.)); float s=max(smoothstep(.022+fw*.25,.012,c1),smoothstep(.016+fw*.2,.008,c2))*zone*smoothstep(.45,.10,fw); alb=mix(alb,vec3(.011),s*.85); r=mix(r,.24,s); nxy*=1.-.8*s; }
  // drips and dark blots where traffic waits
  { vec2 g=m/vec2(.9,1.3),id=floor(g); vec3 j=h32(id+91.); vec2 c=(fract(g)-.2-.6*j.xy)*vec2(.9,1.3); float R=.05+.20*j.z*j.z; float b=smoothstep(R+fw,R*.5,length(c)+.05*vn2(m*9.))*step(.62,fract(j.z*9.1)); alb*=1.-.55*b*(.3+.7*oil); r*=1.-.3*b; }
  float wear=vn2(m*3.1)*.42+vn2(m*.7)*.26+vn2(m*11.)*.38+.22*tr-.05; float paint=0.; vec3 pc=vec3(.60,.59,.55); float sz=sign(zc);
  float cwx=ave?9.25:5.45,stx=mod(gK,4.)<.5?16.2:10.6; if(pave)paint=0.;
  else if(side_&&!cross_){ float dz=mod(gK,2.)<.5?1.:-1.; /* one-way street: lane line, parking lanes with bay ticks, stop line, arrows */ float dash=pulse(m.y/9.,.0,.34,f2.y/9.*2.); paint=bar(ax,.0,.055,f2.x)*dash; float bay=pulse(m.y/6.1,.0,.018,f2.y/6.1*2.)*smoothstep(3.3,3.4,ax)*smoothstep(5.45,5.35,ax)*step(18.,az); paint=max(paint,max(bar(ax,3.36,.05,f2.x)*step(16.,az),bay*.8)); paint=max(paint,bar(az,16.2,.29,f2.y)*step(ax,3.4)*step(zc*dz,0.));
    float t=zc*dz<0.?az:120.-az,tt=mod(t-21.,16.); if(t<44.&&t>21.&&tt<3.2&&ax>.5&&ax<2.9){ float rt=sx*dz<0.?1.:0.,u=(sx*-dz-(rt>.5?1.68:-1.68))/1.5+.5,v=1.-tt/3.2; float turn=mod(gK,4.)<.5?0.:rt; if(u>0.&&u<1.){ float s=textureLod(uLeg,vec2((2.+turn+clamp(u,.01,.99))*.25,v),log2(max(1.,fw*130.))).r; paint=max(paint,smoothstep(.35,.65,s)); } } }
  else if(main_&&!cross_){ float bus=smoothstep(6.36-fw,6.36+fw,ax)*smoothstep(9.12+fw,9.12-fw,ax); vec3 red=vec3(.27,.070,.045); alb=mix(alb,red*(.45+.8*h),bus*(.38+.42*smoothstep(.75,.35,wear)));
    float dash=pulse(m.y/9.,.0,.34,f2.y/9.*2.); paint=max(bar(ax,3.14,.055,f2.x)*dash,bar(ax,6.28,.075,f2.x)); float yl=bar(ax,.17,.055,f2.x); if(yl>paint){paint=yl;pc=vec3(.60,.33,.035);} 
    paint=max(paint,bar(az,16.2,.29,f2.y)*step(ax,9.2)*step(.2,ax)*step(0.,m.x*sz));
    // legends, read by the driver they are meant for
    { float t=m.x*sz>0.?az:120.-az,cell=-1.,u=0.,v=0.; if(ax>6.4&&ax<9.1){ float tt=mod(t-32.,38.); u=(ax-7.75)/1.9+.5; if(tt<3.4){cell=1.;v=1.-tt/3.4;}else if(tt>5.&&tt<8.4){cell=0.;v=1.-(tt-5.)/3.4;} } else if(ax>.4&&ax<6.1&&t<40.){ float l=ax<3.14?1.6:4.72,tt=mod(t-21.,15.); if(t>21.&&tt<3.2){cell=ax<3.14?2.:3.;u=(ax-l)/1.5+.5;v=1.-tt/3.2;} } 
      if(cell>=0.&&u>0.&&u<1.&&v>0.&&v<1.){ float s=textureLod(uLeg,vec2((cell+clamp(u,.01,.99))*.25,v),log2(max(1.,fw*130.))).r; paint=max(paint,smoothstep(.35,.65,s)); } } }
  else if(cross_&&!main_){ float dash=pulse(m.x/9.,.0,.34,f2.x/9.*2.); paint=max(paint,max(bar(az,3.14,.055,f2.y)*dash,bar(az,6.28,.06,f2.y))); float yl=bar(az,.17,.055,f2.y); if(yl>paint){paint=yl;pc=vec3(.60,.33,.035);} paint=max(paint,bar(ax,stx,.29,f2.x)*step(az,9.2)*step(sx*sz,0.)); }
  if(!pave){ float a=pulse(sx/1.22,.0,.50,f2.x/1.22*2.)*smoothstep(9.95-f2.y,9.95+f2.y,az)*smoothstep(13.35+f2.y,13.35-f2.y,az)*step(ax,cwx); vec2 cb=ave?vec2(9.95,13.35):vec2(5.95,8.95); float b=pulse(zc/1.22,.0,.50,f2.y/1.22*2.)*smoothstep(cb.x-f2.x,cb.x+f2.x,ax)*smoothstep(cb.y+f2.x,cb.y-f2.x,ax)*step(az,9.25); float cw=max(a,b); if(cw>paint){paint=cw;pc=vec3(.64,.63,.59);} 
    if(ave&&cross_&&main_&&ax<9.5&&az<9.5&&(zi==-2.||zi==0.||zi==-4.)){ float e=1.75; float x1=max(bar(fract((m.x+zc)/e)-.5,0.,.045,fw/e),bar(fract((m.x-zc)/e)-.5,0.,.045,fw/e)); float bd=max(bar(ax,9.15,.10,f2.x)*step(az,9.25),bar(az,9.15,.10,f2.y)*step(ax,9.25)); float xb=max(x1*.9,bd); if(xb>paint){paint=xb;pc=vec3(.62,.61,.57);} } }
  float keep=smoothstep(.80,.42,wear+.30*smoothstep(.5,.8,macro)); keep*=mix(1.,.55,tr); keep*=mix(1.,smoothstep(.25,.55,h),.55*(1.-far)); paint*=keep; alb=mix(alb,pc*(.70+.45*h)*(.72+.4*vn2(m*vec2(1.903,.501))),paint*.9); r=mix(r,.50,paint*.6); nxy*=1.-.45*paint;
  // castings: ringed utility covers in square collars, small valve boxes
  { vec2 cs=vec2(6.28,19.),g=m/cs,id=floor(g); vec3 j=h32(id+5.); vec2 c=(id+vec2(.25+.5*j.x,.2+.6*j.y))*cs; vec2 p=m-c; float R=length(p); bool big=j.z>.42; float R0=big?.40:.13; float hb=smoothstep(R0+fw,R0-fw,R); vec2 t=fract(p*(big?11.:16.))-.5; float st=mix(smoothstep(.44,.30,max(abs(t.x),abs(t.y))),.5,smoothstep(.02,.06,fw)); float ringp=smoothstep(.02,.0,abs(R-R0*.72)); if(big){ float col=rectM(p,vec2(0),vec2(.66+.1*j.x),vec2(fw)); alb=mix(alb,alb*(j.y>.5?.55:1.6),col*(1.-hb)); } alb=mix(alb,vec3(.050,.043,.037)*(.55+.75*st)*(1.-.4*ringp),hb); nxy=mix(nxy,-t*st*.7,hb*.7*(1.-far)); r=mix(r,.34,hb); alb*=1.-.7*smoothstep(.028+fw,.0,abs(R-R0-.018)); pud*=1.-.6*hb; }
  // gutter: silt, leaves and paper caught in the running water
  { float gd=pave?9.:(main_&&!cross_)?gW-ax:(cross_&&!main_)?9.4-az:9.; if(gd<1.6){ float silt=smoothstep(.75,.0,gd)*(.4+.6*vn2(m*vec2(2.,2.))); alb=mix(alb,vec3(.050,.042,.032),silt*.7); if(d<60.)for(int k=0;k<2;k++){ vec2 g=m/(k==0?.33:.19)+float(k)*31.,id=floor(g); vec3 j=h32(id+7.); vec2 p=fract(g)-.5-(j.xy-.5)*.4; float a=j.z*40.; p=mat2(cos(a),sin(a),-sin(a),cos(a))*p; float on=step(gd+.25*j.x,.10+.55*fract(j.z*5.)*fract(j.z*9.))*step(.45,fract(j.y*13.)); float s=k==0?smoothstep(.02,.0,max(abs(p.x)-.16,abs(p.y)-.24*j.x-.05)):smoothstep(.02,.0,length(p*vec2(1.,1.9))-.28); vec3 lf=k==0?mix(vec3(.55,.52,.46),h31(j.z*71.)*.5,step(.72,j.x)):mix(vec3(.17,.10,.03),vec3(.07,.09,.03),j.x); alb=mix(alb,lf,s*on*.9); if(s*on>.5)pud*=.2; } } }
  if(pave){ float k=h12(floor(m/1.5)+3.); alb=vec3(.150,.142,.132)*mix(.62,1.12,mix(k,.5,far))*mix(.75,1.15,fbm2(m*.2103)); nxy*=.4; oil=0.; r=.6; pud*=.4; }
  // film and puddles
  pud*=1.-.25*paint; alb*=mix(.80,.40,max(damp*.85,pud)); float film=vn2(m*vec2(7.,2.6))*.5+vn2(m*vec2(19.,6.))*.5; r=mix(mix(.52,.235+.13*film,damp)*(.72+.55*r)*mix(1.,.80,tr),.026,pud);
  vec2 rip=(vec2(vn2(m*2.1+uTime*.55),vn2(m*2.1+9.-uTime*.5))-.5)*.011+(vec2(vn2(m*9.+uTime*1.3),vn2(m*9.+4.-uTime*1.2))-.5)*.006; nxy=mix(nxy*mix(.95,.50,damp),rip,pud)*mix(1.,.30,far); 
  vec3 n=normalize(vec3(nxy.x,sqrt(max(.2,1.-dot(nxy,nxy))),nxy.y)); r=clamp(sqrt(r*r+far*.012*(1.-pud)+(main_&&ave?0.:.05*smoothstep(120.,420.,d))),.02,1.); /* far off, a pixel holds more ripples than one mirror */ float edge=pud*(1.-pud)*4.; alb*=1.-.35*edge;
  vec3 fb;float F; vec3 c=shadeSolid(vP,vec3(0,1,0),n,alb,r,0.,mix(ao,1.,pud),ign(gl_FragCoord.xy+5.588*uFrame),fb,F); if(!ave||ax>14.)c+=alb/PI*streetGlow(vP,vec3(0,1,0))*(1.-.7*pud); emitG(c,n,r,F,fb,0.); }`;

// pavement flags (vS 1), granite kerb (2) and tactile ramp plates (3)
const WALK_FS = HEAD + /* glsl */`
void main(){ vec2 m=vP.xz; float d=distance(vP,uCam); vec2 f2=max(vec2(.004),.6*(abs(dFdx(m))+abs(dFdy(m)))); float fw=max(f2.x,f2.y); gridAt(m); float zi=gZ,zc=gC,ax=ab(gS),az=ab(zc); bool ave=gK==0.,main_=ax<gH,cross_=az<14.; float far=smoothstep(30.,220.,d);
  vec3 alb,ng=normalize(vN);float h,r,ao;vec2 nxy; float wall=main_?gH-ax:14.-az,sgx=gS>0.?1.:0.; bool face=ng.y<.5; vec2 uv=face?vec2(m.x+m.y,vP.y):m; float damp=smoothstep(.34,.62,fbm2(m*.42+11.)+.10*vn2(m*3.)),pud=0.,steel=0.; bool flag=vS<1.5; sampleSurf(flag?10.:1.,flag?uv:uv*vec2(.62,1.),alb,h,nxy,r,ao);
  if(flag){ vec2 id=floor(m/1.5); float k=h12(id+3.); alb*=mix(.62,1.12,k)*mix(.75,1.15,fbm2(m*.2103)); alb=mix(alb,alb*vec3(1.05,.98,.90),step(.7,fract(k*9.))); 
    { vec2 g=m/.21,j=floor(g); vec3 w=h32(j+3.); float b=smoothstep(.02,.0,length((fract(g)-.5-(w.xy-.5)*.7)*.21)-.012-.016*w.z)*step(.80,fract(w.z*7.7)); alb*=1.-.62*b; } float sp=smoothstep(.62,.80,vn2(m*vec2(.55,.8)+21.)*.7+vn2(m*3.)*.3); alb*=1.-.35*sp;
    // steel in the pavement: cellar doors by the wall, ventilation gratings by the kerb
    if(main_&&!cross_){ float cz=m.y/11.3+sgx*.37+gK*.21,ci=floor(cz); vec2 q=vec2(wall-.95,(fract(cz)-.5)*11.3); float on=step(.60,h12(vec2(ci,7.-4.*sgx+gK*13.))); float dd=max(abs(q.x)-.72,abs(q.y)-.95),in_=smoothstep(fw,-fw,dd)*on; if(in_>0.){ vec2 t=q/.055; float pl=smoothstep(.34,.22,abs(fract(t.x+t.y)-.5)*1.6+abs(fract(t.x-t.y)-.5)*.5)*smoothstep(.02,.005,fw); alb=mix(alb,vec3(.13,.13,.128)*(.7+.5*pl),in_);steel=in_*.8; r=mix(r,.38,in_); alb*=1.-.85*smoothstep(.02+fw,.0,abs(q.y))*in_; alb*=1.-.7*smoothstep(.03+fw,.0,abs(dd))*on; damp=max(damp,in_*.8); }
      cz=m.y/29.+.7-.5*sgx+gK*.31;ci=floor(cz); q=vec2(ax-gW-(ave?1.55:1.05),(fract(cz)-.5)*29.); on=step(.45,h12(vec2(ci,17.-4.*sgx+gK*13.))+(ave?0.:-.22)); dd=max(abs(q.x)-.62,abs(q.y)-3.1); in_=smoothstep(fw,-fw,dd)*on; if(in_>0.){ float b=pulse(q.y/.055,.0,.42,f2.y/.055*2.),b2=pulse(q.x/.31+.5,.0,.12,f2.x/.31*2.); float br=max(max(b,b2),smoothstep(.05,.03,abs(fract(q.y/1.55+.5)-.5)*1.55)); br=max(br,smoothstep(.05+fw,.05,-dd)); alb=mix(alb,mix(vec3(.004),vec3(.15,.145,.14),br),in_); r=mix(r,mix(.9,.36,br),in_); steel=in_*.7*br; ao*=mix(1.,.3+.7*br,in_); damp*=1.-in_; } }
    pud=smoothstep(.60,.64,fbm2(m*.55+17.)*.8+vn2(m*2.2)*.16)*(1.-steel); }
  else { alb*=1.15; float jn=smoothstep(.012+fw,.0,abs(fract((abs(ng.x)>.5||ax<gW+.3?m.y:m.x)/1.8)-.5)*1.8); alb*=1.-.7*jn; if(face)alb*=mix(.35,1.,smoothstep(.0,.15,vP.y)); 
    if(vS>2.5){ vec2 t=fract(m/.062)-.5; float dome=smoothstep(.36,.22,length(t))*smoothstep(.03,.01,fw); alb=mix(vec3(.30,.055,.030),vec3(.36,.075,.04),dome)*(.65+.6*vn2(m*5.)); nxy=-t*dome*1.6; r=.5; } }
  alb*=mix(.86,.50,max(damp,pud)); r=mix(mix(.60,.30,damp)*(.7+.6*r),.03,pud); nxy=mix(nxy*mix(1.,.6,damp),(vec2(vn2(m*3.),vn2(m*3.+7.))-.5)*.012,pud)*mix(1.,.35,far); vec3 n=face?bumpN(ng,vP,uv,nxy):normalize(ng+vec3(nxy.x,0.,nxy.y)); r=clamp(sqrt(r*r+far*.02),.03,1.);
  ao*=mix(.55,1.,smoothstep(.0,.55,wall)); vec3 fb;float F; vec3 c=shadeSolid(vP,ng,n,alb,r,steel,ao,ign(gl_FragCoord.xy+5.588*uFrame),fb,F); if(!ave||ax>14.)c+=alb*(1.-steel)/PI*streetGlow(vP,ng)*(1.-.7*pud); emitG(c,n,r,F,fb,0.); }`;

class Flat { constructor() { this.P = []; this.N = []; this.S = []; this.I = []; }
  quad(a, b, c, d, n, s) { const i = this.P.length / 3; for (const p of [a, b, c, d]) { this.P.push(...p); this.N.push(...n); this.S.push(s); } const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), w = d.map((q, k) => q - a[k]); const cr = (p, q) => (p[1] * q[2] - p[2] * q[1]) * n[0] + (p[2] * q[0] - p[0] * q[2]) * n[1] + (p[0] * q[1] - p[1] * q[0]) * n[2]; cr(u, v) + cr(v, w) > 0 ? this.I.push(i, i + 1, i + 2, i, i + 2, i + 3) : this.I.push(i, i + 2, i + 1, i, i + 3, i + 2); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.S, 1)); g.setAttribute('aE', new THREE.Float32BufferAttribute(new Float32Array(this.S.length), 1)); g.setIndex(this.I); return g; }
  mesh(m, name) { const o = new THREE.Mesh(this.geo(), m); o.frustumCulled = false; o.name = name; return o; } }

// one long edge of a block: kerb line at distance a from the street it faces, corners of radius r with two dropped ramps each, the slab running back to distance b
// X maps the distance from that street to x, sg is the sign of its slope
function edge(W, X, sg, a, r, b, z0, z1, n) {
  const y = .155, k = .17, up = [0, 1, 0], top = (xa, xb, za, zb, kind) => W.quad([X(xa), y, zb], [X(xb), y, zb], [X(xb), y, za], [X(xa), y, za], up, kind);
  top(a + r, b, z0 + k, z1 - k, 1); top(a + k, a + r, z0 + r, z1 - r, 1); top(a, a + k, z0 + r, z1 - r, 2); top(a + r, b, z1 - k, z1, 2); top(a + r, b, z0, z0 + k, 2);
  W.quad([X(a), 0, z0 + r], [X(a), 0, z1 - r], [X(a), y, z1 - r], [X(a), y, z0 + r], [-sg, 0, 0], 2); W.quad([X(a + r), 0, z1], [X(b), 0, z1], [X(b), y, z1], [X(a + r), y, z1], [0, 0, 1], 2); W.quad([X(a + r), 0, z0], [X(b), 0, z0], [X(b), y, z0], [X(a + r), y, z0], [0, 0, -1], 2);
  for (const [cz, d] of [[z1 - r, 1], [z0 + r, -1]]) { const cx = a + r, Q = [r, r - k, r - .75, r - 1.7, 0]; const dip = (t) => { const g = (c) => { const q = Math.abs(t - c) / (.145 * 3.4 / r); return q < 1 ? 1 : Math.max(0, 1 - (q - 1) / .55); }; return Math.max(g(.42), g(1.15)); }; const pt = (t, i) => [X(cx - Math.cos(t) * Q[i]), y - (y - .012) * dip(t) * [1, 1, .62, 0, 0][i], cz + d * Math.sin(t) * Q[i]];
    for (let q = 0; q < n; q++) { const t0 = q / n * Math.PI / 2, t1 = (q + 1) / n * Math.PI / 2, tm = (t0 + t1) / 2; for (let i = 0; i < 4; i++) { const A = pt(t0, i), B = pt(t1, i), C = pt(t1, i + 1), D = pt(t0, i + 1); const e1 = B.map((v, h) => v - A[h]), e2 = C.map((v, h) => v - A[h]); let nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...nn) || 1; nn = nn.map((v) => v / l * (nn[1] < 0 ? -1 : 1)); W.quad(A, B, C, D, nn, i === 0 ? 2 : i === 1 && dip(tm) > .95 ? 3 : 1); }
      const A = pt(t0, 0), B = pt(t1, 0); W.quad([A[0], 0, A[2]], [B[0], 0, B[2]], B, A, [-sg * Math.cos(tm), 0, d * Math.sin(tm)], 2); } } }
export const BLOCK_X = COL / 2 - SIDE_WALK, BLOCK_Z = BLOCK / 2 - WALK; // half size of a paved block between two side streets
function blockGeo(n) { const W = new Flat(); for (const s of [-1, 1]) edge(W, (v) => s * (COL / 2 - v), -s, SIDE_WALK, 2.6, COL / 2, -BLOCK_Z, BLOCK_Z, n); return W.geo(); }

export function buildGround(group) {
  const def = { TRACE: 1, HALFW: HALF.toFixed(2), WALKW: WALK.toFixed(2) }, un = { uLeg: { value: legends() }, uGlow, uNz }; const R = new Flat(), W = new Flat(), up = [0, 1, 0]; const ext = [[-4200, -14], [-14, 14], [14, 4200]], zs = []; for (let z = 1400; z > -5200; z -= 660) zs.push(z);
  for (const [a, b] of ext) for (const z of zs) R.quad([a, 0, z], [b, 0, z], [b, 0, z - 660], [a, 0, z - 660], up, 0);
  for (let j = EXTENT.j0; j < EXTENT.j1; j++) { const z0 = -j * BLOCK - (BLOCK - WALK), z1 = -j * BLOCK - WALK, n = j > -3 && j < 8 ? 30 : 6; for (const s of [-1, 1]) { edge(W, (v) => s * v, s, WALK, 3.4, COL / 2, z0, z1, n); edge(W, (v) => s * (COL - v), -s, SIDE_WALK, 2.6, COL / 2, z0, z1, n >> 1); } }
  const wm = mat(ROAD_VS, noisy(WALK_FS), { name: 'walk', defines: def, uniforms: un }), road = R.mesh(mat(ROAD_VS, noisy(ROAD_FS), { name: 'road', defines: def, uniforms: un }), 'road'), walk = Object.assign(new THREE.InstancedMesh(W.geo(), wm, 1), { frustumCulled: false, name: 'walk' }); walk.setMatrixAt(0, new THREE.Matrix4()); /* instanced like the block pavements, so both share one program */ group.add(road); chunks(group, walk, 480, 2400);
  return { road, walk, blocks: [blockGeo(16), blockGeo(4)], mat: wm };
}

// ================================================================== light and shade laid on the wet road after the fog pass
const FX_VS = (body) => /* glsl */`in vec4 aI,aT; out vec2 vQ; out vec3 vP; flat out vec4 vI,vT; flat out vec3 vO,vFw; uniform vec3 uSunDir; void main(){ mat4 M=instanceMatrix; vec3 o=M[3].xyz,f=normalize(M[2].xyz),r=vec3(f.z,0.,-f.x); vec2 q=position.xz; vQ=q; vI=aI; vT=aT; vO=o; vFw=f; vec3 p; ${body} vP=p; gl_Position=uPV*vec4(p,1.); }`;
const FX_FS = (body) => SUNSOFT + WET + /* glsl */`layout(location=0) out vec4 o; layout(location=1) out vec4 oV; in vec2 vQ; in vec3 vP; flat in vec4 vI,vT; flat in vec3 vO,vFw; uniform sampler2D tD; 
void main(){ float dz=texelFetch(tD,ivec2(gl_FragCoord.xy),0).r; if(gl_FragCoord.z>dz+.00003)discard; vec2 m=vP.xz; vec3 V=uCam-vP; float d=length(V); V/=d; float hz=smoothstep(170.,70.,d); vec4 c=vec4(0); ${body} o=c; oV=vec4(0.); }`;
const fxMat = (name, vs, fs, td) => { const m = mat(FX_VS(vs), FX_FS(fs), { name, noouts: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, uniforms: { tD: td } }); m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; };
export const fxQuad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); return g; };
// instance aT = (vx, vz, half lamp spacing, lamp height)
export function fxMaterials(td) { return {
  // diffuse wash ahead of a pair of low beams: long, feathered, weak on wet asphalt and weakest from overhead
  beam: fxMat('fx-beam', 'p=o+r*q.x*4.6+f*(q.y*.5+.5)*24.; p.y=.02;', `float z=(vQ.y*.5+.5)*24.,x=vQ.x*4.6; float s=0.; for(int k=0;k<2;k++){float e=(x-(k==0?-1.:1.)*vT.z-.05*z*(k==0?.4:1.))/(.34+.115*z); s+=exp(-e*e);} s*=z/(z*z*.16+6.)*smoothstep(24.,9.,z)*smoothstep(0.,1.2,z)*smoothstep(1.,.7,abs(vQ.x)); vec2 w=wetAt(m); float br=(.30+1.1*vn2(m*vec2(1.1,.45)+3.))*(.6+.8*vn2(m*vec2(6.,2.2))); float low=mix(.10,1.,pow(1.-abs(V.y),1.6)); c.rgb=vI.rgb*vI.a*s*br*low*mix(1.,.38,w.x)*(1.-.9*w.y)*hz;`, td),
  // glossy streak of a lamp pair in the wet film: GGX evaluated per pixel toward the viewer. sign of vI.a: + head, - tail
  streak: fxMat('fx-streak', 'vec2 a=uCam.xz-o.xz; float l=length(a); a/=max(l,.01); float L=min(l*.62,30.); float y=mix(-.6,L,q.y*.5+.5); p=vec3(o.x,.02,o.z)+vec3(a.x,0.,a.y)*y+vec3(a.y,0.,-a.x)*q.x*(aT.z+.55+.03*L); vQ.y=y;', `vec2 w=wetAt(m); float a=mix(.115,.050,w.x)*(1.+.35*vn2(m*vec2(5.,2.))); vec2 t=(vec2(vn2(m*vec2(17.,5.)),vn2(m*vec2(13.,4.)+7.))-.5)*vec2(.085,.05)+(vec2(vn2(m*41.),vn2(m*43.+3.))-.5)*.05; vec3 n=normalize(vec3(t.x,1.,t.y)); vec3 R=vec3(vFw.z,0.,-vFw.x); float s=0.; bool head=vI.a>0.; for(int k=0;k<2;k++){ vec3 l=vO+R*(k==0?-1.:1.)*vT.z+vec3(0.,vT.w,0.)-vP; float d2=dot(l,l); l/=sqrt(d2); vec3 h=normalize(l+V); float lob=dot(-l,head?vFw:-vFw); lob=head?.12+.88*pow(sat(lob),6.):sat(lob*.9+.25); s+=D_GGX(sat(dot(n,h)),a)*V_SG(max(l.y,.001),max(V.y,.02),a)*(.04+.96*pow(1.-sat(dot(V,h)),5.))*max(l.y,0.)*lob/max(d2,.25); } s=s/(1.+s*.35); c.rgb=vI.rgb*abs(vI.a)*s*(1.-w.y)*(.45+1.1*vn2(m*vec2(3.3,1.1)))*hz;`, td),
  // red spill under the rear bumper: short, dim, raked by the texture
  spill: fxMat('fx-spill', 'p=o+r*q.x*2.1-f*(q.y*.5+.5)*5.2; p.y=.02;', `float z=(vQ.y*.5+.5)*5.2,x=vQ.x*2.1; float s=0.; for(int k=0;k<2;k++){float e=(x-(k==0?-1.:1.)*vT.z)/(.30+.20*z); s+=exp(-e*e);} s*=1.9*z/((z*z+.7)*(z*z+.7))*smoothstep(5.2,2.4,z)*smoothstep(1.,.6,abs(vQ.x)); vec2 w=wetAt(m); float ray=mix(vn2(vec2(m.x*9.,m.y*1.3)),vn2(m*vec2(23.,5.)),.5); float br=smoothstep(.18,.85,ray)*1.5; c.rgb=vI.rgb*vI.a*s*br*mix(1.,.45,w.x)*(1.-.9*w.y)*mix(.35,1.,1.-abs(V.y))*hz;`, td),
  // warm wash on the ground: aT.w 0 = shop window (half width aT.z along the wall, aT.y unused), 1 = lamp post pool of radius aT.z
  glow: fxMat('fx-glow', 'float R=aT.z; p=aT.w>.5?o+vec3(q.x*R,0.,q.y*R):o+r*q.x*(R+1.2)+f*(q.y*.5+.5)*4.2; if(aT.w<.5)vQ=vec2(q.x*(R+1.2),(q.y*.5+.5)*4.2);', `float a; if(vT.w>.5){ float r2=dot(vQ,vQ); a=pow(1./(1.+r2*5.),1.6)-.056; } else { float z=vQ.y,e=abs(vQ.x)-vT.z; a=(1.-smoothstep(-.5-z*.25,.35+z*.45,e))*(.9*z+.25)/(.45+z*z*1.1+.4)*smoothstep(4.2,2.,z); } vec2 w=wetAt(m); c.rgb=vI.rgb*vI.a*max(a,0.)*(.72+.5*vn2(m*2.3))*mix(1.,.6,w.x)*exp(-d*.0016);`, td),
  // occlusion under a body (aT.zw = half width, half length); when aI.x > 0 instead the long sunset shadow of something moving (aI = height, strength, max length, 1 for legs)
  shade: fxMat('fx-shade', 'if(aI.x>0.){ float L=min(aI.x/max(uSunDir.y,.02),aI.z); vec2 s=normalize(-uSunDir.xz); float wd=mix(aT.z,aT.w,abs(f.x)); float y=mix(-.1,L,q.y*.5+.5),x=q.x*(wd*1.2+.3); p=o+vec3(s.x,0.,s.y)*y+vec3(s.y,0.,-s.x)*x; vQ=vec2(x,y); } else { vQ=q*(aT.zw+.45); p=o+r*vQ.x+f*vQ.y; } p.y=.018;', `float a; if(vI.x>0.){ float wd=mix(vT.z,vT.w,abs(vFw.x)),pen=.05+vQ.y*.010,e=abs(vQ.x)-wd; if(vI.w>.5){ float st=smoothstep(0.,vI.z*.45,vQ.y); e=min(abs(abs(vQ.x)-.10*(1.-st)-.03)-.075,abs(vQ.x)-wd*st); } a=smoothstep(pen,-pen,e)*smoothstep(vI.z,vI.z*.55,vQ.y)*sunSoft(vP+vec3(0,.05,0))*vI.y; } else { vec2 e=abs(vQ)-vT.zw+.12; float k=max(length(max(e,0.))+min(max(e.x,e.y),0.),0.); a=vI.y*exp(-k*k*13.)*smoothstep(.45,.12,k); } c=vec4(0.,0.,0.,sat(a)*exp(-d*d/5200.));`, td),
}; }
