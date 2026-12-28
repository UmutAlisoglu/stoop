import * as THREE from 'three';

// ---------------------------------------------------------------- shared uniforms
const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
export const MAX_BOX = 96;
export const U = {
  uTime: { value: 0 }, uPrevTime: { value: 0 }, uFrame: { value: 0 },
  uVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uPV: { value: new THREE.Matrix4() },
  uCam: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 0.07, -1) }, uSunCol: { value: new THREE.Color(10, 4.4, 0.8) },
  uSky: { value: null },
  uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowInfo: { value: new THREE.Vector4() },
  uVol: { value: null }, uVolMin: { value: new THREE.Vector3() }, uVolSize: { value: new THREE.Vector3(1, 1, 1) }, uVolOn: { value: 0 },
  uBoxMin: { value: v4(MAX_BOX) }, uBoxMax: { value: v4(MAX_BOX) }, uBoxN: { value: 0 },
  uTexA: { value: null }, uTexB: { value: null },
  uRes: { value: new THREE.Vector2(1, 1) },
  uFalcon: { value: new THREE.Vector3() },
};

// ---------------------------------------------------------------- GLSL
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler3D;
#define PI 3.14159265359
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec2 h21(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec3 h32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h11(i),h11(i+1.),f);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm2(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn3(p);p=p.yzx*2.03+vec3(3.1,1.7,5.3);a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 octE(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 e=n.xy;if(n.z<0.)e=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);return e;}
vec3 octD(vec2 e){vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));float t=max(-n.z,0.);n.x+=n.x>=0.?-t:t;n.y+=n.y>=0.?-t:t;return normalize(n);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// box-filtered pulse train: 1 inside [a,b] of each unit period
float pulseI(float x,float a,float b){float i=floor(x);return i*(b-a)+clamp(x-i-a,0.,b-a);}
float pulse(float x,float a,float b,float w){w=max(w,1e-4);return clamp((pulseI(x+.5*w,a,b)-pulseI(x-.5*w,a,b))/w,0.,1.);}
`;

// Sky lookup, sun visibility, irradiance volume, traced reflections, GGX. Needs COMMON.
export const LIGHT = /* glsl */`
uniform vec3 uCam,uSunDir,uSunCol,uVolMin,uVolSize,uFalcon; uniform float uVolOn,uTime,uFrame;
uniform sampler2D uSky; uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform vec4 uShadowInfo;
uniform sampler3D uVol;
uniform vec4 uBoxMin[${MAX_BOX}]; uniform vec4 uBoxMax[${MAX_BOX}]; uniform int uBoxN;
/* building i: BOXA = min corner + style (below .5 is glass), BOXB = max corner + seed. Use these, never the storage behind them. */
#define BOXA(i) uBoxMin[i]
#define BOXB(i) uBoxMax[i]
vec3 sky(vec3 d,float lod){vec2 uv=vec2(atan(d.x,-d.z)/(2.*PI)+.5,acos(clamp(d.y,-1.,1.))/PI);return textureLod(uSky,uv,lod).rgb;}
float sunVis1(vec3 p){
  vec3 s=(uShadowMat*vec4(p,1.)).xyz; if(any(lessThan(s,vec3(0)))||any(greaterThan(s,vec3(1))))return 1.;
  return step(s.z-uShadowInfo.z,textureLod(uShadowMap,s.xy,0.).r);}
float sunVis(vec3 p,vec3 n,float rnd){
  p+=n*.12;
  vec3 s=(uShadowMat*vec4(p,1.)).xyz; if(any(lessThan(s,vec3(0.002)))||any(greaterThan(s,vec3(.998))))return 1.;
  float a=rnd*6.2831; float blk=0.,nb=0.;
  for(int i=0;i<6;i++){float r=sqrt((float(i)+.5)/6.);float t=a+float(i)*2.39996;vec2 o=vec2(cos(t),sin(t))*r*uShadowInfo.xy*1.6;
    float d=textureLod(uShadowMap,s.xy+o,0.).r; if(d<s.z-uShadowInfo.z){blk+=d;nb+=1.;}}
  if(nb<.5)return 1.;
  float pen=clamp((s.z-blk/nb)*uShadowInfo.w*.0075,.05,2.2);
  float v=0.;
  for(int i=0;i<10;i++){float r=sqrt((float(i)+.5)/10.);float t=a+float(i)*2.39996;vec2 o=vec2(cos(t),sin(t))*r*uShadowInfo.xy*pen;
    v+=step(s.z-uShadowInfo.z,textureLod(uShadowMap,s.xy+o,0.).r);}
  return v/10.;}
