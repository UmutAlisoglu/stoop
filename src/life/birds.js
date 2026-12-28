import * as THREE from 'three';
import { U, mat, rng, clamp, smooth, lerp } from '../engine/core.js';
import { pos as falconPos, cameraPose, noise } from '../shot/timeline.js';
import { pigeonGeo, downGeo } from './birds-geo.js';
import { buildHelis } from './birds-heli.js'; import { buildFlocks, buildDown, LIVE_BIRDS } from './flocks.js';

// ------------------------------------------------------------------ pigeon rig, evaluated twice (now and previous frame)
const RIG = /* glsl */`
in vec3 aPp,aNp; in vec4 aM,aW0,aW1;
in vec4 iP,iQ,iPp,iQp,iF,iG,iH; // pos,scale | quat | prev pos,perched | prev quat | phase, prev phase, beat, static fold | tail spread, tail pitch, legs, seed | head yaw, head pitch, clap bias, prev beat
uniform float uDt;
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 wingP(vec2 lw,float ph,float amp){
  float c=cos(ph),s=sin(ph),dn=max(0.,s),up=max(0.,-s); float fold=clamp(iF.w+amp*.88*pow(up,.75),0.,1.);
  float p1=.10+iH.z+amp*1.12*c, p2=.04-amp*1.05*up+amp*.20*dn-iF.w*.12, t1=amp*(-.32*dn+.34*up)+.05, t2=amp*(-.62*dn+.75*up)+.03; float bend=.005+amp*(.030*dn-.012*up);
  const vec2 W0=vec2(.122,.028); vec2 W=mix(W0,vec2(.066,.043),fold); vec2 r=aW0.xy; bool hand=aW1.w>.5;
  if(!hand)r=vec2(r.x*W.x/W0.x,r.y+(W.y-W0.y)*r.x/W0.x); else {float b=fold*1.18,cb=cos(b),sb=sin(b);vec2 q=r-W0;r=W+vec2(q.x*cb+q.y*sb,-q.x*sb+q.y*cb);}
  float a=mix(aW0.z,aW0.w,fold); vec2 d=vec2(cos(a),-sin(a)),e=vec2(sin(a),cos(a)); vec2 p=r+d*lw.x+e*lw.y; float k=lw.x/.17;
  float h=aW1.z-abs(lw.y)*.16+lw.y*(hand?.20:.10)+(hand?bend*k*k*1.5:0.)-lw.x*lw.x*(hand?.25:1.5);
  float th=hand?t2:t1; h+=(p.y-W.y*.5)*sin(th)*-1.; p.y=W.y*.5+(p.y-W.y*.5)*cos(th);
  vec2 o; if(!hand)o=vec2(p.x*cos(p1)-h*sin(p1),p.x*sin(p1)+h*cos(p1)); else {float q=p1+p2; vec2 b=W.x*vec2(cos(p1),sin(p1)); float x=p.x-W.x; o=b+vec2(x*cos(q)-h*sin(q),x*sin(q)+h*cos(q));}
  return vec3(aM.w*(.030+o.x),.020+o.y,-.040-p.y); }
vec3 tailP(vec2 lw,float perched){ float a=aW0.z*mix(iG.x,.09,perched); vec3 p=vec3(aW0.x+sin(a)*lw.x+cos(a)*lw.y,aW1.z-abs(lw.y)*.10-lw.x*lw.x*.9*(1.-perched)*aW0.z*aW0.z,cos(a)*lw.x-sin(a)*lw.y); float t=mix(iG.y,-.36,perched),c=cos(t),s=sin(t); p.yz=vec2(p.y*c+p.z*s,-p.y*s+p.z*c); return p+mix(vec3(0,.006,.104),vec3(0,-.036,.086),perched); }
vec3 local(float ph,float amp,float perched,out vec3 n){
  if(aW1.w>-.5){ vec2 lw=aW1.xy; bool tl=aW1.w>1.5; if(!tl&&perched>.5){n=vec3(0,1,0);return vec3(0);} const float e=.0015; vec3 p,a,b; if(tl){p=tailP(lw,perched);a=tailP(lw+vec2(e,0),perched);b=tailP(lw+vec2(0,e),perched);}else{p=wingP(lw,ph,amp);a=wingP(lw+vec2(e,0),ph,amp);b=wingP(lw+vec2(0,e),ph,amp);}
    n=normalize(cross(a-p,b-p)); if(tl)n=n.y<0.?-n:n; else {n*=aM.w; } return p; }
  vec3 p=mix(position,aPp,perched); n=normalize(mix(normal,aNp,perched)); float m=aM.x;
  if(m>.5&&m<3.5){ vec3 c=mix(vec3(0,.010,-.100),vec3(0,.112,-.066),perched); float cy=cos(iH.x),sy=sin(iH.x),cx=cos(iH.y),sx=sin(iH.y); vec3 q=p-c; q.yz=vec2(q.y*cx-q.z*sx,q.y*sx+q.z*cx); n.yz=vec2(n.y*cx-n.z*sx,n.y*sx+n.z*cx); q.xz=vec2(q.x*cy+q.z*sy,-q.x*sy+q.z*cy); n.xz=vec2(n.x*cy+n.z*sy,-n.x*sy+n.z*cy); p=c+q; }
  if(m>3.5&&m<4.5)p=mix(vec3(p.x,-.030,p.z),p,max(iG.z,perched)); return p; }
`;
const VS = RIG + /* glsl */`
out vec3 vP,vN,vL; flat out vec4 vI; out vec4 vM; flat out vec3 vAx;
void main(){ vec3 n,n2; vec3 p=local(iF.x,iF.z,iPp.w,n),q=local(iF.y,iH.w,iPp.w,n2); vL=p; vec4 w=vec4(iP.xyz+qrot(iQ,p*iP.w),1.),z=vec4(iPp.xyz+qrot(iQp,q*iP.w),1.); vP=w.xyz; vN=qrot(iQ,n); vAx=qrot(iQ,vec3(0,0,-1)); vI=vec4(iG.w,iF.z,iPp.w,0.); vM=aM; vCur=uVP*w; vPrv=uPrevVP*z; gl_Position=uPV*w; }`;

