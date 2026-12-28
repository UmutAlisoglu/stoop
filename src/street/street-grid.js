import { HALF, WALK, BLOCK, COL, SIDE_HALF, SIDE_WALK, EXTENT } from '../city/layout.js';

// The street grid as street level sees it. Three kinds of street:
//   main   x = 0, two-way, six lanes        cross  z = -j * BLOCK, two-way, six lanes        side  x = k * COL, one-way, two lanes between parked cars
// A segment is one block of street. z segments (k, j) run from cross street j to j + 1, x segments (k, j) from street k to k + 1.
export { HALF, WALK, BLOCK, COL, SIDE_HALF, SIDE_WALK, EXTENT };
export const halfOf = (k) => (k ? SIDE_HALF : HALF), walkOf = (k) => (k ? SIDE_WALK : WALK), dirOf = (k) => (k & 1 ? -1 : 1); // dirOf: which way a one-way side street runs along z
export const LANE_X = [1.6, 4.72, 7.75], LANE_S = 1.68, PARK_S = 4.46; // lane centres of the wide streets, of the side streets, and their parking lane
export const TURNLESS = 4; // every fourth street has a wide stop line and no turns (the main street is one of them)
export const stopX = (k) => (((k % TURNLESS) + TURNLESS) % TURNLESS ? 10.6 : 16.2), STOP_Z = 16.2;
// lamps alternate from side to side. distances from the junction centre at the start of the segment
export const LAMP_Z = { a: 16, d: 17.6, n: 6 }, LAMP_X = { a: 18, d: 68 / 6, n: 7 }, LAMP_H = 9.12, LAMP_ARM = 2.45, LAMP_COL = [1, .76, .50];
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export const inGrid = (k, j) => k >= -EXTENT.x && k <= EXTENT.x && j >= EXTENT.j0 && j <= EXTENT.j1;

