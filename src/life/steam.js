import * as THREE from 'three';
import { U, COMMON, LIGHT, clamp, smooth } from '../engine/core.js';
import { bakeSteam, TILES, FRAMES, VARIANTS } from './steam-bake.js';

// Steam plumes: every puff is a camera-facing card from a ray-marched flipbook. Its whole life (birth, rise, shear, roll-up,
// dissolve) is a closed-form function of time, so any frame can be rendered in any order. Puffs of a plume also shadow
// each other: the optical depth towards the sun and its gradient are summed per puff on the CPU.

const VS = /* glsl */`
uniform mat4 uVP,uPrevVP,uPV;
in vec4 iA,iB,iC,iD,iE; // pos+size | prev pos+size | rotation, variant, frame, density | tau, dtau/dR, dtau/dU, seed | erosion, street glow, age, detail
out vec2 vQ,vL2; out vec3 vWp; out float vZ; out vec4 vCur,vPrv; flat out vec4 vC,vD,vE; flat out vec3 aR,aL,aU,aD,aF,aB; flat out vec3 sL; out vec4 vHaze; flat out float vSize; out float vSun;
void main(){
  vec3 c=iA.xyz; vec3 V=normalize(uCam-c); vec3 R=normalize(vec3(1,0,0)-V*V.x),Up=cross(V,R); float cs=cos(iC.x),sn=sin(iC.x); vec3 X=R*cs+Up*sn,Y=Up*cs-R*sn;
  vec2 q=position.xy; vQ=q; vL2=vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs); vec3 wp=c+(X*q.x+Y*q.y)*iA.w; vWp=wp; vSize=iA.w; vC=iC; vD=iD; vE=iE;
  vec4 h=vec4(wp,1.); gl_Position=uPV*h; vZ=gl_Position.w; vCur=uVP*h; vPrv=uPrevVP*vec4(iB.xyz+(X*q.x+Y*q.y)*iB.w,1.);
  sL=vec3(dot(uSunDir,X),dot(uSunDir,Y),dot(uSunDir,V));
  aR=ambient(c,X);aL=ambient(c,-X);aU=ambient(c,Y);aD=ambient(c,-Y);aF=ambient(c,V);aB=ambient(c,-V);
  // the sun is seen past buildings hundreds of metres away, so its penumbra is metres wide: one smooth multi-tap per vertex
  { float s=0.; for(int i=0;i<14;i++){float r=sqrt((float(i)+.5)/14.)*1.7,t=float(i)*2.39996; s+=sunVis1(wp+vec3(cos(t)*r,sin(t)*r,0.));} vSun=s/14.; }
  // traffic glow licking the lowest metres: tail lights on the westbound side, headlights on the eastbound side
  vec3 g=mix(vec3(1.5,1.15,.78),vec3(1.9,.16,.05),smoothstep(-1.5,1.5,c.x))*iE.y*exp(-max(c.y,0.)/2.1); g*=.35+1.3*vn2(c.xz*.35+7.); aD+=g*max(0.,Y.y)*1.2+g*.25; aU+=g*max(0.,-Y.y)*1.2+g*.25; aR+=g*(.25+max(0.,-X.y)*1.2); aL+=g*(.25+max(0.,X.y)*1.2); aB+=g*.5; aF+=g*.3;
  // aerial perspective: the same light integral as the fog pass (post.js FOG and FOGUP), so distant steam sinks into the haze like the walls beside it
  vec3 rd=wp-uCam; float L=length(rd); rd/=L; float mu=dot(rd,uSunDir),ph=.80*mix((1.-.64)/pow(1.64-1.6*mu,1.5),(1.-.0625)/pow(1.0625-.5*mu,1.5),.20)/(4.*PI); vec3 S=vec3(0); float T=1.,t0=0.; float j=fract(iD.w*7.31);
  for(int i=0;i<14;i++){ float a=(float(i)+j)/14.,b=(float(i)+1.)/14.; float t=L*a*(.5*a+.5),t1=L*b*(.5*b+.5); vec3 q=uCam+rd*t; float dn=.00021*exp(-max(q.y,0.)/420.)+.0011*exp(-pow((q.y-70.)/95.,2.))*smoothstep(40.,14.,abs(q.x))+.0011*exp(-max(q.y,0.)/13.)*smoothstep(26.,12.,abs(q.x));
    vec3 Li=uSunCol*vec3(1.,.80,.58)*sunVis1(q)*ph+(volIrr(q,vec3(0,1,0))+volIrr(q,vec3(0,0,1)))*.5/PI*.5; float st=exp(-dn*(t1-t0)); S+=T*Li*(1.-st); T*=st; t0=t1; }
  float A=1.-exp(-max(L-60.,0.)*.00021*mix(1.25,.75,smoothstep(0.,350.,uCam.y+rd.y*L*.5))); vec3 hz=sky(normalize(vec3(rd.x,max(rd.y,0.)+.03,rd.z)),4.5)*mix(vec3(1),vec3(1.06,.90,.76),smoothstep(-.2,1.,-rd.z)); vHaze=vec4(hz*A*T+S,(1.-A)*T);
}`;