const FS = /* glsl */`
in vec3 vP,vN,vL; flat in vec4 vI; in vec4 vM; flat in vec3 vAx; uniform float uLive;
float bx(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*smoothstep(b+s,b-s,x);}
void main(){
  float mt=floor(vM.x+.001),idx=fract(vM.x+.001)*100.; float u=vM.y,v=vM.z; vec3 rd=normalize(vP-uCam); float dist=distance(vP,uCam); float px=dist*.0009; bool wing=mt>4.5&&mt<8.5||mt>9.5;
  vec3 n=normalize(vN); bool under=false; 
  if(wing){ // ragged vane edge, a missing notch here and there
    if(mt!=7.&&dist<9.){ float e=.90+.10*vn1(u*34.+idx*7.+vI.x*50.); if(abs(v)>e)discard; float nt=h12(vec2(floor(u*9.),idx+floor(vI.x*97.))); if(nt>.93&&abs(v)>.55&&abs(fract(u*9.)-.5)<.12*(abs(v)-.4))discard; }
    under=dot(n,-rd)<0.; bool lower=(mt==7.)?fract(vM.x)>.25:under; if(under)n=-n; under=mt==7.?lower:(mt==8.?under:(gl_FrontFacing==(vM.w>0.)?false:true)); }
  else if(dot(n,-rd)<-.2)n=-n;
  // ---- plumage
  float s=vI.x; float s2=fract(s*17.31),s3=fract(s*53.7); bool check=s>.46&&s<.74,dark=s>=.74&&s<.88,red=s>=.88&&s<.94,pied=s>=.94;
  vec3 pale=vec3(.175,.195,.222)*(.85+.3*s2),slate=vec3(.075,.088,.108)*(.8+.4*s3),bar=vec3(.018,.018,.022); if(dark){pale=vec3(.060,.064,.075);slate=vec3(.035,.038,.046);} if(red){pale=vec3(.36,.30,.27);slate=vec3(.20,.085,.060);bar=vec3(.19,.070,.048);} 
  float fine=vn3(vL*260.),med=vn3(vL*70.+s*30.); vec3 c=pale; float rough=.62,irid=0.,trans=0.; vec3 em=vec3(0);
  float hN=dot(vL,vec3(1)); 
  if(mt==0.){ float dorsal=v; vec3 breast=mix(slate*1.25,vec3(.13,.115,.14),.5); c=mix(breast,pale,smoothstep(.30,.52,u+.16*dorsal)); c=mix(c,slate,smoothstep(.20,.06,u)); float rump=smoothstep(.60,.70,u)*smoothstep(.93,.86,u)*smoothstep(-.1,.5,dorsal)*(1.-vI.z*.6); if(!dark)c=mix(c,vec3(.56,.57,.58),rump); c=mix(c,slate*1.6,smoothstep(.86,.95,u)); irid=smoothstep(.02,.10,u)*smoothstep(.40,.24,u); 
    c*=.80+.4*med; float sc=sin(u*150.+sin(atan(vL.y,vL.x)*11.)*1.3); c*=1.+.10*sc*smoothstep(.004,.0008,px); if(pied)c=mix(c,vec3(.62,.61,.58),smoothstep(.42,.5,vn3(vL*16.+s*91.)+.12)); }
  else if(mt==1.){ c=slate*(.85+.3*fine); if(pied)c=mix(c,vec3(.6,.59,.56),step(.5,s2)); irid=.25*smoothstep(-.112,-.104,vL.z); }
  else if(mt==2.){ float r=sqrt(max(0.,1.-sat(vM.y*-1.)*sat(vM.y*-1.))); vec2 q=vL.zy; float d=vI.z>.5?length(q-vec2(-.0835,.1303)):length(q-vec2(-.130,.0193)); c=d<.0017?vec3(.004):d<.0034?vec3(.50,.115,.012):vec3(.10,.085,.08); rough=.08; }
  else if(mt==3.){ float cere=smoothstep(.36,.22,u)*smoothstep(-.1,.45,v); c=mix(vec3(.028,.026,.028),vec3(.55,.52,.49),cere); rough=.45; }
  else if(mt==4.){ c=vec3(.36,.085,.065)*(.7+.5*med); rough=.55; }
  else if(mt==5.){ c=mix(pale*.80,bar*2.2,smoothstep(.10,.75,u)*.85); c=mix(c,c*.55,step(.0,v)*.35); trans=.55; }
  else if(mt==6.){ c=mix(pale,pale*.55,smoothstep(.5,1.,u)); float bb=bx(u,.66,.84,.02)*step(idx,8.5); c=mix(c,bar,bb); trans=.42; }
  else if(mt==10.){ c=pale; if(idx>6.5){ float bb=bx(u,.42,.86,.03)*step(8.5,idx); c=mix(c,bar,bb);} else c=mix(pale,slate*1.2,.35); if(check)c=mix(c,bar*1.6,bx(u,.35,.95,.05)*step(.35,fract(idx*.5+.1))*smoothstep(.95,.5,abs(v)*.9+.1)); trans=.2; }
  else if(mt==7.){ c=pale*(.92+.2*med); { vec2 g=vec2(u*17.,v*7.); g.x+=.5*mod(floor(g.y),2.); vec2 f=fract(g)-vec2(.5,.1); float sc=smoothstep(.75,.45,length(f*vec2(1.,.75))); c*=mix(1.,.80+.30*sc,smoothstep(.004,.0009,px)); } if(check){vec2 g=vec2(u*15.,v*6.+.5*floor(mod(u*15.,2.)));vec2 f=fract(g)-.5; c=mix(c,bar*1.6,smoothstep(.40,.28,abs(f.x)+abs(f.y))*smoothstep(.1,.3,v));} trans=.05; }
  else if(mt==8.){ c=mix(pale*.72,slate*1.5,.4); c=mix(c,bar*1.2,bx(u,.70,.92,.018)); c=mix(c,pale*.9,smoothstep(.925,.95,u)); if(red)c=mix(pale*1.1,vec3(.45,.42,.40),smoothstep(.7,.9,u)); if(abs(v)>.3&&(idx<.5||idx>10.5))c=mix(c,vec3(.5),smoothstep(.75,.3,u)*.8); trans=.35; }
  else if(mt==9.){ float a=u+.10*(1.-v); c=pale*(.92+.16*med); c=mix(c,slate*.7,smoothstep(.80,.86,u)); c=mix(c,bar,bx(a,.50,.555,.012)*smoothstep(.02,.1,v)*smoothstep(1.02,.8,v)); c=mix(c,bar,bx(a,.68,.75,.012)*smoothstep(.0,.1,v)*smoothstep(1.02,.7,v)); if(check){vec2 g=vec2(u*17.,v*6.+.5*floor(mod(u*17.,2.)));vec2 f=fract(g)-.5; c=mix(c,bar*1.6,smoothstep(.42,.28,abs(f.x)+abs(f.y))*smoothstep(.75,.6,u));} c*=.86+.22*smoothstep(.0,.35,abs(fract(v*6.+u*2.)-.5)); }
  if(pied&&(mt==5.||mt==6.||mt==10.))c=mix(c,vec3(.62,.61,.58),step(.45,h11(idx+floor(s*999.))));
  if(wing&&under&&mt!=8.){ vec3 ul=dark?vec3(.16,.165,.175):red?vec3(.46,.42,.40):vec3(.40,.41,.425); c=mix(ul,ul*.42,mt==5.?smoothstep(.45,1.,u)*.9:mt==6.?smoothstep(.75,1.,u)*.6:0.); }
  if(wing&&mt!=7.){ // barbs and shaft
    float f=smoothstep(.0035,.0006,px); c*=1.+f*.16*sin((u*90.-abs(v)*9.)*2.2)*smoothstep(1.,.2,abs(v)); c*=1.-.45*f*smoothstep(.10,.03,abs(v))*(under?.4:1.); c*=1.+.35*f*smoothstep(.82,.96,abs(v)); }
  c*=1.-.35*smoothstep(.0,.02,.012-abs(vL.y+.05))*0.;
  if(uLive>.001&&mt!=2.&&mt!=3.)c=mix(c,min(c*mix(1.85,1.3,vI.z)+vec3(.004,.005,.007),vec3(.72)),uLive); /* feathers at their real brightness; the shot plays them darker */
  // ---- light: wrapped feather diffuse, vane translucency, neck interference sheen
  vec3 V=-rd; float nl=dot(n,uSunDir),nv=max(dot(n,V),.02); float j=h12(gl_FragCoord.xy+uFrame*3.7); float sv=sunVis(vP,n,j); vec3 irr=ambient(vP,n); vec3 L=c/PI*(irr+uSunCol*sv*max(0.,(nl+.06)/1.06));
  if(trans>0.){ vec3 tc=sqrt(c)*vec3(1.,.92,.80); L+=tc*trans/PI*(ambient(vP,-n)*.45+uSunCol*sv*max(0.,-nl)*.60); float fwd=pow(max(dot(rd,uSunDir),0.),6.); L+=tc*trans*uSunCol*sv*fwd*.07; }
  float rim=pow(1.-nv,3.5); L+=(irr*.10+uSunCol*sv*.055*(.4+.6*sat(dot(rd,uSunDir)+.4)))*rim*(mt==2.?0.:1.); L+=sunSpec(n,V,vec3(.045),rough,nl)*sv*(mt==2.?1.:.7);
  if(uLive>.001&&mt!=2.){ /* the free birds must read against dark walls and against the sun: open sky above the street, light from its bright end, sun through the spread wings */
    float up=.5+.5*n.y,bk=pow(max(dot(rd,uSunDir),0.),2.5); L+=c*sky(normalize(n+vec3(0.,.55,0.)),7.)*vec3(.86,.97,1.08)*(.08+.34*up*up)*uLive; float end=sat(dot(n,normalize(uSunDir*vec3(1.,0.,1.)))*.7+.3); L+=c*uSunCol*.075*end*end*(1.-.85*vI.z)*uLive; L*=1.-uLive*vI.z*(1.-smoothstep(-1.1,.35,n.y))*.72; /* standing birds: the stone under them takes the light from below */
    if(trans>0.)L+=sqrt(c)*vec3(1.,.84,.66)*uSunCol*trans*bk*max(sv,.12)*.075*uLive; L+=uSunCol*bk*max(sv,.10)*pow(1.-nv,4.)*.05*uLive; }
  if(irid>0.){ vec3 h=normalize(V+uSunDir); float ph=nv*5.2+med*.8+u*4.+s*3.; vec3 ir=mix(vec3(.02,.20,.10),vec3(.17,.045,.155),.5+.5*sin(ph)); if(red)ir=vec3(.30,.10,.09); ir*=.55+.75*med; L+=ir*irid*(irr*.26+uSunCol*sv*(pow(max(dot(n,h),0.),9.)*.40+max(nl,0.)*.06)); }
  if(mt==2.){ vec3 r=reflect(rd,n); L+=ambient(vP,r)/PI*(.05+.6*pow(1.-nv,5.)); L+=vec3(1.,.95,.9)*smoothstep(.93,.99,dot(r,normalize(vec3(.3,.8,.2))))*.5; }
  emitG(L,n,rough,0.,vec3(0),0.); }`;

