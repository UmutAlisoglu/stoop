// What the dive runs draw into the air: thin rings of light to fly through, and the ghost of the best run, a bird of light with two trails.
// Built with the city, so that their shaders are ready long before the first run.
import * as THREE from 'three';
import { mat } from '../engine/core.js';
const MAX = 16, SEG = 128, TR = 30, WG = 9, BD = 4; // rings, pieces per ring; points of a trail, of the wings, of the body
const WING = [[1, 0, .16], [.72, .06, .02], [.42, .07, -.05], [.16, .03, -.02], [0, 0, 0]], BODY = [[-.16, 0], [-.05, .01], [.12, 0], [.26, -.01]]; // half a wing from tip to shoulder: share of the span, up, back; the body from head to tail: back, up. In metres
const LINE = /* glsl */`uniform vec2 uRes; out float vS; out float vA; out float vK; out float vH; flat out vec3 vC;
/* near: between these distances from the lens it appears, so that nothing thick ever crosses the view. A line of light: w metres thick, but never thinner than about a pixel and a half. p on the line, t along it, s = -1 or 1 */
void line(vec3 p,vec3 pp,vec3 t,float s,float w,float wide,vec2 near){ vec4 c=uPV*vec4(p,1.); float px=2.*max(c.w,.05)/(uRes.y*length(vec3(uPV[0][1],uPV[1][1],uPV[2][1]))); float h=max(w,px*1.15); vK=w/h; vH=h/px; vec3 e=normalize(cross(t,p-uCam)+vec3(1e-6)); vec3 q=e*s*h*wide; vS=s*wide; vA*=smoothstep(near.x,near.y,distance(p,uCam)); gl_Position=uPV*vec4(p+q,1.); vCur=uVP*vec4(p+q,1.); vPrv=uPrevVP*vec4(pp+q,1.); }`;
const RING_VS = LINE + /* glsl */`in vec4 iA,iB,iC; out float vT; void main(){ float a=position.x*6.2831853; vec3 n=iB.xyz,u=normalize(abs(n.y)>.95?cross(vec3(1,0,0),n):cross(vec3(0,1,0),n)),v=cross(n,u); vec3 d=u*cos(a)+v*sin(a),p=iA.xyz+d*iA.w; vT=position.x; vC=iC.rgb; vA=iB.w; line(p,iA.xyz+d*iC.w,normalize(v*cos(a)-u*sin(a)),position.y,.014,5.,vec2(1.5,7.)); }`;
const FS = (body) => /* glsl */`layout(location=0) out vec4 o; layout(location=1) out vec4 oV; in vec4 vCur,vPrv; in float vS,vA,vK,vH; flat in vec3 vC; uniform sampler2D tD; ${body}
/* bright core, soft glow, and a dark seam between them so that the line also stands out in front of the sun */
void main(){ float x=abs(vS),d=texelFetch(tD,ivec2(gl_FragCoord.xy),0).r,k=vA*mod1(); if(gl_FragCoord.z>d)k*=.09; float e=max(.3,.85/vH); /* the soft edge is never narrower than a pixel and a half, otherwise it turns into a saw in a fast dive */ float core=smoothstep(.85+e,.85-e,x),glow=exp(-x*x*.42)*(1.-smoothstep(3.4,5.,x)),a=min(k,1.)*(core*.94+glow*.36); if(a<.002)discard; o=vec4(vC*k*(core*mix(.88,1.,vK)+glow*.07),a); oV=vec4((vCur.xy/vCur.w-vPrv.xy/vPrv.w)*.5*a,0.,a); }`;
const RING_FS = FS('in float vT; float mod1(){ float a=fract(vT*2.-uTime*.16); return .72+.7*exp(-pow((a-.5)*5.,2.)); }');
const GHOST_VS = LINE + /* glsl */`in vec3 aT,aP; in vec2 aS; void main(){ vC=vec3(2.9,4.,5.4); vA=aS.y; line(position,aP,aT,aS.x,.007,5.,vec2(1.2,4.5)); }`;
const GHOST_FS = FS('float mod1(){ return 1.; }');
const premul = (m) => { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; };
const opts = (name, tdepth) => ({ name, noouts: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { tD: tdepth } });
const strip = (n, at) => { const ix = []; for (let i = 0; i < n - 1; i++) { const a = at + i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } return ix; };