const FS = /* glsl */`
layout(location=0) out vec4 o; layout(location=1) out vec4 oV;
uniform sampler2D tD,tA,tB; uniform sampler3D tN; uniform vec2 uNF; uniform vec4 uTune;
in vec2 vQ,vL2; in vec3 vWp; in float vZ; in vec4 vCur,vPrv; flat in vec4 vC,vD,vE; flat in vec3 aR,aL,aU,aD,aF,aB; flat in vec3 sL; in vec4 vHaze; flat in float vSize; in float vSun; uniform vec4 uTune2;
float hg(float mu,float g){return (1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)/(4.*PI);}
vec2 tile(float f){float i=vC.y*${FRAMES}.+f;return vec2(mod(i,${TILES}.),floor(i/${TILES}.));}
void main(){
  float r2=dot(vQ,vQ); if(r2>.98)discard;
  float sd=texelFetch(tD,ivec2(gl_FragCoord.xy),0).r; float sz=sd>=1.?1e6:2.*uNF.x*uNF.y/(uNF.y+uNF.x-(sd*2.-1.)*(uNF.y-uNF.x));
  float bulge=vSize*.45*sqrt(max(0.,1.-r2)); float soft=sat((sz-vZ+bulge*.6)/(vSize*.55+.05)); float nearF=smoothstep(.45,1.0+min(vSize,2.2)*.75,vZ)*mix(.30,1.,smoothstep(1.5,11.,vZ)); float fade=soft*nearF; if(fade<.004)discard;
  float fr=clamp(vC.z,0.,${FRAMES - 1}.); float f0=floor(fr),f1=min(f0+1.,${FRAMES - 1}.),k=fr-f0; vec2 t=clamp(vQ*.5+.5,.006,.994); vec2 u0=(tile(f0)+t)/${TILES}.,u1=(tile(f1)+t)/${TILES}.;
  vec4 A=mix(texture(tA,u0),texture(tA,u1),k),B=mix(texture(tB,u0),texture(tB,u1),k);
  // world-space detail keeps tiles from ever repeating and tears the edges as the vapour evaporates
  vec3 np=vWp*vec3(.21,.17,.21)+vec3(vD.w,vD.w*.7-uTime*.035,vD.w*1.3+uTime*.02); vec4 n1=texture(tN,np),n2=texture(tN,np*2.9+n1.rgr*.22+vec3(0.,-uTime*.05,0.)),n3=texture(tN,np*8.3+n2.rar*.16+vec3(uTime*.03,-uTime*.11,0.));
  float fil=1.-abs(n2.r*2.-1.); // filaments: ridges of the warped fine noise
  float nz=(n1.r-.5)*1.3+(n2.g-.42)*.70+(fil-.62)*.42+(n2.a-.5)*.40+((1.-abs(n3.r*2.-1.)-.62)*.34+(n3.g-.42)*.30)*vE.w; float a=A.a; float er=vE.x; 
  float m=a+nz*(1.-a*.45)*(.42+.75*er)*uTune2.z-er*.86; float cov=smoothstep(.0,.50+.35*er,m)*smoothstep(0.,.12,a); 
  float al=(1.-exp(-vC.w*uTune2.x*cov*(.10+1.35*a*a+.5*er)))*fade; if(al<.003)discard;
  // six-way transmission: how much sun and sky survive to the visible part of this puff
  vec3 l2=sL*sL; float Tl=dot(l2,vec3(sL.x>0.?A.r:B.r,sL.y>0.?A.g:B.g,sL.z>0.?A.b:B.b)); Tl=mix(Tl,1.,sat((1.-cov)*.55));
  float tau=max(0.,vD.x+dot(vD.yz,vL2)+nz*.6*min(vD.x,1.5))*uTune2.y; float T1=exp(-tau),T2=exp(-tau*.36),T3=exp(-tau*.12); float sv=vSun;
  vec3 rd=normalize(vWp-uCam); float mu=dot(rd,uSunDir); 
  float ph=hg(mu,.86)*.50+hg(mu,.55)*.40+.10/(4.*PI); float ms1=hg(mu,.42),ms2=hg(mu,.10);
  float s1=Tl*T1,s2=sqrt(Tl)*T2,s3=pow(Tl,.25)*T3; 
  vec3 sun=uSunCol*sv*(ph*s1*uTune.x+ms1*s2*uTune.y+ms2*s3*uTune.z);
  vec3 amb=(aR*A.r+aU*A.g+aF*A.b*1.2+aL*B.r+aD*B.g+aB*B.b*1.3)*(1./6.4)/PI*mix(1.,.62,1.-T3)*uTune.w; 
  vec3 c=(sun+amb)*.97; c=min(c,vec3(40.))*vHaze.a+vHaze.rgb;
  o=vec4(c*al,al); vec2 v=(vCur.xy/vCur.w-vPrv.xy/vPrv.w)*.5; oV=vec4(v*al,0.,al);
}`;

