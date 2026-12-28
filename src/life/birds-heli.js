import * as THREE from 'three';
import { mat } from '../engine/core.js';
import { GB } from '../city/geo.js';

// Two light turbine helicopters (Bell 206 / 407 proportions, metres, -Z forward) hanging in the haze.
// The blades really spin: the shutter accumulation smears them, a faint translucent disc in the fx pass carries the rest.
const PAINT = 0, GLASS = 1, DARK = 2, METAL = 3, ROTOR = 4, TROTOR = 5;
function loft(g, st, seg, k = 1) { const b = g.count, n = st.length; for (let i = 0; i < n; i++) { const a = st[Math.max(0, i - 1)], c = st[Math.min(n - 1, i + 1)], s = st[i]; const dz = c[0] - a[0] || 1e-3, dr = (c[2] + c[3] - a[2] - a[3]) * .5; for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2; let x = Math.cos(t), y = Math.sin(t); const e = .82; x = Math.sign(x) * Math.abs(x) ** e; y = Math.sign(y) * Math.abs(y) ** e; const nx = Math.cos(t) / Math.max(s[2], .02), ny = Math.sin(t) / Math.max(s[3], .02), l = Math.hypot(nx, ny); const N = new THREE.Vector3(nx / l, ny / l, -dr / dz).normalize(); g.v([x * s[2], s[1] + y * s[3], s[0]], N.toArray(), [j / seg, s[0]]); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const p = b + i * (seg + 1) + j, q = p + seg + 1; g.i.push(p, p + 1, q + 1, p, q + 1, q); } return g; }
function heliGeo(blades) {
  const g = new GB(); g.set(PAINT);
  loft(g, [[-3.12, -.34, .02, .02], [-3.05, -.33, .20, .17], [-2.85, -.28, .38, .33], [-2.5, -.17, .56, .52], [-2.0, -.03, .69, .70], [-1.4, .06, .755, .82], [-.6, .09, .775, .86], [.3, .09, .77, .85], [1.0, .15, .70, .75], [1.6, .26, .54, .58], [2.2, .38, .36, .40], [2.8, .46, .25, .27], [4.4, .56, .185, .20], [6.0, .66, .135, .145], [7.35, .74, .10, .11], [7.5, .75, .02, .02]], 20);
  loft(g, [[-1.55, .92, .04, .04], [-1.35, .97, .26, .20], [-.8, 1.06, .38, .31], [.2, 1.10, .42, .34], [1.1, 1.05, .40, .33], [1.9, .92, .27, .26], [2.5, .74, .08, .10]], 14);
  g.set(DARK); g.tube([-.28, 1.18, 1.35], [-.42, 1.42, 1.95], .11, .12, 9).tube([.28, 1.18, 1.35], [.42, 1.42, 1.95], .11, .12, 9); g.box(-.44, .98, -.95, .44, 1.16, -.80);
  g.set(METAL); g.tube([0, 1.35, 0], [0, 2.02, 0], .085, .07, 9); g.tube([0, 1.42, 0], [0, 1.54, 0], .22, .20, 12);
  // skids with upswept toes and arched cross tubes
  for (const s of [-1, 1]) { g.tube([s * 1.06, -1.42, -2.0], [s * 1.06, -1.42, 1.45], .05, .05, 7).tube([s * 1.06, -1.42, -2.0], [s * 1.06, -1.28, -2.38], .05, .045, 7).tube([s * 1.06, -1.28, -2.38], [s * 1.06, -1.06, -2.58], .045, .03, 7); for (const z of [-1.35, .75]) g.tube([s * 1.06, -1.40, z], [s * .86, -.98, z], .045, .045, 6).tube([s * .86, -.98, z], [s * .35, -.72, z], .045, .045, 6); g.box(s * 1.0 - .09, -1.12, -.95, s * 1.0 + .09, -1.08, .25); }
  // stabiliser with end plates, swept fin above and below the boom
  g.set(PAINT); g.box(-1.02, .58, 4.75, 1.02, .635, 5.22); for (const s of [-1, 1]) g.box(s * 1.02 - .02, .28, 4.72, s * 1.02 + .02, 1.02, 5.28);
  { const P = [[6.55, .80], [7.25, .80], [7.95, 1.92], [7.48, 1.92]], Q = [[6.7, .66], [7.3, .68], [7.62, -.22], [7.28, -.22]]; for (const F of [P, Q]) for (const s of [-1, 1]) { const q = F.map(([z, y]) => [s * .035, y, z]); s > 0 ? g.quad(q[0], q[3], q[2], q[1], [1, 0, 0]) : g.quad(q[0], q[1], q[2], q[3], [-1, 0, 0]); } g.set(DARK); g.box(-.036, .80, 7.93, .036, 1.9, 7.96); }
  g.set(METAL); g.tube([0, .78, 7.22], [-.26, .78, 7.22], .06, .05, 8); g.set(TROTOR); for (const s of [-1, 1]) g.box(-.29, s > 0 ? .06 : -.82, -.075, -.265, s > 0 ? .82 : -.06, .075);
  g.set(ROTOR); for (let b = 0; b < blades; b++) { const s0 = g.count; g.box(.25, -.025, -.165, 5.2, .025, .165); g.xform(s0, new THREE.Matrix4().makeRotationY(b / blades * Math.PI * 2)); } g.set(METAL); { const s0 = g.count; g.box(-.45, -.07, -.10, .45, .07, .10); for (let i = s0; i < g.count; i++) g.m[i * 4] = ROTOR; }
  return g.build(); }