export function buildMarks({ tdepth }) {
  const group = new THREE.Group(), g = new THREE.InstancedBufferGeometry(), P = []; for (let i = 0; i <= SEG; i++) P.push(i / SEG, -1, 0, i / SEG, 1, 0); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(strip(SEG + 1, 0));
  const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, A = at('iA', 4), B = at('iB', 4), C = at('iC', 4); g.instanceCount = 0;
  const rings = new THREE.Mesh(g, premul(mat(RING_VS, RING_FS, opts('rings', tdepth)))); rings.frustumCulled = false; rings.renderOrder = 7; rings.visible = false;
  // ghost: trail of the left tip, trail of the right tip, and the line of the wings through five points
  const n = TR * 2 + WG + BD, h = new THREE.BufferGeometry(), dyn = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * 2 * s), s); a.setUsage(THREE.DynamicDrawUsage); h.setAttribute(k, a); return a; }, hp = dyn('position', 3), hq = dyn('aP', 3), ht = dyn('aT', 3), hs = dyn('aS', 2); h.setIndex([...strip(TR, 0), ...strip(TR, TR * 2), ...strip(WG, TR * 4), ...strip(BD, (TR * 2 + WG) * 2)]);
  const ghost = new THREE.Mesh(h, premul(mat(GHOST_VS, GHOST_FS, opts('ghost', tdepth)))); ghost.frustumCulled = false; ghost.renderOrder = 7; ghost.visible = false; group.add(rings, ghost);
  const L = new Float32Array(n * 3), M = new Float32Array(n * 3);
  return { group, rings, ghost,
    // list of { p, n, r, k: brightness 0..1, grow: 0..1 while it bursts, miss }
    show(list) { let i = 0; for (const r of list) { if (r.k <= .004 || i >= MAX) continue; const R = r.r * (1 + .3 * (r.grow || 0)), was = r.was || R; r.was = R; A.setXYZW(i, r.p.x, r.p.y, r.p.z, R); B.setXYZW(i, r.n.x, r.n.y, r.n.z, r.k); if (r.miss) C.setXYZW(i, 3.2, .7, .35, was); else C.setXYZW(i, 4.6, 4.1, 3.3, was); i++; } g.instanceCount = i; rings.visible = i > 0; A.needsUpdate = B.needsUpdate = C.needsUpdate = true; },
    // at(age, x, y, z, out3): where a point of the ghost was `age` seconds before now. x: share of the half span, y up, z back in metres
    fly(at, dt, fade) { ghost.visible = fade > .01; if (!ghost.visible) return; const q = [0, 0, 0], put = (T, b, i) => { T[i * 3] = b[0]; T[i * 3 + 1] = b[1]; T[i * 3 + 2] = b[2]; }; for (const [T, e] of [[L, 0], [M, dt]]) { for (let s = 0; s < 2; s++) for (let i = 0; i < TR; i++) { at(e + i * i * .0009, s ? 1 : -1, WING[0][1], WING[0][2], q); put(T, q, s * TR + i); } for (let i = 0; i < WG; i++) { const w = WING[i < 5 ? i : 8 - i]; at(e, i < 5 ? -w[0] : w[0], w[1], w[2], q); put(T, q, TR * 2 + i); } for (let i = 0; i < BD; i++) { at(e, 0, BODY[i][1], BODY[i][0], q); put(T, q, TR * 2 + WG + i); } }
      const run = (o, m, wing) => { for (let i = 0; i < m; i++) { const a = o + Math.max(0, i - 1), b = o + Math.min(m - 1, i + 1), c = o + i; let x = L[b * 3] - L[a * 3], y = L[b * 3 + 1] - L[a * 3 + 1], z = L[b * 3 + 2] - L[a * 3 + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const k = fade * (wing ? 1 : .8 * (1 - i / (m - 1)) ** 1.3); for (let s = 0; s < 2; s++) { const j = c * 2 + s; hp.setXYZ(j, L[c * 3], L[c * 3 + 1], L[c * 3 + 2]); hq.setXYZ(j, M[c * 3], M[c * 3 + 1], M[c * 3 + 2]); ht.setXYZ(j, x, y, z); hs.setXY(j, s * 2 - 1, k); } } }; run(0, TR, 0); run(TR, TR, 0); run(TR * 2, WG, 1); run(TR * 2 + WG, BD, 1); hp.needsUpdate = hq.needsUpdate = ht.needsUpdate = hs.needsUpdate = true; },
    clear() { g.instanceCount = 0; rings.visible = ghost.visible = false; } };
}