// ambient cube irradiance volume, alpha = validity
vec4 volFetch(vec3 q,float f){return textureLod(uVol,vec3(q.xy,(clamp(q.z,.5/${'96.'},1.-.5/${'96.'})+f)/6.),0.);}
vec3 volIrr(vec3 p,vec3 n){
  vec3 q=(p-uVolMin)/uVolSize; vec3 e=max(abs(q-.5)-.5,0.)*uVolSize; float outd=length(e); q=clamp(q,.0,1.);
  vec3 n2=n*n; ivec3 ng=ivec3(lessThan(n,vec3(0)));
  vec4 a=volFetch(q,float(ng.x))*n2.x+volFetch(q,float(2+ng.y))*n2.y+volFetch(q,float(4+ng.z))*n2.z;
  vec3 v=a.rgb/max(a.a,.02)*1.55; v=mix(v,lum(v)*vec3(.70,1.,1.46),.34);
  // outside the baked region: open-sky estimate with a height based canyon falloff
  vec3 skyI=sky(normalize(n*.8+vec3(0,.55,0)),7.)*PI*mix(.18,1.,smoothstep(0.,260.,p.y))*(.5+.5*n.y*.6+.2);
  return mix(v,skyI,smoothstep(0.,40.,outd));}
vec3 ambient(vec3 p,vec3 n){return uVolOn>.5?volIrr(p+n*1.6,n):sky(normalize(n+vec3(0,.4,0)),7.)*PI*.5;}
// --- traced city reflections against the building massing
bool boxHit(vec3 ro,vec3 inv,int i,inout float tm){vec3 a=(BOXA(i).xyz-ro)*inv,b=(BOXB(i).xyz-ro)*inv;vec3 lo=min(a,b),hi=max(a,b);
  float n=max(max(lo.x,lo.y),lo.z),f=min(min(hi.x,hi.y),hi.z); if(n<f&&n>.02&&n<tm){tm=n;return true;}return false;}
int traceBoxes(vec3 ro,vec3 rd,inout float t){vec3 inv=1./(rd+vec3(equal(rd,vec3(0)))*1e-6);int id=-1;for(int i=0;i<uBoxN;i++){if(boxHit(ro,inv,i,t))id=i;}return id;}
vec3 boxNormal(vec3 p,int i){vec3 c=(BOXA(i).xyz+BOXB(i).xyz)*.5,h=(BOXB(i).xyz-BOXA(i).xyz)*.5;vec3 d=abs(p-c)/h;vec3 s=sign(p-c);
  return d.x>d.y&&d.x>d.z?vec3(s.x,0,0):d.y>d.z?vec3(0,s.y,0):vec3(0,0,s.z);}
// style<.5: glass tower, else masonry
vec3 proxyShade(vec3 p,vec3 n,vec3 rd,float style,float seed,float fw,bool useVol,vec3 second){
  vec3 irr=useVol?ambient(p,n):sky(normalize(n+vec3(0,.5,0)),7.)*1.4*smoothstep(-40.,300.,p.y);
  float sv=sunVis1(p+n*.6); vec3 sunE=uSunCol*max(dot(n,uSunDir),0.)*sv;
  if(n.y>.5){return vec3(.09,.085,.08)*(irr+sunE)/PI;}
  vec2 q=abs(n.x)>.5?p.zy:p.xy; vec2 per=style<.5?vec2(1.5,3.9):vec2(3.2,3.7);
  float gx=style<.5?pulse(q.x/per.x,.05,.95,fw/per.x):pulse(q.x/per.x,.22,.78,fw/per.x);
  float gy=style<.5?pulse(q.y/per.y,.06,.8,fw/per.y):pulse(q.y/per.y,.26,.84,fw/per.y);
  float g=gx*gy; vec2 id=floor(q/per); float r=h12(id+seed*91.); float lit=step(.52,r); 
  lit=mix(lit,.46,smoothstep(1.5,6.,fw));
  vec3 wc=mix(vec3(1.,.56,.24),vec3(1.,.8,.55),fract(r*17.))*(.35+.65*fract(r*7.3));
  vec3 alb=style<.5?vec3(.05,.06,.065):mix(vec3(.42,.36,.29),vec3(.3,.17,.12),step(.6,fract(seed*3.7)));
  float f=.06+.94*pow(1.-abs(dot(n,rd)),5.); if(style<.5)f=max(f,.22);
  return mix(alb*(irr+sunE)/PI,wc*lit*(style<.5?.34:.5)*(1.-f)+second*f,g);}