// ------------------------------------------------------------------ loose down
const DOWN_VS = /* glsl */`in vec4 iP,iQ,iPp,iQp; out vec2 vU; out vec3 vP,vN; vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);} void main(){ vU=uv; vec4 w=vec4(iP.xyz+qrot(iQ,position*iP.w),1.),z=vec4(iPp.xyz+qrot(iQp,position*iP.w),1.); vP=w.xyz; vN=qrot(iQ,normal); vCur=uVP*w; vPrv=uPrevVP*z; gl_Position=uPV*w; }`;
const DOWN_FS = /* glsl */`in vec2 vU; in vec3 vP,vN; void main(){ float a=abs(vU.y); float barb=vn2(vec2(vU.x*46.-a*16.,sign(vU.y)*3.+a*2.)); if(a>.35+.65*barb)discard; vec3 n=normalize(vN); if(dot(n,uCam-vP)<0.)n=-n; vec3 c=mix(vec3(.62,.62,.63),vec3(.30,.32,.35),smoothstep(.45,.9,vU.x)); float sv=sunVis1(vP); float nl=dot(n,uSunDir); vec3 L=c/PI*(ambient(vP,n)*.7+ambient(vP,-n)*.4+uSunCol*sv*(.55*abs(nl)+.25)); emitG(L,n,.9,0.,vec3(0),0.); }`;

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
class Batch { constructor(geo, m, n, names) { this.a = {}; this.n = n; for (const k of names) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, b); this.a[k] = b; } geo.instanceCount = n; this.mesh = new THREE.Mesh(geo, m); this.mesh.frustumCulled = false; }
  set(k, i, x, y, z, w) { const a = this.a[k].array; i *= 4; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = w; } flush() { for (const k in this.a) this.a[k].needsUpdate = true; }
  show(n) { const g = this.mesh.geometry; this.mesh.visible = n > 0; g.instanceCount = n; if (n) for (const k in this.a) { const b = this.a[k]; b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; } } }