const VS = /* glsl */`in vec4 aM; uniform mat4 uM,uMp; uniform vec2 uRot; out vec3 vP,vN,vL; flat out float vK;
vec3 spin(vec3 p,float t){ if(aM.x>4.5){float a=t*262.,c=cos(a),s=sin(a);p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);} else if(aM.x>3.5){float a=t*41.4,c=cos(a),s=sin(a);p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c);} return p;}
vec3 place(vec3 p){ if(aM.x>4.5)return p+vec3(0,.78,7.22); if(aM.x>3.5){float r=length(p.xz)/5.2; return vec3(p.x,p.y+2.02+.34*r*r,p.z);} return p;}
void main(){ vec3 p=place(spin(position,uTime)),q=place(spin(position,uPrevTime)); vec4 w=uM*vec4(p,1.),z=uMp*vec4(q,1.); vP=w.xyz; vL=p; vN=mat3(uM)*spin(normal,uTime); vK=aM.x; vCur=uVP*w; vPrv=uPrevVP*z; gl_Position=uPV*w; }`;
const FS = /* glsl */`in vec3 vP,vN,vL; flat in float vK; uniform vec3 uCA,uCB; 
float bm(vec2 p,vec2 c,vec2 h,float s){vec2 d=abs(p-c)-h;return smoothstep(s,-s,max(d.x,d.y));}
void main(){ vec3 n=normalize(vN),rd=normalize(vP-uCam); if(dot(n,-rd)<0.)n=-n; float px=distance(vP,uCam)*.0008; vec3 a=uCA; float rough=.28,gl=0.; 
  if(vK<.5){ float y=vL.y-(.02+.07*vL.z)*step(1.,vL.z); a=mix(uCA,uCB,smoothstep(px,-px,abs(vL.y+.06-.085*max(vL.z-.6,0.))-.13)); a=mix(a,uCB,smoothstep(-px,px,-.28-vL.y)); 
    float ax=abs(vL.x); vec2 q=vec2(vL.z,vL.y); // windscreen, chin bubbles, cabin doors
    gl=max(bm(q,vec2(-2.22,.24),vec2(.50,.34),px)*step(-.05+(-2.75-vL.z)*.5,vL.y),bm(q,vec2(-2.62,-.42),vec2(.20,.13),px)); if(ax>.35)gl=max(gl,max(bm(q,vec2(-1.28,.32),vec2(.36,.28),px),max(bm(q,vec2(-.36,.32),vec2(.44,.28),px),bm(q,vec2(.55,.34),vec2(.32,.25),px)))); gl*=step(vL.y,.66)*step(vL.z,1.); }
  else if(vK<2.5){a=vec3(.02);rough=.6;} else if(vK<3.5){a=vec3(.20,.20,.21);rough=.45;} else {a=vec3(.025);rough=.55;}
  a=mix(a,vec3(.012),gl); rough=mix(rough,.05,gl); vec3 V=-rd; float nl=dot(n,uSunDir),sv=sunVis1(vP); vec3 irr=ambient(vP,n); vec3 r=reflect(rd,n); float nv=max(dot(n,V),.02),F=(.04+.96*pow(1.-nv,5.))*mix(.6,1.,gl); vec3 sk=sky(r,rough*7.); if(r.y<0.)sk*=mix(1.,.25,smoothstep(0.,-.2,r.y));
  vec3 c=a/PI*(irr+uSunCol*sv*max(nl,0.))+sk*F+sunSpec(n,V,vec3(.05),max(rough,.1),nl)*sv; if(gl>.5)c+=vec3(.05,.035,.02); emitG(c,n,rough,0.,vec3(0),0.); }`;

