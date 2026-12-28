import * as THREE from 'three';
import { COL, BLOCK } from '../city/layout.js';

// ------------------------------------------------ every building of the city, findable from a shader
// Two textures. uBoxT holds the boxes, two texels each (min corner + style, max corner + seed), written once per grid cell they
// touch, so that the boxes of a cell lie next to each other. uGridT has one texel per cell: first box, number of boxes, the
// highest roof in the cell and the highest roof in its block of 4 x 4 cells. Cells follow the street pitch: a street's centre line is
// always a cell edge. A ray walks from cell to cell and leaps over whole blocks that it passes above.
const CX = COL / 4, CZ = BLOCK / 4, W = 2048, RIM = .25 /* a box is also listed in cells it only touches, for tests that grow it a little */, EMPTY = { style: 1, seed: 0 };
export const G = { uBoxT: { value: null }, uGridT: { value: null }, uGrid: { value: new THREE.Vector4(0, 0, 1, 1) }, uGridTop: { value: 0 }, uGridN: { value: 72 } };

const tex = (data, w, h, format, type, internal) => { const t = new THREE.DataTexture(data, w, h, format, type); t.internalFormat = internal; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 4; t.needsUpdate = true; return t; };
export function buildGrid(list) {
  let x0 = 0, x1 = 1, z0 = 0, z1 = 1, top = 0; for (const b of list) { x0 = Math.min(x0, b.min[0]); x1 = Math.max(x1, b.max[0]); z0 = Math.min(z0, b.min[2]); z1 = Math.max(z1, b.max[2]); top = Math.max(top, b.max[1]); }
  x0 = Math.floor(x0 / COL) * COL; z0 = Math.floor(z0 / BLOCK) * BLOCK; const nx = Math.ceil((x1 - x0) / COL) * 4, nz = Math.ceil((z1 - z0) / BLOCK) * 4;
  const n = new Uint32Array(nx * nz), r = (b, fn) => { const a = Math.max(0, Math.floor((b.min[0] - RIM - x0) / CX)), c = Math.min(nx - 1, Math.ceil((b.max[0] + RIM - x0) / CX) - 1), d = Math.max(0, Math.floor((b.min[2] - RIM - z0) / CZ)), e = Math.min(nz - 1, Math.ceil((b.max[2] + RIM - z0) / CZ) - 1); for (let k = d; k <= e; k++) for (let i = a; i <= c; i++) fn(k * nx + i); };
  for (const b of list) r(b, (c) => n[c]++);
  const at = new Uint32Array(nx * nz); let sum = 0; for (let i = 0; i < n.length; i++) { at[i] = sum; sum += n[i]; }
  const H = Math.max(1, Math.ceil(sum * 2 / W)), D = new Float32Array(W * H * 4), F = new Float32Array(nx * nz * 4), fill = at.slice();
  for (const b of list) r(b, (c) => { const o = fill[c]++ * 8; D[o] = b.min[0]; D[o + 1] = b.min[1]; D[o + 2] = b.min[2]; D[o + 3] = b.style; D[o + 4] = b.max[0]; D[o + 5] = b.max[1]; D[o + 6] = b.max[2]; D[o + 7] = b.seed; F[c * 4 + 2] = Math.max(F[c * 4 + 2], b.max[1]); });
  for (let k = 0; k < nz; k += 4) for (let i = 0; i < nx; i += 4) { let h = 0; for (let q = 0; q < 16; q++) h = Math.max(h, F[((k + (q >> 2)) * nx + i + (q & 3)) * 4 + 2]); for (let q = 0; q < 16; q++) F[((k + (q >> 2)) * nx + i + (q & 3)) * 4 + 3] = h; }
  for (let i = 0; i < n.length; i++) { F[i * 4] = at[i]; F[i * 4 + 1] = n[i]; }
  G.uBoxT.value?.dispose(); G.uGridT.value?.dispose();
  G.uBoxT.value = tex(D, W, H, THREE.RGBAFormat, THREE.FloatType, 'RGBA32F'); G.uGridT.value = tex(F, nx, nz, THREE.RGBAFormat, THREE.FloatType, 'RGBA32F'); G.uGrid.value.set(x0, z0, nx, nz); G.uGridTop.value = top;
  return { nx, nz, entries: sum, top };
}
buildGrid([{ min: [0, -2, 0], max: [1, -1, 1], ...EMPTY }]);

