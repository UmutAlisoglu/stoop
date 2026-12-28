import * as THREE from 'three';
import { mat } from '../engine/core.js';
import { SURF } from './textures.js';
import { WEATHER, SHADE, INTERIOR, GLASS, ACCENT } from './materials.js';
import { KU, ZLO, ZSPAN, REAL } from './kitbake.js';
import { BLANK, ID } from './kit.js';

// Every wall and flat roof of the city that is not close enough for real geometry. One box per building tier, one draw per group of blocks.
// The wall is laid out with exactly the arithmetic that places the real bays (stream.js), the relief of the module is ray-marched
// from the photographs taken by kitbake.js, and glass and stone go through the same functions as the real thing. Where the real bays
// stand (closer than uKit.x, jittered per bay) the wall steps aside.
//   aI: seed, masonry layer, roof kind (-1 none), height of the ground floor      aT: tint, 1 for curtain walls
//   aS: style of the +x, -x, +z, -z side (BLANK = no windows, + n/64 = with painted advert n)      aG: ground floor module per side      aR: tint and layer of rear walls
const VS = /* glsl */`
in vec4 aI,aT,aS,aG,aR; out vec3 vP; flat out vec3 vN,vA,vB; flat out vec4 vI,vT,vR; flat out vec2 vS;
void main(){ vec3 c=instanceMatrix[3].xyz,s=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z)*.5; vA=c-s; vB=c+s; vN=normal; vI=aI; vT=aT; vR=aR; vec3 p=c+position*2.*s;
  vS=normal.x>.5?vec2(aS.x,aG.x):normal.x<-.5?vec2(aS.y,aG.y):normal.z>.5?vec2(aS.z,aG.z):vec2(aS.w,aG.w);
  if(normal.y<-.5||(normal.y>.5&&aI.z<-.5))p=c; vP=p; vec4 w=vec4(p,1.); vCur=uVP*w; vPrv=uPrevVP*w; gl_Position=uPV*w; }`;