const DISC_VS = /* glsl */`uniform mat4 uM; out vec2 vQ; out vec3 vP; void main(){ vec2 q=position.xz; float r=length(q); vQ=q; vec4 w=uM*vec4(q.x*5.2,2.02+.34*r*r,q.y*5.2,1.); vP=w.xyz; gl_Position=uPV*w; vCur=gl_Position; vPrv=vCur; }`;
const DISC_FS = /* glsl */`layout(location=0) out vec4 o; layout(location=1) out vec4 oV; in vec2 vQ; in vec3 vP; uniform sampler2D tD; uniform float uA; void main(){ float d=texelFetch(tD,ivec2(gl_FragCoord.xy),0).r; if(gl_FragCoord.z>d)discard; float r=length(vQ); float a=uA*smoothstep(1.,.985,r)*smoothstep(.05,.2,r)*mix(1.5,.75,r); a+=uA*.7*smoothstep(.035,.0,abs(r-.965)); float an=atan(vQ.y,vQ.x); a*=1.+.35*cos(an*2.-uTime*41.4*2.); vec3 c=sky(vec3(0,1,0),6.)*.10+uSunCol*sunVis1(vP)*.012; vec3 hz=sky(normalize(vec3(vP.x-uCam.x,abs(vP.y-uCam.y)*.3+20.,vP.z-uCam.z)),4.5); c=mix(c,hz,1.-exp(-distance(vP,uCam)*.0004)); o=vec4(c*a,a); oV=vec4(0); }`;
// lamps: port red, starboard green, white tail, red beacon, double-flash strobe, landing light. Never smaller than ~1.4 px so they do not crawl
const LAMP_VS = /* glsl */`in vec4 aL; in vec4 aC; uniform mat4 uM; uniform float uSeed; uniform vec2 uRes; out vec2 vQ; flat out vec3 vE; flat out float vD; void main(){ vec4 w=uM*vec4(aL.xyz,1.); vec4 c=uPV*w; float rp=max(aL.w*uRes.y*uPV[1][1]/length(vec3(uPV[0][1],uPV[1][1],uPV[2][1]))/c.w,2.6); vec3 fw=normalize(-uM[2].xyz); float k=aC.a,t=uTime+uSeed; float on=1.; if(k>.5&&k<1.5){float f=fract(t*1.05);on=smoothstep(.0,.05,f)*smoothstep(.34,.12,f);} if(k>1.5&&k<2.5){float f=fract(t*1.15);on=max(exp(-abs(f-.10)*70.),.85*exp(-abs(f-.23)*70.));} if(k>2.5)on=pow(max(dot(normalize(uCam-w.xyz),fw),0.),3.); vQ=position.xy; vE=aC.rgb*on*(6.76/(rp*rp)*.5+.5); vD=c.z/c.w*.5+.5; c.xy+=position.xy*rp*2.2*2./uRes*c.w; gl_Position=c; vCur=c; vPrv=c; }`;
const LAMP_FS = /* glsl */`layout(location=0) out vec4 o; layout(location=1) out vec4 oV; in vec2 vQ; flat in vec3 vE; flat in float vD; uniform sampler2D tD; void main(){ float d=texelFetch(tD,ivec2(gl_FragCoord.xy),0).r; if(vD>d+.00006)discard; float r2=dot(vQ,vQ); if(r2>1.)discard; o=vec4(vE*(exp(-r2*14.)+.05*exp(-r2*4.))*(1.-r2),0.); oV=vec4(0); }`;
const premul = (m) => { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; };