float hgS(float mu){const float g=.80;return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*mu,1.5));}
// sun-lit haze picked up along a reflected ray
vec3 rayHaze(vec3 p,vec3 rd,float t){float L=min(t,420.); return uSunCol*vec3(1.,.80,.58)*hgS(dot(rd,uSunDir))*(1.-exp(-L*.0011))*(.5*sunVis1(p+rd*L*.35)+.5*sunVis1(p+rd*L*.8));}
vec3 groundRefl(vec3 hp){vec3 irr=uVolOn>.5?ambient(hp+vec3(0,1.,0),vec3(0,1,0)):vec3(.3); return vec3(.05)*(irr+uSunCol*uSunDir.y*sunVis1(hp+vec3(0,.5,0)))/PI*1.6+vec3(.05,.022,.008)*step(abs(hp.x),14.);}
vec3 traceRefl(vec3 p,vec3 n,vec3 rd,float rough,float px,out float hitT){
  float t=1e5; int id=traceBoxes(p+n*.05,rd,t); hitT=t;
  float tg=rd.y<-1e-4?-p.y/rd.y:1e6;
  vec3 c;
  if(id>=0&&t<tg){vec3 hp=p+rd*t;vec3 hn=boxNormal(hp,id); float st=BOXA(id).w; vec3 rr=reflect(rd,hn),sec; 
    if(st<.5){ vec2 q=(abs(hn.x)>.5?hp.zy:hp.xy)/vec2(1.5,3.9); vec2 w=h22(floor(q)+BOXB(id).w*31.)-.5+(fract(q)-.5)*1.2; rr=normalize(rr+(abs(hn.x)>.5?vec3(0,w.y,w.x):vec3(w.x,w.y,0))*.018);
      float t2=1e5; int i2=traceBoxes(hp+hn*.08,rr,t2); float g2=rr.y<-1e-4?-hp.y/rr.y:1e6;
      if(i2>=0&&t2<g2){vec3 h2=hp+rr*t2,n2=boxNormal(h2,i2); vec3 a2=BOXA(i2).w<.5?vec3(.10,.115,.13):vec3(.36,.31,.25); sec=a2*(uVolOn>.5?ambient(h2,n2):vec3(.4))/PI+vec3(1.,.62,.32)*.035+(BOXA(i2).w<.5?(.16+.62*smoothstep(-.1,.9,-rr.z))*sky(normalize(vec3(-rr.x*.3,abs(rr.y)*.35+.05,rr.z)),4.)*smoothstep(-10.,190.,h2.y):vec3(0));}
      else if(g2<1e5)sec=groundRefl(hp+rr*g2); else sec=sky(rr,3.); sec+=rayHaze(hp,rr,min(t2,g2)); }
    else sec=sky(normalize(vec3(rr.x,abs(rr.y)+.02,rr.z)),4.)*mix(.3,1.,smoothstep(20.,260.,hp.y+rr.y*120.));
    c=proxyShade(hp,hn,rd,st,BOXB(id).w,max(t*(px+rough*rough*1.5),.02),uVolOn>.5,sec);
    vec3 fogc=sky(normalize(vec3(rd.x,.04,rd.z)),5.); c=mix(c,fogc,1.-exp(-t*.00045)); c+=rayHaze(p,rd,t);}
  else if(tg<1e5){hitT=tg; c=groundRefl(p+rd*tg)+rayHaze(p,rd,tg);}
  else c=sky(rd,max(rough*8.,0.));
  return c;}
