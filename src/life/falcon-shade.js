import { FEATHER } from './falcon-tex.js';

// ------------------------------------------------ vertex: one curved card per feather, posed from a float texture (cm, body frame)
const RIG = /* glsl */`
uniform mat4 uBody,uBodyP,uSunVP; uniform vec4 uHead,uHeadP; uniform vec2 uWind; uniform float uTuck;
const vec3 NECK=vec3(0.,.1,-8.4); uniform float uBack;
vec3 hub(vec4 q){return NECK+4.*uBack*vec3(-q.y,q.x,0.);} /* the living neck turns about its inner side, so that it stretches outside instead of folding inside */
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
// the rump bends with the tail
uniform vec2 uTailP,uNeck; uniform vec3 uOff,uOffP; void rump(float a,inout vec3 p,inout vec3 n){ float w=smoothstep(7.,11.5,p.z); if(w>0.){ float c=cos(a*w),s=sin(a*w); vec3 q=p-vec3(0,.42,9.4); p=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c)+vec3(0,.42,9.4); n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c); } }
vec3 loose(vec3 p,float nk){ float k=uBack*smoothstep(.55,1.,nk)*smoothstep(-10.5,-5.,p.z)*smoothstep(7.,-1.,p.z)*smoothstep(.8,-3.5,p.y); float f=uBack*(1.-smoothstep(.2,1.,nk))*smoothstep(-9.5,-5.5,p.z)*smoothstep(7.,0.,p.z)*smoothstep(1.2,-4.2,p.y); p.y-=1.15*k+.35*f; p.x*=1.+.05*k-.18*f; return p; } /* in flight it is drawn tight over the breast muscles and narrows to the keel */
vec3 reach(float z,float k,vec3 o){float w=smoothstep(-5.5,-11.,z);return (vec3(0.,1.45,-1.35)*k+o)*w;} /* o: the neck takes up what the body does, so the head can hang still in the air */
vec4 headQ(vec4 q,float z){float w=smoothstep(-5.2,-11.4,z); return normalize(mix(vec4(0,0,0,1),q,w));}
`;
export const FEATHER_VS = RIG + /* glsl */`
uniform sampler2D uPose; in vec4 aA,aB,aC,aD;
#ifndef SHADOW
flat out vec4 fA,fB,fC,fD; out vec3 vP,vN,vT,vS; out vec2 vX;
#endif
vec3 shape(int o,float time,float wind,vec4 hq,float tp,float nk,vec3 ho,out vec3 N,out vec3 T,out vec3 S){
  int y=gl_InstanceID; vec4 a=texelFetch(uPose,ivec2(o,y),0),b=texelFetch(uPose,ivec2(o+1,y),0),c=texelFetch(uPose,ivec2(o+2,y),0); vec3 n0=texelFetch(uPose,ivec2(o+3,y),0).xyz,n1=texelFetch(uPose,ivec2(o+4,y),0).xyz;
  float x=position.x,v=position.y,u=1.-v; vec3 p=u*u*a.xyz+2.*u*v*b.xyz+v*v*c.xyz; T=normalize(mix(b.xyz-a.xyz,c.xyz-b.xyz,v)); vec3 n=normalize(mix(n0,n1,v)); vec3 B=normalize(cross(n,T))*aA.w; n=cross(T,B)*aA.w;
  S=n; float r=c.w,cr=cos(r),sr=sin(r); vec3 B1=B*cr-n*sr; n=n*cr+B*sr; B=B1;
  float w=a.w,cam=b.w; p+=B*x*w-n*cam*x*x*w; N=normalize(n+B*2.*cam*x);
  // wind: tips lift and shiver, waves run aft over the plumage
  float ph=aD.y*6.2832,tt=time*(1.+.25*aD.y); float gust=.35+.65*vn1(time*5.3+a.z*.23+aD.y*1.3)+.5*vn1(time*2.1+a.x*.4); float s=sin(tt*83.+ph-a.z*1.1)*.55+sin(tt*131.+ph*2.7)*.28+sin(tt*47.+ph*1.7-a.z*.6)*.4;
  float am=aD.x*wind*gust*v*v; p+=n*am*(s+.45)+B*am*.35*sin(tt*61.+ph*3.1); N=normalize(N-T*am*s*.5+B*x*am*.6*sin(tt*97.+ph));
  #ifndef DYN
  p.xy*=1.-uTuck*.045*aD.w; p=loose(p,nk); rump(tp,p,N); vec4 q=headQ(hq,p.z); vec3 J=hub(hq); p=J+qrot(q,p-J)+reach(p.z,nk,ho); N=qrot(q,N);T=qrot(q,T);S=qrot(q,S);
  #endif
  return p*.01; }
uniform float uCull;
void main(){ vec3 N,T,S;
  #if !defined(SHADOW)&&!defined(DYN)
  if(uCull>-1.){ /* live bird: body feathers on the far side are hidden by the body, skip them before the costly part */
    vec3 a=texelFetch(uPose,ivec2(0,gl_InstanceID),0).xyz,n=texelFetch(uPose,ivec2(3,gl_InstanceID),0).xyz; vec4 q=headQ(uHead,a.z); vec3 J=hub(uHead),g=(uBody*vec4((J+qrot(q,a-J))*.01,1.)).xyz; if(dot(normalize(mat3(uBody)*qrot(q,n)),normalize(uCam-g))<uCull){gl_Position=vec4(2.,2.,2.,1.);return;} }
  #endif
  vec3 p=shape(0,uTime,uWind.x,uHead,uTailP.x,uNeck.x,uOff,N,T,S); vec4 w=uBody*vec4(p,1.);
  #ifdef SHADOW
  gl_Position=uSunVP*w;
  #else
  vec3 n1,t1,s1;
  #ifdef DYN
  vec3 p1=shape(5,uPrevTime,uWind.y,uHeadP,uTailP.y,uNeck.y,uOffP,n1,t1,s1);
  #else
  vec3 p1=shape(0,uPrevTime,uWind.y,uHeadP,uTailP.y,uNeck.y,uOffP,n1,t1,s1);
  #endif
  mat3 M=mat3(uBody); vP=w.xyz; vN=M*N; vT=M*T; vS=M*S; vX=position.xy; fA=aA;fB=aB;fC=aC;fD=aD; vCur=uVP*w; vPrv=uPrevVP*(uBodyP*vec4(p1,1.)); gl_Position=uPV*w;
  #endif
}`;