export function buildBirds({ renderer, city, tdepth }) {
  const group = new THREE.Group(), fx = new THREE.Group(), R = rng(90210), L = city.ledge; const uLive = { value: 0 }, birdMat = mat(VS, FS, { name: 'pigeon', side: THREE.DoubleSide, uniforms: { uLive } });
  const KEYS = ['iP', 'iQ', 'iPp', 'iQp', 'iF', 'iG', 'iH'];

  // ------------------------------------------------ when does the falcon cut past the ledge
  let a = 4, b = 7; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; falconPos(m).y > L.y ? a = m : b = m; } const T0 = a, F0 = falconPos(T0);
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, .1, 100), path = []; for (let t = T0 - 2.8; t < T0 + 1.3; t += 1 / 200) { cameraPose(t, cam); path.push({ t, c: cam.position.clone(), f: falconPos(t), q: cam.quaternion.clone().invert(), tan: Math.tan(cam.fov * Math.PI / 360) }); }
  const lipY = (x) => { const o = x - L.x; return o < .3 ? L.y - (o + .3) * .1 : L.y - .06 - (o - .3) * .333; };

  // closed-form trajectory: launch velocity relaxes into cruise velocity, plus a banking weave
  const traj = (B, t, o) => { const s = Math.max(0, t - B.T); if (s <= 0) return o.copy(B.p0); const e = Math.exp(-s / B.k), e2 = Math.exp(-s / B.k2); const r1 = s - B.k * (1 - e), r2 = s - B.k2 * (1 - e2); o.copy(B.p0).addScaledVector(B.v0, B.k * (1 - e) * .9).addScaledVector(B.v1, r1 * .75 + r2 * .25); const w = s * s / (s * s + .5); o.addScaledVector(B.sw, w * (Math.sin(s * B.om + B.ph) - Math.sin(B.ph))); return o; };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const check = (B, want) => { let mc = 1e9, mf = 1e9, seen = 0; B.mc = -1; for (const s of path) { if (s.t < B.T) continue; traj(B, s.t, tmp); const dc = tmp.distanceTo(s.c), df = tmp.distanceTo(s.f); if (dc < mc) mc = dc; if (df < mf) mf = df; if (tmp.y < L.y - .5 && tmp.x < L.x + 1.15 && tmp.z > L.z0 - 2 && tmp.z < L.z1 + 2) return false; if (s.t > B.T + .3 && tmp.y < L.y + .02 && tmp.x < L.x + .5) return false; if (dc < 9) { tmp2.copy(tmp).sub(s.c).applyQuaternion(s.q); if (tmp2.z < -.6 && Math.abs(tmp2.y / tmp2.z) < s.tan && Math.abs(tmp2.x / tmp2.z) < s.tan * 1.777) seen++; } } B.mc = mc; if (mf < 1.25 || mc < 1.45) return false; return want ? mc < want && seen > 6 : true; };

  const flock = []; const N = 90, camAt = (t) => path[clamp(Math.round((t - path[0].t) * 200), 0, path.length - 1)];
  for (let i = 0; i < N; i++) {
    // they crowd the stretch of coping the falcon will pass, in loose clumps
    const clump = (i < 62 ? [F0.z - 7, F0.z - 2, F0.z + 4, F0.z + 10] : i < 78 ? [F0.z - 2, F0.z + 1, F0.z + 3, F0.z + 5] : [F0.z - 8, F0.z + 9, F0.z + 15, F0.z + 21])[Math.floor(R() * 4)]; let z = 0, x = 0; for (let k = 0; k < 60; k++) { z = clamp(clump + (R() + R() + R() - 1.5) * 5, L.z0 + .6, L.z1 - .6); x = L.x + (i < 62 ? .10 + R() * .66 : -.25 + R() * .95); if (!flock.some((o) => Math.hypot((o.p0.z - z) * 1.0, (o.p0.x - x) * .8) < .155)) break; }
    const B = { i, seed: R(), sc: .95 + R() * .13, yaw0: -Math.PI / 2 + (R() - .5) * 2.4, r: R(), tk: R(), q1: R(), mc: -1 }; B.p0 = new THREE.Vector3(x, lipY(x) + .0945 * B.sc + .006, z); const near = Math.abs(z - F0.z); let ok = false;
    // three moods: a stream that tips off the ledge and pours across the falcon's line, a burst that climbs through frame, and birds peeling away along the wall
    const kind = i < 62 ? 1 : i < 78 ? 0 : 2, u01 = kind === 1 ? (i + .5) / 62 : (i - 62 + .5) / 16;
    for (let k = 0; k < 3000 && !ok; k++) { const zz = (R() - .5) * 2; B.k = .20 + R() * .12; B.k2 = .55 + R() * .35; B.sw = new THREE.Vector3((R() - .5) * .8, (R() - .5) * .5, (R() - .5) * .9); B.om = 2.2 + R() * 2.4; B.ph = R() * 6.28;
      if (kind === 2) { B.T = T0 - lerp(1.05, .55, clamp(near / 22)) + (R() - .5) * .36; B.v0 = new THREE.Vector3(1.8 + R() * 1.4, 1.8 + R() * 1.6, zz * 2.4); B.v1 = new THREE.Vector3(1.6 + R() * 3.4, -1 + R() * 4, Math.sign(zz) * (6 + R() * 6)); ok = check(B, 0); continue; }
      // aim: be beside the lens, at a chosen clearance, at the moment the camera arrives
      const relax = k > 1500 ? 1.5 : 1, tp = kind === 1 ? T0 + .02 + (u01 + (R() - .5) * .10) * .66 : T0 - .015 - (u01 + (R() - .5) * .1) * .15; const C = camAt(tp), rr = (kind === 1 ? 1.6 + 4.6 * Math.pow(R(), 1.5) : 1.7 + 3.6 * R()) * relax, an = R() * Math.PI * 2; const T = new THREE.Vector3(C.c.x + Math.cos(an) * rr, C.c.y + (R() - .5) * 1.5, C.c.z + Math.sin(an) * rr);
      B.T = T0 - (kind === 1 ? .95 + R() * 1.65 : .75 + R() * .75); B.v0 = kind === 1 ? new THREE.Vector3(3.2 + R() * 2.6, .9 + R() * 1.6, zz * 1.8) : new THREE.Vector3(2.2 + R() * 1.6, 2.2 + R() * 1.8, zz * 1.6); B.v1 = new THREE.Vector3(); traj(B, tp, tmp); const s = tp - B.T, C1 = .75 * (s - B.k * (1 - Math.exp(-s / B.k))) + .25 * (s - B.k2 * (1 - Math.exp(-s / B.k2))); B.v1.copy(T).sub(tmp).multiplyScalar(1 / C1); const v = B.v1.length();
      if (v > (kind === 1 ? 25 : 14) || v < 4 || B.v1.x < .5 || (kind === 0 && B.v1.y < -.5)) continue; ok = check(B, 0); }
    if (!ok) { B.T = T0 - .5; B.v0.set(1.5, 2.6, 0); B.v1.set(1.2, 5, z > F0.z ? 8 : -8); B.fail = 1; }
    B.f0 = 9.4 + R() * 1.7; B.f1 = kind === 1 ? 5.8 + R() * 1.6 : 7.2 + R() * 1.6; B.dive = kind === 1 ? smooth(4, 14, -B.v1.y) : 0; flock.push(B); }

  // state of one bird at time t
  const S = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), ph: 0, amp: 0, fold: 0, tail: .2, tp: 0, legs: 0, perch: 0, hy: 0, hp: 0, clap: 0 }); const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
  const orient = (vel, acc, pitch, extraRoll, out) => { f.copy(vel).normalize(); r.crossVectors(f, Y); if (r.lengthSq() < 1e-4) r.copy(X); r.normalize(); u.crossVectors(r, f); m4.makeBasis(r, u, f.clone().negate()); out.setFromRotationMatrix(m4); const lat = acc.dot(r); const roll = clamp(Math.atan2(lat, 9.8 + Math.max(0, acc.y)) * 1.15, -1.25, 1.25) + extraRoll; out.multiply(q0.setFromAxisAngle(Z, -roll)).multiply(q0.setFromAxisAngle(X, pitch)); return out; };
  const evalBird = (B, t, o) => { const s = t - B.T; if (s < .0) { // standing, glancing about, then a crouch
      const c = smooth(-.16, -.05, s) * (1 - smooth(-.05, 0, s)), al = smooth(-.55, -.2, s); o.p.copy(B.p0); o.p.y -= .012 * c; const st = Math.floor(t * 1.7 + B.r * 9), fr = smooth(0, .22, (t * 1.7 + B.r * 9) - st); const hs = (n) => { const x = Math.sin(n * 91.7 + B.i * 13.1) * 4375.5; return (x - Math.floor(x)) * 2 - 1; };
      o.q.setFromAxisAngle(Y, B.yaw0); if (c > 0) o.q.multiply(q0.setFromAxisAngle(X, .20 * c)); o.hy = lerp(hs(st), hs(st + 1), fr) * .9 * (1 - al); o.hp = lerp(hs(st + 7), hs(st + 8), fr) * .16 * (1 - al) + .30 * al; o.perch = 1; o.amp = 0; o.ph = 0; o.fold = 1; o.tail = .1; o.tp = 0; o.legs = 1; o.clap = 0; return o; }
    traj(B, t, o.p); const h = .02; traj(B, t + h, va); traj(B, t - h, vb); vc.copy(va).add(vb).addScaledVector(o.p, -2).multiplyScalar(1 / (h * h)); va.sub(vb).multiplyScalar(.5 / h); if (s < .06) va.copy(B.v0); if (s < .1) vc.multiplyScalar(s / .1);
    const v = va.length(); const lift = Math.exp(-s / .30); const cyc = s * B.f1 + (B.f0 - B.f1) * .7 * (1 - Math.exp(-s / .7)); o.ph = (cyc + .5) * Math.PI * 2 + Math.PI; const flat = va.y < 0 ? va.y / v : 0;
    orient(va, vc, .62 * lift + .10 - .10 * B.dive, .10 * Math.sin(s * 5.3 + B.ph), o.q); if (s < .14) { q0.setFromAxisAngle(Y, B.yaw0); o.q.slerp(q0.clone(), 1 - smooth(0, .14, s)); }
    const glide = B.dive * smooth(.55, 1.0, s) * smooth(-.1, .6, Math.sin(s * 4.7 + B.ph * 2)); o.amp = lerp(lerp(1, .80, smooth(.5, 1.6, s)), .22, glide); o.fold = glide * .30; o.clap = .18 * lift; o.p.addScaledVector(Y, .010 * Math.cos(o.ph + .5) * o.amp);
    o.tail = lerp(.20, .82, clamp(lift * 1.3 + .10 + .25 * Math.abs(Math.sin(s * B.om * .7)))); o.tp = -.45 * lift + .10 * Math.sin(s * 6 + B.ph); o.legs = 1 - smooth(.10, .38, s); o.perch = 0; o.hy = .10 * Math.sin(s * 3 + B.ph); f.set(0, 0, -1).applyQuaternion(o.q); o.hp = clamp(-Math.asin(clamp(f.y, -1, 1)) * .85, -1.0, .8); return o; };

  const batch = new Batch(pigeonGeo(0), birdMat, N, KEYS); batch.mesh.name = 'pigeons'; group.add(batch.mesh); const A = S(), Bp = S();
  const put = (bt, i, B, A, P) => { bt.set('iP', i, A.p.x, A.p.y, A.p.z, B.sc); bt.set('iQ', i, A.q.x, A.q.y, A.q.z, A.q.w); const same = A.perch === P.perch; const q = same ? P : A; bt.set('iPp', i, q.p.x, q.p.y, q.p.z, A.perch); bt.set('iQp', i, q.q.x, q.q.y, q.q.z, q.q.w); bt.set('iF', i, A.ph, q.ph, A.amp, A.fold); bt.set('iG', i, A.tail, A.tp, A.legs, B.seed); bt.set('iH', i, A.hy, A.hp, A.clap, q.amp); };

  // ------------------------------------------------ down shaken loose by the burst
  const ND = 46, downs = []; for (let i = 0; i < ND; i++) { const src = flock[Math.floor(R() * N)]; const lane = i < 16; const D = { T: lane ? T0 - 1.3 : src.T + R() * .12, s: .018 + R() * R() * .036, ax: new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), w: 1.5 + R() * 5, ph: R() * 6.28, sink: .22 + R() * .3 };
    if (lane) { const s = path[Math.floor((2.45 + R() * .85) * 200)]; const an = R() * 6.28, rr = .75 + R() * 2.6; D.p0 = s.c.clone().add(new THREE.Vector3(Math.cos(an) * rr, 0, Math.sin(an) * rr)); if (D.p0.x < L.x + 1) D.p0.x = L.x + 1 + R(); D.v = new THREE.Vector3(); } else { D.p0 = src.p0.clone(); D.v = new THREE.Vector3(1.5 + R() * 4, .5 + R() * 2.5, (R() - .5) * 4); } D.q0 = new THREE.Quaternion().setFromAxisAngle(D.ax, R() * 6.28); downs.push(D); }
  const downMat = mat(DOWN_VS, DOWN_FS, { name: 'down', side: THREE.DoubleSide }), down = new Batch(downGeo(), downMat, ND, ['iP', 'iQ', 'iPp', 'iQp']); group.add(down.mesh);
  const evalDown = (D, t, p, q) => { const s = Math.max(0, t - D.T), k = .28; p.copy(D.p0).addScaledVector(D.v, k * (1 - Math.exp(-s / k))); p.y -= D.sink * s; p.x += .10 * (Math.sin(s * 3.1 + D.ph) - Math.sin(D.ph)) + .35 * s; p.z += .09 * (Math.cos(s * 2.6 + D.ph) - Math.cos(D.ph)) + .15 * s; q.setFromAxisAngle(D.ax, D.w * s + .6 * Math.sin(s * 4 + D.ph)).multiply(D.q0); };

  // ------------------------------------------------ second flock wheeling over the far end of the street
  const NW = 52, far = new Batch(pigeonGeo(1), birdMat, NW, KEYS); far.mesh.name = 'pigeons-far'; group.add(far.mesh); const wheel = []; for (let i = 0; i < NW; i++) { const g = () => (R() + R() + R() - 1.5) * 1.5; wheel.push({ i, seed: R(), sc: 1.0 + R() * .12, o: new THREE.Vector3(g() * 4.2, g() * 2.6, g() * 5.5), lag: g() * .22, ph: R() * 6.28, f: 5.6 + R() * 1.4, r: R() }); }
  const WC = { x: 0, y: 47, z: -470, vz: -24, ax: 7.0, az: 17, w: .72, ph: 2.2 }; const wheelAt = (B, t, o) => { const th = (t - B.lag) * WC.w + WC.ph, c = Math.cos(th), s = Math.sin(th); const br = 1 + .22 * Math.sin(t * .9 + 1.); o.set(WC.x + WC.ax * c + (B.o.x * .75 * Math.abs(s) + B.o.x * .45) * br, WC.y + 5.5 * Math.sin(th * 2 + .6) + B.o.y * br + .35 * Math.sin(t * 2.3 + B.ph), WC.z + WC.vz * (t - 11.5) + WC.az * s + B.o.z * br + .4 * Math.cos(t * 1.9 + B.ph)); return o; };
  const evalWheel = (B, t, o) => { const h = .05; wheelAt(B, t, o.p); wheelAt(B, t + h, va); wheelAt(B, t - h, vb); vc.copy(va).add(vb).addScaledVector(o.p, -2).multiplyScalar(1 / (h * h)); va.sub(vb).multiplyScalar(.5 / h); orient(va, vc, .08, 0, o.q); const gl = smooth(.35, .8, Math.sin(t * 1.3 + B.r * 2.2)); o.ph = (t * B.f + B.ph) * Math.PI * 2; o.amp = lerp(.68, .05, gl); o.fold = 0; o.clap = .22 * gl; o.tail = .3; o.tp = 0; o.legs = 0; o.perch = 0; o.hy = 0; o.hp = 0; return o; };

  // ------------------------------------------------ the game: free flocks with the same birds and the same materials, taking over whoever is on screen
  const crowd = [new Batch(pigeonGeo(0), birdMat, LIVE_BIRDS.NEAR, KEYS), new Batch(pigeonGeo(1), birdMat, LIVE_BIRDS.N, KEYS), new Batch(downGeo(), downMat, LIVE_BIRDS.ND, ['iP', 'iQ', 'iPp', 'iQp'])]; ['pigeons-live', 'pigeons-live-far', 'feathers-live'].forEach((n, i) => { crowd[i].mesh.name = n; crowd[i].show(0); group.add(crowd[i].mesh); });
  const middle = { lag: 0, ph: 0, o: new THREE.Vector3() }, snap = (fn, B, t, go) => { const o = fn(B, t, S()), h = .004, v = fn(B, t + h, S()).p.sub(fn(B, t - h, S()).p).multiplyScalar(.5 / h); return { p: o.p, q: o.q, v, ph: o.ph, amp: o.amp, sits: o.perch > .5, yaw: B.yaw0 || 0, seed: B.seed, sc: B.sc, go, born: go }; };
  const actors = (t) => { const L = []; if (t > 9) L.push({ slot: 0, birds: wheel.map((B) => snap(evalWheel, B, t, t - 9)), track: (x, o) => wheelAt(middle, x, new THREE.Vector3()).toArray().forEach((v, i) => (o['xyz'[i]] = v)) }); if (t < T0 + 2.2) for (const k of [0, 1]) L.push({ slot: 1 + k, birds: flock.filter((B) => B.i % 2 === k).map((B) => snap(evalBird, B, t, B.T)) }); return L; };
  const free = buildFlocks({ near: crowd[0], far: crowd[1], down: buildDown(crowd[2], () => new THREE.Vector3()), actors }), live = free.live;

  const helis = buildHelis({ tdepth, solids: city.solids }); group.add(helis.group); fx.add(helis.fx);

  const pq = new THREE.Vector3(), pp = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const update = (t, tPrev, cam) => {
    uLive.value = live.on ? 1 : 0; if (cam) free.watch(cam); if (live.on) free.draw(t, tPrev); else if (crowd[0].mesh.visible || crowd[1].mesh.visible || crowd[2].mesh.visible) crowd.forEach((c) => c.show(0));
    const near = t < T0 + 2.2 && !live.on; batch.mesh.visible = near; down.mesh.visible = t < T0 + 2.2 && t > T0 - 1.4; if (near) { for (let i = 0; i < N; i++) put(batch, i, flock[i], evalBird(flock[i], t, A), evalBird(flock[i], tPrev, Bp)); batch.flush(); }
    if (down.mesh.visible) { for (let i = 0; i < ND; i++) { const D = downs[i]; evalDown(D, t, pq, qa); evalDown(D, tPrev, pp, qb); const s = t < D.T ? 0 : D.s; down.set('iP', i, pq.x, pq.y, pq.z, s); down.set('iQ', i, qa.x, qa.y, qa.z, qa.w); down.set('iPp', i, pp.x, pp.y, pp.z, 0); down.set('iQp', i, qb.x, qb.y, qb.z, qb.w); } down.flush(); }
    far.mesh.visible = t > 9 && !live.on; if (far.mesh.visible) { for (let i = 0; i < NW; i++) put(far, i, wheel[i], evalWheel(wheel[i], t, A), evalWheel(wheel[i], tPrev, Bp)); far.flush(); }
    helis.update(t, tPrev, live.on); };
  if (typeof window !== 'undefined') window.__birds = { update, flock, T0, F0, WC, path, evalBird: (i, t) => evalBird(flock[i], t, S()), wheelAt: (i, t) => wheelAt(wheel[i], t, new THREE.Vector3()), batch, far, down, helis, live, free, crowd };
  return { group, fx, update, live };
}