const TAU = Math.PI * 2;
const fr = (x) => x - Math.floor(x);
const h = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };

// breeze: antiderivative of the gusting wind, so a puff's drift is G(now) - G(birth). Gusts travel, neighbours sway together.
const gustX = (t, p) => -Math.cos(t * .83 + p) * .62 / .83 - Math.cos(t * 1.93 + p * 1.7 + 1.3) * .40 / 1.93 - Math.cos(t * 3.7 + p * 2.3 + 4.) * .30 / 3.7;
const gustZ = (t, p) => -Math.cos(t * .71 + p * 1.3 + 2.) * .55 / .71 - Math.cos(t * 2.21 + p * .8 + 5.) * .40 / 2.21;

const KIND = {
  //            n   life  size grow  spread v0   vb   tau  wind        shear density
  stack: { n: 34, L: 6.2, s0: .62, gr: .235, sp: .20, v0: 4.6, vb: 1.45, tc: .9, wx: 1.15, wz: .55, d: 1.55 },
  hole: { n: 26, L: 6.8, s0: .62, gr: .27, sp: .26, v0: 2.3, vb: 1.10, tc: .9, wx: 1.25, wz: .50, d: 1.15 },
  roof: { n: 20, L: 7.6, s0: .85, gr: .25, sp: .20, v0: 3.4, vb: 1.55, tc: .9, wx: 1.75, wz: 1.05, d: 1.6 },
};