// ------------------------------------------------ light on the bird: city volume, sun through the city shadow map, own soft shadow
export const BIRDLIGHT = /* glsl */`
uniform sampler2D uSelf; uniform mat4 uSelfM; uniform vec4 uSelfI; 
// low in the canyon: warm glow off the wet street from below, and the lit haze of the avenue ahead
vec3 streetGlow(vec3 p,vec3 n){ return (vec3(1.5,.72,.26)*sat(.45-.55*n.y)+vec3(1.6,.80,.32)*pow(sat(dot(n,uSunDir)*.6+.4),2.))*smoothstep(260.,60.,p.y); }
float selfVis(vec3 p,vec3 n,float rnd,float push){ vec3 s=(uSelfM*vec4(p+n*.0022+uSunDir*push,1.)).xyz; if(any(lessThan(s,vec3(.01)))||any(greaterThan(s,vec3(.99))))return 1.; float a=rnd*6.2832,v=0.; float blk=0.,nb=0.;
  for(int i=0;i<5;i++){float r=sqrt((float(i)+.5)/5.),t=a+float(i)*2.39996; float d=textureLod(uSelf,s.xy+vec2(cos(t),sin(t))*r*uSelfI.x*.010,0.).r; if(d<s.z-uSelfI.y*.0016){blk+=d;nb+=1.;}} if(nb<.5)return 1.; float pen=clamp((s.z-blk/nb)/uSelfI.y*.045,.0012,.010)*uSelfI.x;
  for(int i=0;i<8;i++){float r=sqrt((float(i)+.5)/8.),t=a+float(i)*2.39996; v+=step(s.z-uSelfI.y*.0016,textureLod(uSelf,s.xy+vec2(cos(t),sin(t))*r*pen,0.).r);} return v/8.; }
float citySun(vec3 p,float rnd){ float v=0.; for(int i=0;i<4;i++){ vec3 o=(fract(vec3(.25,.75,.5)*float(i)+rnd+vec3(0.,.33,.67))-.5)*.5; v+=sunVis1(p+o);} return v*.25; }
`;
export const FEATHER_FS = FEATHER + BIRDLIGHT + /* glsl */`
uniform sampler2DArray uFeath; uniform float uTuckF,uFill,uGlow,uBack; flat in vec4 fA,fB,fC,fD; in vec3 vP,vN,vT,vS; in vec2 vX;
void main(){
  int L=int(fA.x+.5),K=int(fA.y+.5); float px=ign(gl_FragCoord.xy+5.588238*uFrame); vec4 tx=texture(uFeath,vec3(vX.x*.5+.5,vX.y,fA.x)); if(K==1||K==5)tx.a=max(tx.a,step(.03,vX.y))*smoothstep(.0,K==1?.55:.34,tx.b); /* down has no edge */ else if(fract(fA.z*5.3)>.14)tx.a=max(tx.a,smoothstep(.03,.07,tx.b)*step(.03,vX.y)); if(tx.a<=max(fract(px+fA.z*.618),.06))discard;
  float dx,D,y0; fcoord(L,vX,dx,D,y0); vec3 v=normalize(uCam-vP); vec3 T=normalize(vT),N=normalize(vN); vec3 B=normalize(cross(N,T))*fA.w; float back=dot(N,v)<0.?1.:0.; float ds=length(uCam-vP);
  float y=vX.y,ed=tx.b,seed=fA.z; vec3 cA=fB.rgb,cB=fC.rgb; float tb=.6; if(K==5)cA=mix(cA,cB,smoothstep(.62,.94,y+.10*(tx.r-.5))); /* head feathers change colour along their length: the edges of the pattern dissolve */ float wht=K==1||K==6?1.:K==5?smoothstep(.08,.30,lum(cA)):0.;
  if(uBack>.001&&wht<1.){ float pale=smoothstep(.055,.15,lum(cA)); cA=mix(cA,mix(vec3(lum(cA)),cA,.22)*mix(K==0||K==3?2.7:2.15,1.12,pale)+vec3(.0033,.0036,.0041),uBack*(1.-wht)); if(K!=2)cB=mix(cB,mix(vec3(lum(cB)),cB,.3)*1.35+(K==4?vec3(.021,.022,.024):vec3(.001)),uBack); } /* slate back at its real brightness; the shot plays it darker */ float mark=fC.w,nb=fB.w; vec3 alb=cA; float fw=max(fwidth(y0)*1.2,.012); float yt=mix(y,y0,.30); float shw=(K>=2&&K<=4)?1.:.45; float shaft=smoothstep((.055*(1.1-.8*y)+.010)*shw,.018*(1.1-.8*y)*shw,abs(dx)); float wob=(vn1(D*4.+seed*31.)-.5)*.05;
  if(K==0){ // slate feather: soft dusky bars, dark shaft streak, paler blue fringe
    float bar=0.; float b=(1.-yt+wob)*nb; float f=abs(fract(b*.5+.28+.12*seed)-.5)*2.; bar=smoothstep(.52-fw*nb*.5,.62+fw*nb*.5,f)*smoothstep(1.05,.4,D*.8); alb=mix(cA,mix(cB,cA,.30),bar*mark*.62);
    float streak=exp(-dx*dx/(.0016+.012*(1.-y)))*smoothstep(1.,.75,y); alb=mix(alb,cB,streak*.62); float fr=smoothstep(.20,.03,ed); alb=mix(alb,cA*mix(2.3,1.38,uBack)+vec3(.008,.012,.018),fr*(.75-.27*uBack)); alb*=1.-.42*uBack*smoothstep(.12,.55,ed)*smoothstep(.15,.6,y); /* dark centre, paler edge */ }
  else if(K==1){ // breast and belly: shaft spot growing into crisp transverse bars
    float bar; if(nb<1.5){ float q=sat((y-.70)/.22),wd=(.05+.17*mark)*2.*q*sqrt(1.-q*q); bar=smoothstep(wd+.05,wd-.04,abs(dx))*smoothstep(.0,.07,wd)*smoothstep(.0,.20,mark)*step(.94-mark*1.15,fract(seed*7.7)); } /* a drop on the shaft */ else { float b=(mix(y,y0,.12)+wob*.7)*3.6+.12; float f=abs(fract(b)-.5)*2.; float th=mix(.80,.52,mark); bar=smoothstep(th-.10-fw*3.,th+.10+fw*3.,f)*step(y0,.97); bar*=smoothstep(1.2,.85,D); } alb=mix(cA,cB*mix(vec3(1.),vec3(2.3,1.55,1.05),uBack),bar*min(1.,.35+mark)); alb=mix(alb,cB*1.6,shaft*.18*mark*smoothstep(1.5,2.5,nb)); }
  else if(K==2){ // primary: dark outer web, pale bars on the inner web, thin pale tip
    float inner=step(0.,dx); float ud=back*uBack; float b=(yt+wob*.35+ud*(.05*D*D+.3*wob))*nb*(1.+ud*.16*(fract(seed*9.1)-.5))+ud*.42*(fract(seed*5.7)-.5); float f=abs(fract(b)-.5)*2.; float bar=smoothstep(.42-.10*ud,.58+.14*ud,f)*mix(1.,smoothstep(.12,.55,y)*(.80+.20*fract(seed*3.3)),ud)*inner*smoothstep(.02,.22,D)*smoothstep(1.03,.80,D)*smoothstep(.86,.66,y0); tb=mix(.38,1.,bar); alb=mix(cA,cA*.55,.35*tx.r*inner); alb*=dx<0.?1.18:1.; alb=mix(alb,back>.5?cB:cA*2.2+vec3(.010,.011,.012),bar*mark*mix(.55,.95,back)); if(back>.5)alb=mix(alb,alb*1.3+vec3(.045,.042,.040),.8); alb=mix(alb,vec3(.13,.125,.12),smoothstep(.07,.0,ed)*mix(.20,.8,smoothstep(.6,.96,y))); }
  else if(K==3){ // secondary, tertial
    float ud=back*uBack; float b=(yt+wob*.4+ud*(.07*D*D+.4*wob))*nb*(1.+ud*.18*(fract(seed*9.1)-.5))+ud*.50*(fract(seed*5.7)-.5); float f=abs(fract(b+.1)-.5)*2.; float bar=smoothstep(.40-.04*ud,.62+.20*ud,f)*mix(1.,smoothstep(.10,.60,y)*(.72+.20*fract(seed*3.3)),ud)*smoothstep(1.05,.75,D*(dx<0.?.8:1.)); tb=1.-.62*bar; alb=mix(cA,cB,bar*mark*.62); if(back>.5)alb=mix(vec3(.23,.21,.19),vec3(.055,.052,.052),bar); alb=mix(alb,cA*1.5+.008,smoothstep(.10,.02,ed)*mix(.25,.8,smoothstep(.6,.95,y))); }
  else if(K==4){ // rectrix: blue-grey with black bars widening to a subterminal band, pale tip
    float yy=mix(y,y0,.16)+wob*.30; float b=pow(yy,1.12)*nb; float f=abs(fract(b)-.5)*2.; float wdt=mix(.66,.42,yy); float bar=smoothstep(wdt-.08,wdt+.08,1.-f); bar=1.-bar; bar=max(bar,smoothstep(.835,.85,yy)); bar*=1.-smoothstep(.950,.965,yy); if(back>.5)cA=cA*.9+mix(vec3(.09,.075,.055),vec3(.23,.215,.19),uBack); tb=1.-.70*bar; alb=mix(cA,cB,bar*mark); alb=mix(alb,vec3(.42,.37,.30)*(1.-.3*uBack),smoothstep(.950,.968,yy)); alb*=mix(1.,.86,smoothstep(.4,1.,D)*.6); }
  else if(K==5){ alb=mix(cA,cA*.6,smoothstep(.25,.0,abs(dx))*.35*(1.-.6*wht)); alb=mix(alb,alb*1.35+.004,smoothstep(.25,.05,ed)*.6*(1.-wht)); }
  else { float b=(mix(y,y0,.22)+wob)*nb*mix(1.,1.45,uBack)+.1+mix(.3*seed,fract(seed*7.3),uBack); float f=abs(fract(b)-.5)*2.; float th=mix(.40,.52,uBack); float bar=smoothstep(th-fw*2.,th+.20+fw*2.,f)*step(y0,.96); alb=mix(cA,mix(cB,vec3(lum(cB)),.6*uBack),bar*mark*mix(.85,.78,uBack)); }
  alb*=mix(.78,1.20,tx.r); if(K>=2&&K<=4)alb=mix(alb,back>.5?vec3(.30,.26,.21):vec3(.022,.018,.016),shaft*.85);else alb=mix(alb,alb*.45,shaft*mix(.5,.10,wht));
  // relief: barb corduroy, raised shaft, and the mean plumage surface so the coat reads as one soft layer
  float det=smoothstep(2.6,.5,ds); vec3 n=N; float soft=K==5?.5:K<2||K==6?.55:.15; n=normalize(mix(N,normalize(vS),soft)); float ribs=(tx.g-.5)*.32*det; n=normalize(n+T*ribs+B*(dx<0.?-1.:1.)*(1.-smoothstep(.0,.10,abs(dx)))*((K>=2&&K<=4)?.25:.10)*det); if(back>.5)n=-n; vec3 ng=back>.5?-N:N;
  if(dot(n,v)<.02)n=normalize(n+v*(.03-dot(n,v)));
  // occlusion where the feathers ahead lie over this one, plus a little at the lateral overlaps
  float lo=fD.z; float ao=K==1||K==5?mix(mix(.42,.60,wht),1.,smoothstep(lo-.22,lo+.13,y)):mix(.38,1.,smoothstep(lo-.32,lo+.16,y)); if(K>=2&&K<=4)ao=mix(.55,1.,smoothstep(.05,.4,y))*mix(1.,.72,smoothstep(.45,1.,D)*(dx>0.?1.:0.)*(1.-back)); ao*=mix(.86,1.,smoothstep(1.,.6,D));
  // structural blue: slate keeps its hue under an orange sun
  vec3 sunC=uSunCol*mix(mix(vec3(.78,1.12,3.0),vec3(.30,.48,1.75),uBack),vec3(.95,1.03,1.25),K==2&&back>.5?1.:wht); sunC*=mix(1.,1./(1.+2.2*sat(dot(n,uSunDir))),uBack*(1.-wht)*(1.-back)); /* slate held down in full sun: the eye of the camera is set for the dark street below */ float rnd=fract(px+fA.z*.37); float cs=citySun(vP,rnd),sv=cs>0.?cs*selfVis(vP,ng,rnd,0.):0.; float nl=dot(n,uSunDir); vec3 irr=ambient(vP,n)*uFill; irr=mix(irr,lum(irr)*mix(mix(vec3(.80,1.,1.32),vec3(.97,1.,1.07),uBack),vec3(.98,1.,1.10),uGlow),mix(.72,.90,uBack)*(1.-wht)); irr*=mix(vec3(1.),vec3(.98,.92,.83),wht*uBack); irr+=lum(irr)*mix(vec3(1.55,.84,.46),vec3(1.12,.94,.84),uBack*(1.-wht))*mix(mix(2.6,1.35,uBack),.9,wht)*(1.-cs); /* crossing a tower's shadow: bounce from the sunlit facades around, which the coarse volume misses */ irr+=streetGlow(vP,n)*uGlow;
  float wrap=.22; vec3 dif=alb/PI*(irr*ao+sunC*sat((nl+wrap)/(1.+wrap))*sat((dot(ng,uSunDir)+.3)/.35)*sv*mix(ao,1.,.45));
  // light through thin vanes: warm glow, blocked by shafts and by whatever lies on the sunward side
  float thin=fD.w*mix(1.,.10,uTuckF)*(1.-.75*shaft)*mix(1.,.55,smoothstep(.5,.1,y)); float tv=cs>0.?cs*selfVis(vP,-ng,rnd,.004):0.; vec3 tc=pow(max(alb,vec3(.004)),vec3(.62))*vec3(1.,.80,.60); float mu=max(dot(-v,uSunDir),0.); dif+=tc/PI*uSunCol*sat(-dot(ng,uSunDir)*.9+.1)*thin*tv*(.34+.5*pow(mu,6.));
  vec3 tirr=ambient(vP,-n)*uFill; dif+=tc/PI*tirr*thin*.16*ao;
  // keratin sheen along the barbs and a downy rim that lights up against the sun
  float nv=max(dot(n,v),.0); float rough=(K>=2&&K<=4)?.50:.66; float gl=K==5?.03:K==1||K==6?.15:(K>=2&&K<=4)?.055:.05; vec3 sp=min(sunSpec(n,v,vec3(.04),rough,nl),vec3(1.2,.9,.6))*sv*gl*ao; vec3 eb=envBRDF(vec3(.04),rough,max(nv,.05)); vec3 rf=ambient(vP,normalize(reflect(-v,n)+n*.6)); rf=mix(rf,vec3(lum(rf)),.65*uBack*(1.-wht)); sp+=rf/PI*eb*ao*(K==5?.08:K==1||K==6?.6:.11);
  float rim=pow(1.-nv,3.2); sp+=(alb*.8+(K==5?.035:.055))*uSunCol*rim*(.02+.75*pow(mu,3.))*max(cs*mix(.25,1.,sv),.22*uGlow)*ao*.35; sp+=(alb*.6+.006)*irr/PI*rim*.6*ao;
  if(K<2||K>4){ /* against the sun every body feather ends in a fringe of lit down */ float hz=pow(1.-max(dot(normalize(vS),v),0.),mix(4.5,2.6,wht))*(.35+.65*smoothstep(.60,.05,ed)); sp+=(alb*.75+mix(.045,.09,wht))*vec3(1.,.93,.80)*uSunCol*hz*smoothstep(-.1,.85,dot(-v,uSunDir))*max(tv,sv)*1.5*uBack; }
  if(uBack>.001){ /* the live bird is seen from behind for hours, against the sun or a dark wall: it must keep its shape. 0 in the shot */
    float fl=(K>=2&&K<=4)?1.:0., up=.5+.5*n.y; vec3 sk=sky(normalize(n+vec3(0.,.55,0.)),7.); sk=mix(vec3(lum(sk)),sk,mix(.12,.30,wht));
    dif+=alb*sk*(.10+.42*up*up)*mix(ao,1.,.25)*uBack; /* the strip of open sky between the roofs, still there when the wing stands on edge */
    vec3 rd=reflect(-v,n); vec3 sh=sky(normalize(rd+vec3(0.,.35,0.)),6.); sp+=mix(vec3(lum(sh)),sh,.45)*pow(1.-nv,3.)*.055*ao*uBack; /* sheen of the sky at grazing angles draws the outline */
    float open=smoothstep(.34,.72,y)*(1.-.8*uTuckF), bk=pow(mu,2.5)*max(cs,.25*uGlow), lit=max(max(sv,tv),.35*uGlow), fr=smoothstep(.16,.02,ed)*(1.-shaft)*smoothstep(.50,.98,y);
    dif+=vec3(1.,.86,.70)*uSunCol*fl*fD.w*bk*lit*open*tb*.0125*(1.-.8*shaft)*(1.-.45*smoothstep(.35,.9,D)*step(0.,dx))*uBack; /* single vanes let the low sun through, barred; quills, coverts and overlaps do not */
    float end=pow(sat(dot(n,normalize(uSunDir*vec3(1.,0.,1.)))*.7+.3),2.); dif+=alb*uSunCol*.085*end*mix(.35,1.,uGlow)*ao*uBack; /* the bright end of the street, also where the sun itself is hidden */
    sp+=uSunCol*bk*max(max(sv,tv),.10*uGlow)*(fr*mix(.012,.022,fl)+mix(.022,.07,fl)*pow(1.-nv,4.)*(.2+.8*ao))*vec3(.92,.96,1.08)*uBack; /* grazing light on the vane tips and along the leading edge */ }
  emitG(dif+sp,n,.75,0.,vec3(0),1.); }`;