export const GRID = /* glsl */`
uniform sampler2D uBoxT,uGridT; uniform vec4 uGrid; uniform float uGridTop; uniform int uGridN;
/* building i: BOXA = min corner + style (below .5 is glass), BOXB = max corner + seed. Use these, never the storage behind them. */
#define BOXA(i) texelFetch(uBoxT,ivec2(((i)&1023)<<1,(i)>>10),0)
#define BOXB(i) texelFetch(uBoxT,ivec2((((i)&1023)<<1)+1,(i)>>10),0)
const vec2 CELL=vec2(${CX.toFixed(4)},${CZ.toFixed(4)});
/* nearest building along a ray: its index or -1. t: longest distance of interest in, distance of the hit out */
int traceBoxes(vec3 ro,vec3 rd,inout float t){
  vec3 inv=1./(rd+vec3(equal(rd,vec3(0)))*1e-6); ivec2 up=ivec2(greaterThan(rd.xz,vec2(0))),N=ivec2(uGrid.zw),c; vec2 lo2=(uGrid.xy-ro.xz)*inv.xz,hi2=(uGrid.xy+uGrid.zw*CELL-ro.xz)*inv.xz; int id=-1;
  /* rays may start outside the city and enter it */
  float a=max(0.,max(min(lo2.x,hi2.x),min(lo2.y,hi2.y))); if(a>min(max(lo2.x,hi2.x),max(lo2.y,hi2.y)))return -1; c=clamp(ivec2(floor((ro.xz+rd.xz*a-uGrid.xy)/CELL)),ivec2(0),N-1);
  for(int k=0;k<uGridN;k++){
    float ya=ro.y+rd.y*a; if(a>=t||ya<0.||(ya>uGridTop&&rd.y>0.)||any(lessThan(c,ivec2(0)))||any(greaterThanEqual(c,N)))break;
    vec4 g=texelFetch(uGridT,c,0); ivec2 b=(c>>2)<<2; vec2 e=((vec2(b+up*4)*CELL+uGrid.xy)-ro.xz)*inv.xz; float x=min(e.x,e.y); int n=4;
    if(min(ya,ro.y+rd.y*x)<=g.w){ b=c; n=1; e=((vec2(c+up)*CELL+uGrid.xy)-ro.xz)*inv.xz; x=min(e.x,e.y);
      if(min(ya,ro.y+rd.y*x)<=g.z){ int i=int(g.x),z=i+int(g.y); for(;i<z;i++){ vec3 p=(BOXA(i).xyz-ro)*inv,q=(BOXB(i).xyz-ro)*inv,lo=min(p,q),hi=max(p,q); float s=max(max(lo.x,lo.y),lo.z); if(s<min(min(hi.x,hi.y),hi.z)&&s>.02&&s<t){t=s;id=i;} } } }
    vec2 h=(ro.xz+rd.xz*x-uGrid.xy)/CELL; if(e.x<e.y)c=ivec2(up.x==1?b.x+n:b.x-1,clamp(int(floor(h.y)),b.y,b.y+n-1)); else c=ivec2(clamp(int(floor(h.x)),b.x,b.x+n-1),up.y==1?b.y+n:b.y-1);
    a=x; }
  return id; }
/* is p inside a building grown by r? */
bool inBox(vec3 p,float r){ ivec2 c=ivec2(floor((p.xz-uGrid.xy)/CELL)); if(any(lessThan(c,ivec2(0)))||any(greaterThanEqual(c,ivec2(uGrid.zw))))return false; vec4 g=texelFetch(uGridT,c,0); if(p.y>g.z+r)return false; for(int i=int(g.x),z=i+int(g.y);i<z;i++)if(all(greaterThan(p,BOXA(i).xyz-r))&&all(lessThan(p,BOXB(i).xyz+r)))return true; return false; }
vec3 boxNormal(vec3 p,int i){vec3 a=BOXA(i).xyz,b=BOXB(i).xyz,c=(a+b)*.5,d=(p-c)/((b-a)*.5),e=abs(d),s=sign(d);
  return e.x>e.y&&e.x>e.z?vec3(s.x,0,0):e.y>e.z?vec3(0,s.y,0):vec3(0,0,s.z);}
`;