export function buildSteam({ renderer, sources, tdepth }) {
  const tex = bakeSteam(renderer);
  const plumes = sources.map((s, i) => { const type = s.kind === 1 ? 'roof' : s.p[1] > 2 ? 'stack' : 'hole', K = KIND[type]; const q = type === 'roof' ? s.size / 1.5 * (.75 + .75 * h(i, 4, 4)) : type === 'stack' ? 1 : s.size / 2.35;
    return { i, x: s.p[0], y: s.p[1], z: s.p[2], K, type, q, L: K.L * (.88 + .24 * h(i, 1, 2)), n: Math.round(K.n * clamp(q, .75, 1.35)), dens: K.d * (.8 + .4 * h(i, 3, 1)), ph: s.p[0] * .055 + s.p[2] * .041, seed: h(i, 7, 7), R: (type === 'roof' ? 20 : 15) * Math.max(q, .8) }; });
  const MAX = plumes.reduce((a, p) => a + p.n, 0);
  const geo = new THREE.InstancedBufferGeometry(); { const G = 4, v = [], ix = []; for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) v.push(x / G * 2 - 1, y / G * 2 - 1, 0); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const a = y * (G + 1) + x; ix.push(a, a + 1, a + G + 2, a, a + G + 2, a + G + 1); } geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); geo.setIndex(ix); }
  const STR = 20, data = new Float32Array(MAX * STR), buf = new THREE.InstancedInterleavedBuffer(data, STR); buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD', 'iE'].forEach((n, k) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, k * 4))); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, name: 'steam', vertexShader: COMMON + LIGHT + VS, fragmentShader: COMMON + LIGHT + FS, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const uTune = { value: new THREE.Vector4(2.1, .17, .13, 1.2) }, uTune2 = { value: new THREE.Vector4(.38, 2.3, 1.2, 1.) }, uNF = { value: new THREE.Vector2(.22, 9000) };
  m.uniforms = Object.assign({}, U, { tD: tdepth, tA: { value: tex.A }, tB: { value: tex.B }, tN: { value: tex.noise }, uNF, uTune, uTune2 });
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 5; const fx = new THREE.Group(); fx.add(mesh);

  // ------------------------------------------------ one puff at time t, given its birth time
  const st = { x: 0, y: 0, z: 0, s: 0 };
  const place = (p, k, g, birth, t, o) => { const K = p.K, a = t - birth, q = p.q; const h1 = h(p.i + k * .37, g, 1), h2 = h(p.i, g + k * .61, 2), h3 = h(p.i + g * .13, k, 3), h4 = h(p.i, k, g + 4);
    const v0 = K.v0 * (.8 + .4 * h1), vb = K.vb * (.82 + .36 * h2); const y = (vb * a + (v0 - vb) * K.tc * (1 - Math.exp(-a / K.tc))) * (.7 + .3 * q); const ramp = 1 - Math.exp(-a / 1.1); const w = a - 1.1 * ramp;
    const rr = (.10 + K.sp * y) * Math.sqrt(h3) * q, an = h4 * TAU + (h2 - .5) * 1.6 * a; const sx = gustX(t, p.ph) - gustX(birth, p.ph), sz = gustZ(t, p.ph) - gustZ(birth, p.ph);
    o.x = p.x + K.wx * w * (.8 + .4 * h3) + sx * ramp * .75 + Math.cos(an) * rr; o.y = p.y + y + Math.sin(an * 1.3 + h1 * 5) * rr * .35; o.z = p.z + K.wz * w * (.8 + .4 * h1) + sz * ramp * .75 + Math.sin(an) * rr; o.s = (K.s0 * (.75 + .5 * h2) + K.gr * y * (.8 + .5 * h4) + .10 * a) * q; return o; };

  const V = new THREE.Vector3(), F = new THREE.Vector3(), P = []; for (let i = 0; i < MAX; i++) P.push({ x: 0, y: 0, z: 0, s: 0, px: 0, py: 0, pz: 0, ps: 0, rot: 0, v: 0, f: 0, d: 0, tau: 0, gx: 0, gy: 0, seed: 0, er: 0, gl: 0, age: 0, det: 0, key: 0 }); const order = [];
  const update = (t, tPrev, cam) => {
    uNF.value.set(cam.near, cam.far); const S = U.uSunDir.value, C = cam.position; cam.getWorldDirection(F); const tanV = Math.tan(cam.fov * Math.PI / 360), tanD = tanV * Math.hypot(1, cam.aspect); const cosD = 1 / Math.hypot(1, tanD), sinD = tanD * cosD; let n = 0; order.length = 0;
    for (const p of plumes) {
      V.set(p.x + 2 - C.x, p.y + p.R * .5 - C.y, p.z + 1 - C.z); const dist = V.length(), along = V.dot(F); if (dist > (p.type === 'roof' ? 950 : 900)) continue; const perp = Math.sqrt(Math.max(0, dist * dist - along * along)); if (perp * cosD - along * sinD > p.R || along < -p.R) continue; // cone against bounding sphere
      const n0 = n, lod = p.type === 'roof' && dist > 260 ? 2 : dist > 420 ? 2 : 1;
      for (let k = 0; k < p.n; k += lod) { const u = t / p.L + (k + .7 * h(p.i, k, 9)) / p.n, g = Math.floor(u), al = u - g, birth = t - al * p.L; const e = P[n];
        place(p, k, g, birth, t, st); e.x = st.x; e.y = st.y; e.z = st.z; e.s = st.s; place(p, k, g, birth, Math.max(tPrev, birth), st); e.px = st.x; e.py = st.y; e.pz = st.z; e.ps = st.s;
        const r1 = h(p.i, k + g * 3.1, 11), r2 = h(p.i + 5, k, g + 12), r3 = h(p.i, g, k + 13), pulse = .62 + .38 * Math.sin(birth * (1.1 + p.seed) + p.seed * 9) * Math.sin(birth * 2.7 + p.seed * 4); // the vent breathes
        e.rot = r1 * TAU + (r2 - .5) * .9 * al * p.L; e.v = Math.floor(r2 * VARIANTS * .9999); e.f = clamp(al * 1.12 + (r3 - .5) * .22) * (FRAMES - 1); const thin = 1 / (1 + Math.pow(e.s / (p.K.s0 * p.q) - .6 > 0 ? e.s / (p.K.s0 * p.q) - .6 : 0, 1.15) * .30);
        e.d = p.dens * 2.3 * (p.type === 'hole' ? pulse : .75 + .25 * pulse) * thin * smooth(0, .035, al) * (1 - smooth(.62, 1, al)) * (lod > 1 ? 1.5 : 1); e.er = smooth(.10, 1, al) * .85 + (r3 - .5) * .18 + (p.type === 'hole' ? .08 : 0); e.gl = p.type === 'roof' ? 0 : 1; e.age = al; e.seed = r1 * 7 + p.i * .37; e.det = clamp(34 / dist, .1, 1); if (e.d < .012) continue;
        const dx = e.x - C.x, dy = e.y - C.y, dz = e.z - C.z; e.key = dx * F.x + dy * F.y + dz * F.z; if (e.key < -e.s) continue; e.dist = Math.hypot(dx, dy, dz); n++; }
      // mutual shadowing along the sun ray, with a screen-space gradient so shading varies inside each card
      for (let i = n0; i < n; i++) { const a = P[i]; const vx = -(a.x - C.x) / a.dist, vy = -(a.y - C.y) / a.dist, vz = -(a.z - C.z) / a.dist; let Rx = 1 - vx * vx, Ry = -vx * vy, Rz = -vx * vz; const l = 1 / Math.hypot(Rx, Ry, Rz); Rx *= l; Ry *= l; Rz *= l; const Ux = vy * Rz - vz * Ry, Uy = vz * Rx - vx * Rz, Uz = vx * Ry - vy * Rx; let tau = 0, gx = 0, gy = 0;
        for (let j = n0; j < n; j++) { if (i === j) continue; const b = P[j]; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const s = dx * S.x + dy * S.y + dz * S.z; const w = clamp(.5 + s / (b.s * 1.1)); if (w <= 0) continue; const ex = dx - S.x * s, ey = dy - S.y * s, ez = dz - S.z * s; const r2 = b.s * b.s * .30, d2 = ex * ex + ey * ey + ez * ez; if (d2 > r2 * 7) continue; const c = b.d * .40 * w * Math.exp(-d2 / r2) * (1 - b.er * .6); tau += c; const q = 2 * c / r2 * a.s; gx += q * (ex * Rx + ey * Ry + ez * Rz); gy += q * (ex * Ux + ey * Uy + ez * Uz); }
        const lim = 1.6 * tau + .2; const gl = Math.hypot(gx, gy); const f = gl > lim ? lim / gl : 1; a.tau = tau; a.gx = gx * f; a.gy = gy * f; order.push(i); }
    }
    order.sort((a, b) => P[b].key - P[a].key); let q = 0;
    for (const i of order) { const e = P[i]; data[q++] = e.x; data[q++] = e.y; data[q++] = e.z; data[q++] = e.s; data[q++] = e.px; data[q++] = e.py; data[q++] = e.pz; data[q++] = e.ps; data[q++] = e.rot; data[q++] = e.v; data[q++] = e.f; data[q++] = e.d; data[q++] = e.tau; data[q++] = e.gx; data[q++] = e.gy; data[q++] = e.seed; data[q++] = e.er; data[q++] = e.gl; data[q++] = e.age; data[q++] = e.det; }
    geo.instanceCount = order.length; buf.clearUpdateRanges(); buf.addUpdateRange(0, q); buf.needsUpdate = true; mesh.visible = order.length > 0;
  };
  if (typeof window !== 'undefined') window.__steam = { mesh, update, uTune, uTune2, tex, plumes, KIND };
  return { fx, update };
}