// ------------------------------------------------ solid parts
export const SOLID_VS = RIG + /* glsl */`
in vec3 aP2,aN2,aCol; in vec2 aM; uniform mat4 uFootR,uFootL,uFootRP,uFootLP; uniform vec4 uCurl; /* right, previous right, left, previous left */
#ifndef SHADOW
out vec3 vP,vN,vC,vL; flat out float vM;
#endif
vec3 place(float curl,mat4 fr,mat4 fl,vec4 hq,float tp,float nk,vec3 ho,out vec3 n){ vec3 p; if(aM.y>.5){ mat4 f=aM.y<1.5?fr:fl; p=(f*vec4(mix(aP2,position,curl),1.)).xyz; n=mat3(f)*normalize(mix(aN2,normal,curl)); } else { p=position; p.xy*=1.-uTuck*.045*smoothstep(-8.,-5.5,p.z)*smoothstep(9.,6.,p.z)*step(.5,aM.x+1.); if(aM.x<.5)p.xy=mix(p.xy,vec2(0.,.3),uBack*max(.80*smoothstep(-13.6,-11.6,p.z)*smoothstep(1.5,-4.5,p.z)*smoothstep(.04,.45,length(hq.xyz)),.6*smoothstep(7.5,11.,p.z))); /* the skin shrinks to a thin core where the turned neck folds, or it would come out through the feathers */ p=loose(p,nk); vec4 q=headQ(hq,p.z<-13.?-13.:p.z); vec3 J=hub(hq); p=J+qrot(q,p-J)+reach(p.z,nk,ho); n=qrot(q,normal); rump(tp,p,n); } return p*.01; }
void main(){ vec3 n; vec3 p=place(aM.y<1.5?uCurl.x:uCurl.z,uFootR,uFootL,uHead,uTailP.x,uNeck.x,uOff,n); vec4 w=uBody*vec4(p,1.);
  #ifdef SHADOW
  gl_Position=uSunVP*w;
  #else
  vec3 n1; vec3 p1=place(aM.y<1.5?uCurl.y:uCurl.w,uFootRP,uFootLP,uHeadP,uTailP.y,uNeck.y,uOffP,n1); vP=w.xyz; vN=mat3(uBody)*n; vC=aCol; vM=aM.x; vL=position; vCur=uVP*w; vPrv=uPrevVP*(uBodyP*vec4(p1,1.)); gl_Position=uPV*w;
  #endif
}`;
export const SOLID_FS = BIRDLIGHT + /* glsl */`
in vec3 vP,vN,vC,vL; flat in float vM;
void main(){ vec3 n=normalize(vN),v=normalize(uCam-vP); int M=int(vM+.5); vec3 alb=vC; float rough=.8,f0=.04,ao=1.; float px=fract(ign(gl_FragCoord.xy)+.6180340*mod(uFrame,1024.)); /* even steps from frame to frame, so half shadows settle quickly */
  if(M==0){alb*=.75;ao=.7;} else if(M==1){ rough=.42; f0=.045; alb*=.80+.4*vn3(vL*vec3(7.,7.,2.)); } 
  else if(M==2){ // scutes and pebbled skin
    if(vL.z<-12.){ alb*=.93+.14*vn3(vL*vec3(16.,16.,7.)); rough=.46; } /* cere and lids: smooth, waxy */ else { float s=vn3(vL*14.),q=abs(fract(vL.y*3.6+vL.z*2.2+.3*s)-.5)*2.; alb*=mix(.84,1.04,smoothstep(.0,.5,q))*(.90+.20*s)*vec3(1.,.90,.9); n=normalize(n+(h33(floor(vL*9.))-.5)*.07); rough=.42; } }
  else if(M==3){ rough=.22; f0=.05; } else if(M==4){ rough=.05; f0=.045; }
  if(dot(n,v)<.02)n=normalize(n+v*(.03-dot(n,v))); float cs=citySun(vP,px),pu=vL.z<-12.&&M<4?.005:0.,sv=cs>0.?cs*.5*(selfVis(vP,n,px,pu)+selfVis(vP,n,fract(px*7.+.5),pu)):0.; /* few pixels, so twice the taps: bare skin shows every grain of a half shadow */ float nl=dot(n,uSunDir),nv=max(dot(n,v),.03); vec3 irr=ambient(vP,n); if(M==2)irr=mix(irr,lum(irr)*vec3(1.30,.98,.70),.85); /* yellow skin stays yellow under a blue sky */
  vec3 c=alb/PI*(irr*ao+uSunCol*sat((nl+(M==2?.18:.0))/(M==2?1.18:1.))*sv); if(M==2)c+=alb*vec3(1.,.5,.2)*uSunCol*.05*sat(-nl)*cs; c+=sunSpec(n,v,vec3(f0),rough,nl)*(M==4?cs:sv); vec3 r=reflect(-v,n),eb=envBRDF(vec3(f0),rough,nv); vec3 env; float ht;
  if(M==4||M==3||M==1){ env=traceRefl(vP+r*.3,r,r,rough,.01,ht); if(M==4){ /* wet and almost black: only what is bright shows in it, and there is always one catch light, high and towards the sun */
      float l=lum(env); env=mix(env,vec3(l),.5)*smoothstep(.15,2.2,l); env=min(env,vec3(1.6)); eb=min(eb,vec3(.07)); vec3 kd=normalize(vec3(uSunDir.x,0.,uSunDir.z)*.55+vec3(0.,.62,0.)+v*.75),h=normalize(kd+v); c+=mix(vec3(lum(sky(kd,5.))),uSunCol*.5,.35*cs)*.16*smoothstep(.978,.990,dot(n,h)); }
    else env=min(mix(env,ambient(vP,n)/PI,.35),vec3(3.)); } else env=ambient(vP,normalize(mix(r,n,rough)))/PI; c+=env*eb*(M==0?0.:M==4?.8:M==1?.7:1.);
  emitG(c,n,.7,0.,vec3(0),1.); }`;
export const SHADOW_FS = /* glsl */`out vec4 o; void main(){o=vec4(1);}`;