float D_GGX(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d+1e-9);}
float V_SG(float nl,float nv,float a){float a2=a*a;return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);}
vec3 F_S(vec3 f0,float u){return f0+(1.-f0)*pow(1.-u,5.);}
vec3 envBRDF(vec3 f0,float r,float nv){const vec4 c0=vec4(-1,-.0275,-.572,.022),c1=vec4(1,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a+q.zw;return f0*ab.x+ab.y;}
vec3 sunSpec(vec3 n,vec3 v,vec3 f0,float rough,float nl){if(nl<=0.)return vec3(0);float a=max(rough*rough,.0016);vec3 h=normalize(v+uSunDir);
  // widen by the solar disc so mirror glints stay finite
  a=min(1.,a+.0050);
  return min(D_GGX(sat(dot(n,h)),a)*V_SG(nl,max(dot(n,v),1e-3),a),140.)*F_S(f0,sat(dot(v,h)))*nl*uSunCol;}
// warped window-shaped light patches thrown by sunlit curtain walls onto shaded facades
vec3 glassCaustics(vec3 p,vec3 n){
  if(abs(n.y)>.7||p.y<2.)return vec3(0);
  float side=n.x!=0.?sign(n.x):1.; vec3 L=normalize(vec3(side*.62,.32,-.42*sign(-n.z+.001)*(abs(n.z)>.5?-1.:1.)));
  float nl=max(dot(n,L),0.); vec2 q=(abs(n.x)>.5?p.zy:p.xy); 
  q+=vec2(vn2(q*.11),vn2(q*.09+9.))*3.4+vec2(vn2(q*.6+3.),vn2(q*.5+5.))*.5; q.x+=q.y*.32;
  vec2 g=q/vec2(3.4,5.2); vec2 id=floor(g),f=fract(g)-.5; float r=h12(id+7.);
  float zone=smoothstep(.56,.72,vn2(p.zy*vec2(.021,.013)+p.x*.02+4.7)); 
  vec2 b=smoothstep(vec2(.46,.44),vec2(.26,.3),abs(f)*(1.+.5*vn2(q*1.3)));
  float edge=1.+1.4*smoothstep(.2,.0,abs(abs(f.x)-.3)); 
  return uSunCol*vec3(.95,1.02,1.1)*nl*zone*b.x*b.y*step(.35,r)*(.3+.7*fract(r*9.))*edge*.30*smoothstep(6.,60.,p.y);}
`;

export const OUTS = /* glsl */`
/* velocity sits in slot 0 on purpose: ANGLE compiles for slot 0 alone at link time and for all four at the first draw, so slot 0 must be the cheap one */
layout(location=0) out vec4 oVel; layout(location=1) out vec4 oCol; layout(location=2) out vec4 oNrm; layout(location=3) out vec4 oFb;
in vec4 vCur; in vec4 vPrv;
vec2 velocity(){return (vCur.xy/vCur.w-vPrv.xy/vPrv.w)*.5;}
void emitG(vec3 c,vec3 n,float rough,float F,vec3 fb,float flag){oCol=vec4(min(c,vec3(6e3)),1);oNrm=vec4(octE(n),rough,F);oVel=vec4(velocity(),flag,1);oFb=vec4(min(fb,vec3(6e3)),1);}
`;

export const VCOMMON = /* glsl */`
uniform mat4 uVP,uPrevVP,uPV; uniform float uTime,uPrevTime; uniform vec3 uCam;
out vec4 vCur; out vec4 vPrv;
`; // uPV = jittered projection*view

export function mat(vs, fs, opts = {}) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: COMMON + VCOMMON + (opts.light ? '' : '') + vs,
    fragmentShader: COMMON + (opts.nolight ? '' : LIGHT) + (opts.noouts ? '' : OUTS) + fs,
    side: opts.side ?? THREE.FrontSide, defines: opts.defines || {},
    transparent: !!opts.transparent, depthWrite: opts.depthWrite ?? true, depthTest: opts.depthTest ?? true,
    blending: opts.blending ?? THREE.NoBlending,
  });
  m.uniforms = Object.assign({}, U, opts.uniforms || {});
  if (opts.name) m.name = opts.name;
  return m;
}

// ---------------------------------------------------------------- fullscreen helper
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsScene = new THREE.Scene(); const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsMesh = new THREE.Mesh(tri); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
export function pass(fs, uniforms = {}, opts = {}) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: opts.blending ?? THREE.NoBlending,
    vertexShader: `out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: COMMON + (opts.light ? LIGHT : '') + `in vec2 vUv;\n` + fs, defines: opts.defines || {},
  });
  m.uniforms = opts.light ? Object.assign({}, U, uniforms) : uniforms;
  if (opts.name) m.name = opts.name;
  return m;
}
export function draw(renderer, material, target, layer = 0) {
  fsMesh.material = material; renderer.setRenderTarget(target, layer); renderer.render(fsScene, fsCam);
}
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, Object.assign({
  type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: THREE.NoColorSpace }, o));

// seeded rng
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// the buildings that reflections, bounce light and sun tests can see: [{ min, max, style, seed }], nearest or most important first
export function setBoxes(list) { const n = Math.min(list.length, MAX_BOX); for (let i = 0; i < n; i++) { const b = list[i]; U.uBoxMin.value[i].set(b.min[0], b.min[1], b.min[2], b.style); U.uBoxMax.value[i].set(b.max[0], b.max[1], b.max[2], b.seed); } U.uBoxN.value = n; return list.slice(0, n); }