export function buildHelis({ tdepth }) {
  const group = new THREE.Group(), fx = new THREE.Group(), list = [];
  const make = (o) => { const u = { uM: { value: new THREE.Matrix4() }, uMp: { value: new THREE.Matrix4() }, uCA: { value: new THREE.Vector3(...o.a) }, uCB: { value: new THREE.Vector3(...o.b) }, tD: tdepth, uA: { value: .085 }, uSeed: { value: o.seed } };
    const body = new THREE.Mesh(heliGeo(o.blades), mat(VS, FS, { name: 'heli', side: THREE.DoubleSide, uniforms: u })); body.frustumCulled = false; group.add(body);
    const dg = new THREE.CircleGeometry(1, 64); dg.rotateX(-Math.PI / 2); const disc = new THREE.Mesh(dg, premul(mat(DISC_VS, DISC_FS, { name: 'heli-disc', noouts: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: u }))); disc.frustumCulled = false; disc.renderOrder = 1; fx.add(disc);
    const L = [[[-.80, -.10, -.4, .10], [9, .35, .12, 0]], [[.80, -.10, -.4, .10], [.4, 6, 1.6, 0]], [[0, .78, 7.98, .10], [7, 6.4, 5.4, 0]], [[0, 1.96, 7.7, .12], [26, 1.0, .35, 1]], [[0, -.82, .3, .14], [90, 92, 100, 2]], [[0, -.62, -2.75, .16], [60, 54, 44, 3]]];
    const lg = new THREE.InstancedBufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]); lg.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((l) => l[0])), 4)); lg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((l) => l[1])), 4)); lg.instanceCount = L.length; const lamps = new THREE.Mesh(lg, premul(mat(LAMP_VS, LAMP_FS, { name: 'heli-lamps', noouts: true, transparent: true, depthTest: false, depthWrite: false, uniforms: u }))); lamps.frustumCulled = false; lamps.renderOrder = 6; fx.add(lamps);
    list.push({ ...o, u, body, disc, lamps }); };
  const E = new THREE.Euler(), Qn = new THREE.Quaternion(), P = new THREE.Vector3(), One = new THREE.Vector3(1, 1, 1);
  make({ blades: 2, a: [.045, .055, .10], b: [.55, .54, .50], seed: .31, from: 0, to: 2.6, at: (t, m) => { P.set(214 - 19 * t, 598 + 1.1 * Math.sin(t * .8), -205 - 7 * t); E.set(-.075 + .012 * Math.sin(t * 1.3), 1.25 + .03 * Math.sin(t * .5), .10 + .025 * Math.sin(t * .9 + 1), 'YXZ'); return m.compose(P, Qn.setFromEuler(E), One); } });
  make({ blades: 4, a: [.30, .035, .025], b: [.60, .58, .54], seed: .62, from: 10.6, to: 99, at: (t, m) => { const s = t - 13.5; P.set(-1.0 + 1.7 * s + .5 * Math.sin(t * .7), 150 + 1.0 * Math.sin(t * .9) + .5 * Math.sin(t * 2.1), -775 - 6 * s); E.set(-.05 + .014 * Math.sin(t * 1.1), -1.05 - .05 * s, -.07 + .03 * Math.sin(t * .8), 'YXZ'); return m.compose(P, Qn.setFromEuler(E), One); } });
  const update = (t, tPrev) => { for (const h of list) { const on = t >= h.from - .1 && t <= h.to; h.body.visible = h.disc.visible = h.lamps.visible = on; if (on) { h.at(t, h.u.uM.value); h.at(tPrev, h.u.uMp.value); } } };
  return { group, fx, update, list };
}