const f = (x) => { const s = String(+x.toFixed(4)); return /[.e]/.test(s) ? s : s + '.'; };
// GLSL twin. gK street number under x, gS signed offset from its centre line, gH building line, gW kerb line, gZ row number, gC signed offset from the cross street
export const GRID = /* glsl */`
float gK,gS,gH,gW,gZ,gC;
void gridAt(vec2 m){ gK=floor(m.x/${f(COL)}+.5); gS=m.x-gK*${f(COL)}; bool mn=gK==0.; gH=mn?${f(HALF)}:${f(SIDE_HALF)}; gW=mn?${f(WALK)}:${f(SIDE_WALK)}; gZ=floor(m.y/${f(BLOCK)}+.5); gC=m.y-gZ*${f(BLOCK)}; }
`;
// Light of the street lamps and of shop windows at any point of the side and cross streets. The main street has its own hand-placed pools.
// Everything is computed from the grid, so a street is lit at any distance without a single extra draw. Needs GRID.
export const GLOW = GRID + /* glsl */`
uniform vec2 uGlow;
/* shop window n along a wall: colour and strength */
vec3 shopCol(vec2 id){ vec3 q=h32(id*1.37+11.); float on=step(q.x,.72); return on*(.45+.75*q.y)*(q.z<.55?vec3(1.,.78,.50):q.z<.72?vec3(1.,.60,.32):q.z<.90?vec3(.92,.96,1.):vec3(1.,.40,.24)); }
vec3 lampSum(float t,float v,float y,float a,float dl,float n,float side,vec3 nl){ float i0=floor((t-a)/dl); vec3 s=vec3(0); for(int i=-1;i<3;i++){ float q=i0+float(i); if(q<0.||q>n-1.)continue; vec3 l=vec3((mod(q,2.)<.5?1.:-1.)*side-v,${f(LAMP_H)}-y,a+q*dl-t); float d2=dot(l,l); s+=vec3(max(dot(l,nl),0.)*1.25+.10*sqrt(d2))*l.y*${f(LAMP_H * LAMP_H)}/(d2*d2+6.); } return s; }
vec3 streetGlow(vec3 p,vec3 n){ if(uGlow.x<=0.||p.y>11.)return vec3(0); gridAt(p.xz); float as=abs(gS),ac=abs(gC); vec3 c=vec3(0);
  if(as<gH+.3&&gK!=0.){ float t=gC<0.?-gC:${f(BLOCK)}-gC,sd=gS>0.?1.:-1.; c+=${`vec3(${LAMP_COL.join(',')})`}*lampSum(t,gS,p.y,${f(LAMP_Z.a)},${f(LAMP_Z.d)},${f(LAMP_Z.n)},${f(SIDE_WALK + .55 - LAMP_ARM)},vec3(n.x,n.y,-n.z))*uGlow.x;
    float u=p.z/6.4,w=gH-as; if(ac>15.&&w<6.5){ vec2 fr=vec2(floor(u),fract(u)); float e=min(1.,w*.35),k=smoothstep(0.,.05+.2*e,fr.y)*smoothstep(1.,.95-.2*e,fr.y); float fc=.30+max(n.x*sd,0.)*.9+.35*max(n.y,0.); c+=shopCol(vec2(fr.x,gK*2.+sd))*k*fc*uGlow.y*(.6+w)/(1.1+w*w*.9)*smoothstep(4.6,2.2,p.y)*smoothstep(6.5,3.5,w); } }
  else if(ac<${f(HALF + .3)}&&(gK!=0.||as>gH+1.)){ float t=mod(p.x,${f(COL)}),sd=gC>0.?1.:-1.; c+=${`vec3(${LAMP_COL.join(',')})`}*lampSum(t,gC,p.y,${f(LAMP_X.a)},${f(LAMP_X.d)},${f(LAMP_X.n)},${f(WALK + .55 - LAMP_ARM)},vec3(n.z,n.y,n.x))*uGlow.x;
    float u=p.x/6.4,w=${f(HALF)}-ac; if(as>gH+1.&&w<6.5){ vec2 fr=vec2(floor(u),fract(u)); float e=min(1.,w*.35),k=smoothstep(0.,.05+.2*e,fr.y)*smoothstep(1.,.95-.2*e,fr.y); float fc=.30+max(n.z*sd,0.)*.9+.35*max(n.y,0.); c+=shopCol(vec2(fr.x,gZ*2.+sd+301.))*k*fc*uGlow.y*(.6+w)/(1.1+w*w*.9)*smoothstep(4.6,2.2,p.y)*smoothstep(6.5,3.5,w); } }
  return c; }
`;
export const uGlow = { value: { x: 3.5, y: 2.5, isVector2: true } }; // strength of lamps and shop windows. The bounce light carries the same lamps and adds about a tenth on the pavement, which is taken off here
// the same shop windows for the CPU: adds the light of window (u, v) to c. Keep in step with shopCol
const fr = (x) => x - Math.floor(x), TONE = [[1, .78, .50], [1, .60, .32], [.92, .96, 1], [1, .40, .24]];
export function shopLight(u, v, c) { const X = u * 1.37 + 11, Y = v * 1.37 + 11; let a = fr(X * .1031), b = fr(Y * .1030), d = fr(X * .0973); const q = a * (b + 33.33) + b * (a + 33.33) + d * (d + 33.33); a += q; b += q; d += q; const x = fr((a + b) * d), y = fr((a + d) * b), z = fr((b + d) * a); if (x > .72) return; const t = TONE[z < .55 ? 0 : z < .72 ? 1 : z < .90 ? 2 : 3], k = .45 + .75 * y; c[0] += t[0] * k; c[1] += t[1] * k; c[2] += t[2] * k; }
// where steam comes out of the ground on a street, or null: gratings in the pavement (road false) and leaking covers in the road
export function ventAt(s) { const lng = s.ax === 'z', h = hash(s.k, s.j, lng ? 61 : 62); if (lng ? s.k === 0 : (s.k === 0 || s.k === -1) && s.j >= -9 && s.j <= 14) return null; if (h > .34) return null; const road = h > .16, len = lng ? BLOCK : COL, a = 20 + hash(s.k, s.j, 63) * (len - 40), e = hash(s.k, s.j, 64) < .5 ? -1 : 1, v = e * (road ? (lng ? .1 : 3.35) : walkOf(lng ? s.k : 0) + 1.3); return { road, a, e, y: road ? .02 : .2, x: lng ? s.k * COL + v : s.k * COL + a, z: lng ? -s.j * BLOCK - a : -s.j * BLOCK + v }; }