const FS = INTERIOR + SURF + '\n#define NOSHOP\n#define AVGC .16\n#define AVGM .34\n' + GLASS + WEATHER + SHADE + ACCENT + /* glsl */`
in vec3 vP; flat in vec3 vN,vA,vB; flat in vec4 vI,vT,vR; flat in vec2 vS; uniform sampler2DArray uKA,uKB,uKC,uKV; uniform sampler2D uKI,uAds;
${REAL}float relief(vec2 q,float st,float l){ return textureLod(uKA,vec3(q,st),l).a*${ZSPAN.toFixed(3)}+(${ZLO}); }
vec4 info(int a,int b){ ivec2 p=ivec2(a,b); return texelFetch(uKI,p,0); }
void main(){
  vec3 N=vN,V=vP-uCam; float dist=length(V),rnd=ign(gl_FragCoord.xy+5.588*uFrame),rn2=fract(rnd*7.13+.37); vec3 rd=V/dist,T=cross(vec3(0.,1.,0.),N);
  vec2 q=vec2(dot(vP,T),vP.y),gx=dFdx(q),gy=dFdy(q),rx=dFdx(vP.xz),ry=dFdy(vP.xz);
  vec3 P=vP,n=N,alb=vec3(.3),fb=vec3(0.),c=vec3(0.),gb=vec3(0.),gF=vec3(0.),gf0=vec3(.05),gn=N; float rough=.8,metal=0.,ao=1.,g=0.,F=0.,gr=.03,gd=0.; vec2 nxy; float h; bool wet=false; float litShare=0.; vec3 lt=N;
  /* roofs and blank walls share one call: every call is a copy that has to be compiled */
  bool top=N.y>.5,X=abs(N.x)>.5; float y=vP.y-vA.y,k=vI.z,layer=top?(k<.5?5.:k<1.5?11.:k<2.5?11.:k<3.5?10.:3.):vI.y,sv0=floor(vI.x*37.)*.77; bool base=y<vI.w,blank=!top&&(base?vS.y:vS.x)>${BLANK}.-.5; if(blank)layer=vR.w;
  vec2 uvm=(top?vP.xz:vec2(X?vP.z:vP.x,vP.y))+vec2(sv0,0.),sg=vec2(X?-sign(N.x):sign(N.z),1.),ux=top?rx:gx*sg,uy=top?ry:gy*sg; /* world coordinates run against the wall's own on two sides */
  if(top||blank)sampleSurfG(layer,uvm,ux,uy,alb,h,nxy,rough,ao);
  if(top){
    if(k>1.5&&k<2.5){ alb=mix(alb,vec3(.42,.43,.44),.8); rough*=.8; } else if(k>2.5&&k<3.5)alb*=1.35;
    roofTop(vP,layer,alb,rough,nxy,ao); vec2 e=min(vP.xz-vA.xz,vB.xz-vP.xz);
    { /* big roofs were laid and mended in fields, with loose gravel along the edge behind a strip of metal */ float m1=min(e.x,e.y),wide=smoothstep(14.,22.,min(vB.x-vA.x,vB.z-vA.z)),px=dist*.0012; vec2 fc=vP.xz/vec2(13.,19.)+vI.x*31.; vec2 ff=abs(fract(fc)-.5)*vec2(13.,19.); float seam=smoothstep(.10+px,.02,min(6.5-ff.x,9.5-ff.y)); alb*=mix(1.,(.66+.62*h12(floor(fc)))*(1.-.45*seam),wide); float gb_=wide*smoothstep(2.0+px,2.0-px,m1); alb=mix(alb,vec3(.30,.28,.25)*(.55+.9*h12(floor(vP.xz*14.))*smoothstep(.05,.01,px)+.45*smoothstep(.01,.05,px)),gb_*.85); rough=mix(rough,.9,gb_); alb=mix(alb,vec3(.42),wide*smoothstep(.05+px,.02,abs(m1-2.0))*.8); }
    ao*=mix(.5,1.,smoothstep(.2,1.9,min(e.x,e.y))); alb*=mix(.72,1.,smoothstep(.3,1.6,min(e.x,e.y)+vn2(vP.xz*.8)-.5));
    n=normalize(vec3(nxy.x,sqrt(max(.05,1.-dot(nxy,nxy))),nxy.y)); rough=clamp(sqrt(rough*rough+min(.18,dist*.0006)*.4),.04,1.); wet=rough<.42;
  } else {
    float u=q.x-min(dot(vA,T),dot(vB,T)),width=abs(dot(vB-vA,T)),st=base?vS.y:vS.x,yb=vA.y;
    vec4 tint=vT; if(blank||floor(st+.01)==${ID.rear}.){ tint=vec4(vR.rgb,0.); layer=vR.w; }
    if(blank){ // party wall: common brick, bricked-up openings, old flue lines, sometimes a painted advert
      alb*=tint.rgb; vec2 cell=vec2(3.7,3.3),id=floor(vec2(u,y)/cell),f=fract(vec2(u,y)/cell)*cell; float r=h12(id+floor(vI.x*991.)); if(r<.10){ vec2 o=abs(f-vec2(1.7,1.75))-vec2(.55,.85); float in_=step(max(o.x,o.y),0.),ed=smoothstep(.07,.0,abs(max(o.x,o.y))); alb*=mix(1.,.72+.5*fract(r*77.),in_)*(1.-.35*ed); }
      alb*=.80+.34*vn2(vec2(u*.21,y*.13)+vI.x*31.); float a=fract(st)*64.; if(a>.5){ float id2=floor(a+.5)-1.; vec2 sz=min(vec2(width*.82,y+1e3),vec2(13.)); float hgt=sz.x*1.12,top=vB.y-vA.y-2.4; vec2 p=vec2((u-width*.5)/sz.x+.5,(y-top+hgt)/hgt); if(all(greaterThan(p,vec2(0.)))&&all(lessThan(p,vec2(1.)))){ vec2 t=(vec2(mod(id2,4.),1.-floor(id2/4.))+p)/vec2(4.,2.),k=vec2(.25,.5)/vec2(sz.x,hgt); vec4 s=textureGrad(uAds,t,gx*k,gy*k); float wear=smoothstep(.25,.75,h*.6+.5*vn2(vec2(u,y)*1.3)+.25*vn2(vec2(u,y)*.23+7.)); alb=mix(alb,s.rgb*s.rgb*(.55+.45*ao),s.a*mix(.55,.93,wear)); rough=mix(rough,.7,s.a); } }
      weather(uvm,vP.y,vI.x,layer==9.?1.:0.,alb,rough); n=normalize(N*sqrt(max(.05,1.-dot(nxy,nxy)))+T*sg.x*nxy.x+vec3(0.,nxy.y,0.));
    } else {
      st=floor(st+.01); int si=int(st); vec4 K0=info(0,si),K1=info(1,si),K2=info(2,si); float W=K0.x,H=K0.y;
      /* the same rows and columns as the real bays: segments of 24 storeys, the last one takes the rest */
      float nb=max(1.,floor(width/W+.5)),sx=width/(nb*W),f0=0.,sy=1.,ys=0.; if(base)sy=vI.w/H; else { float tot=vB.y-vA.y-vI.w,step_=H*24.,m=max(0.,floor(tot/step_-1.4)+1.),s=min(m,floor((y-vI.w)/step_)); ys=vI.w+s*step_; float len=s<m?step_:tot-m*step_; sy=len/(max(1.,floor(len/H+.5))*H); f0=floor((yb+ys)/H+.5); }
      vec2 S=vec2(sx,sy),p0=vec2(u,y-ys)/S,WH=vec2(W,H); vec2 bf=floor(p0/WH); vec3 bc=vP+T*((bf.x+.5)*W*sx-u)+vec3(0.,(bf.y+.5)*H*sy+ys-y,0.); /* centre of this bay */
      if(realBay(bc,N,K2.z,base,bf+vec2(X?0.:N.z>0.?40.:80.,f0),vI.x,.995))discard;
      vec3 d=vec3(dot(rd,T)/sx,rd.y/sy,dot(rd,N)); float dz=min(d.z,-1e-3); vec2 fx=gx/S/WH,fy=gy/S/WH,fw=abs(fx)+abs(fy); float gap=K2.x>0.?min(K2.z,W):W,fm=max(fw.x*W/gap,fw.y),slope=max(abs(d.x),abs(d.y))/-dz,/* relief only while its ribs are some pixels apart and the eye still gets between them: finer than that it would be noise */ flat_=max(max(smoothstep(.15,.40,fm),smoothstep(.35,.95,slope*(K1.y-K1.x)/gap)),uKit.w),t=0.,z=0.,sideShare=0.; vec3 hn=N; bool side=false,rib=false; float sgn=d.x>0.?1.:-1.;
      vec2 p=p0;
      if(rn2>flat_){
        /* nearest rib crossed by the ray, exactly */
        float tb=1e6; if(K2.x>0.){ float tr=K2.y/dz,ur=p0.x+d.x*tr,k=floor(ur/K2.z+.5),off=ur-k*K2.z; if(abs(off)<K2.x)tb=tr; else { float kc=off*sgn>0.?k+sgn:k,us=kc*K2.z-sgn*K2.x,ts=(us-p0.x)/d.x; if(abs(d.x)>1e-4&&dz*ts>-.04){ tb=ts; rib=true; } } }
        float t0=K1.y/dz,t1=min((K1.x-.01)/dz,tb),l=clamp(log2(max(min(fw.x,fw.y),1e-5)*256.)-.5,0.,3.),dt=(t1-t0)/13.,tt=t0+dt*rnd,tp=t0; bool hit=false;
        for(int i=0;i<13;i++){ vec3 a=vec3(p0,0.)+d*tt; if(a.z<relief(a.xy/WH,st,l)){ hit=true; break; } tp=tt; tt+=dt; }
        if(hit){ float a=tp,b=tt; for(int i=0;i<5;i++){ float m=.5*(a+b); vec3 r=vec3(p0,0.)+d*m; if(r.z<relief(r.xy/WH,st,l))b=m; else a=m; } t=b; rib=false; } else t=t1;
        p=p0+d.xy*t; z=d.z*t; P=vP+rd*t;
        if(rib&&!hit){ hn=-sgn*T; side=true; p.x+=sgn*.02; } else if(hit){ float e=.035; if(z<relief(p/WH,st,l)-.02){ float hx=relief(vec2(p.x-sgn*e*1.6,p.y)/WH,st,l),hy=relief(vec2(p.x,p.y-sign(d.y)*e*1.6)/WH,st,l); if(hx<z){ hn=-sgn*T; side=true; p.x+=sgn*e*.5; } else if(hy<z){ hn=vec3(0.,-sign(d.y),0.); side=true; p.y+=sign(d.y)*e*.5; } } }
      }
      vec2 w=p/WH; vec4 A=textureGrad(uKA,vec3(w,st),fx,fy),B=textureGrad(uKB,vec3(w,st),fx,fy),C=textureGrad(uKC,vec3(w,st),fx,fy); g=side?0.:C.b; float inv=1./max(1.-C.b,.04);
      if(rn2<=flat_){ vec2 s=abs(d.xy)/-dz; s/=1.+s; vec4 v=textureLod(uKV,vec3((s*15.+.5)/16.,st),0.); g*=v.r; sideShare=v.g; litShare=v.b*max(-sgn*dot(uSunDir,T),0.); lt=-sgn*T; }
      /* ------------------------------------------------ wall */
      vec2 bfl=floor(p/WH),mp=p-bfl*WH; float bay=bfl.x+(X?0.:N.z>0.?40.:80.),fl=bfl.y+f0;
      if(g<.995){ vec2 uw=hn.y!=0.?P.xz:vec2(abs(hn.x)>.5?P.z:P.x,P.y); uw.x+=sv0; vec3 s; float r2,ao2; sampleSurfG(layer,uw,ux,uy,s,h,nxy,r2,ao2); vec3 a=A.rgb*inv; a=2.*a*a; float pm=sat(C.r*inv),ac=sat(C.a*inv);
        alb=a*mix(vec3(1.),s*tint.rgb/.35,pm); if(ac>.01)alb*=mix(vec3(1.),accent(vec2(bay,vI.x))/.35,ac); metal=sat(C.g*inv); rough=mix(B.z,r2*B.z*2.,pm); ao=mix(1.,ao2,pm)*B.w*(1.-.45*sideShare); if(abs(hn.y)<.5)weather(uw,P.y,vI.x,layer==9.?1.:metal,alb,rough);
        vec2 bn=(B.xy*2.-1.)*(side?0.:1.); vec3 m=side?hn:normalize(T*bn.x+vec3(0.,bn.y,0.)+N*sqrt(max(.03,1.-dot(bn,bn)))); vec3 Tm=abs(m.y)>.9?vec3(1.,0.,0.):vec3(abs(m.x)>.7?0.:1.,0.,abs(m.x)>.7?1.:0.),Bm=abs(m.y)>.9?vec3(0.,0.,1.):vec3(0.,1.,0.); n=normalize(m*sqrt(max(.05,1.-dot(nxy,nxy)))+(Tm*nxy.x+Bm*nxy.y)*pm); hn=side?hn:m;
        if(side&&abs(hn.y)<.5)gSun=sat((z-K2.y+.012+K2.z*max(dot(uSunDir,N),0.)/max(abs(dot(uSunDir,T)),.02))/.02); }
      /* ------------------------------------------------ window */
      if(g>.005){ vec4 R=vec4(0.,0.,W,H),K=vec4(0.); float bd=1e3; int np=int(K0.z+.5); for(int i=0;i<np;i++){ vec4 r=info(3+i,si); vec2 e=max(r.xy-mp,mp-r.xy-r.zw); float o=max(e.x,e.y); if(o<bd){ bd=o; R=r; K=info(11+i,si); } }
        vec2 uv=clamp((mp-R.xy)/R.zw,0.,1.); float far=smoothstep(.16,.62,max(fw.x*W/max(K.z*W,3.),fw.y)); if(far>.5&&K.y<1.5)K.y=0.;
        glassBody(P,N,rd,uv,vec4(bay,fl,vI.x,W),vec4(tint.rgb,K0.w>.5?1.:0.),vec4(R.zw,K.y,max(K.z,1.)),vec3(mp*S,z),vec3(dot(V,T),V.y,dot(V,N)),S,abs(gx.y)+abs(gy.y),far,gb,gn,gF,gf0,gr,gd); if(far>0.&&K.y<1.5){ /* lights never average out completely: clusters of windows as large as a pixel stay brighter or darker than the rest */
          vec2 cs=exp2(ceil(log2(max(vec2(fw.x/max(K.z,1.),fw.y)*1.3,1.)))),id=floor(vec2(floor(bay/max(K.z,1.)),fl)/cs); float r=h13(vec3(id,floor(vI.x*991.)+cs.y*7.)); gb=mix(gb,gb*K1.w*mix(1.,.12+6.2*r*r*r*r*r*r,1./(1.+.18*max(cs.x*cs.y-1.,0.)))+.004*tint.rgb,far); } }
      hn=normalize(hn); if(side||hn.y!=0.)N=side?hn:N;
    }
  }
  if(g<.995){ float Fs; vec3 f1; { float gz=graze(N,n); if(litShare>.002){ float want=gz*max(dot(n,uSunDir),0.)+litShare; n=normalize(n+lt*litShare); gz=want/max(dot(n,uSunDir),1e-3); } gSun*=gz; } rough=clamp(sqrt(rough*rough+min(.18,dist*.0006)*.4),.04,1.); c=shadeSolid(P,N,n,alb,rough,metal,ao,rnd,f1,Fs)*(1.-g); fb=wet?vec3(0.):f1*(1.-g); F=wet?0.:Fs*(1.-g); if(wet)c-=f1; }
  /* one traced ray for the window or the puddle */
  if(g>.005||wet){ vec3 rn=wet?n:gn,r=reflect(rd,rn),sp; float ht,rr=wet?rough:gr; if(wet)r.y=abs(r.y)+.01;
    /* beyond the range of the rays only the sky, darker near the ground. The change is gradual: a cut would show as a grainy ring */ float fk=smoothstep(.6,1.,dist/uKit.z); if(fk<1.)sp=traceRefl(P,vN,normalize(r),rr,.0012,ht); if(fk>0.){ vec3 s2=sky(normalize(vec3(r.x,abs(r.y)*.8+.03,r.z)),2.)*mix(.35,1.,smoothstep(10.,190.,P.y+r.y*150.)); s2=mix(vec3(lum(s2)),s2,.8); sp=fk<1.?mix(sp,s2,fk):s2; }
    if(wet){ vec3 eb=envBRDF(vec3(.04),rough,max(dot(n,-rd),.03)); fb=sp*eb; c+=fb; F=lum(eb); }
    else { vec3 f=sp*gF,a=gb*(1.-gF)+f; float nl=dot(gn,uSunDir),sv=dot(vN,uSunDir)>-.01?sunVis1(P+vN*.3):0.; a+=sunSpec(gn,-rd,gf0,gr,nl)*sv; a+=gd*vec3(.0255,.0242,.0216)*uSunCol*max(nl,0.)*sv; c+=a*g; fb+=f*g; F+=lum(gF)*step(gr,.4)*g; if(g>.5){ n=gn; rough=gr; } } }
  emitG(c,n,rough,F,fb,0.); }`;
export const FU = { uAds: { value: null } }; // painted adverts, 4 x 2 atlas (ads.js)
export const facadeMat = () => mat(VS, FS, { name: 'facade', uniforms: { ...KU, ...FU } });
// drawn before everything else: the same boxes a little smaller, depth only. Whatever stands behind a building is then rejected before its expensive shader runs
export const coreMat = () => mat(`void main(){ vec4 w=instanceMatrix*vec4(position,1.); vCur=uVP*w; vPrv=uPrevVP*w; gl_Position=uPV*w; }`, `void main(){ emitG(vec3(0),vec3(0,0,1),0.,0.,vec3(0),0.); }`, { name: 'core', nolight: true });
