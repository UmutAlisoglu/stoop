import * as THREE from 'three';
import { U, mat, clamp, setBoxes } from './engine/core.js';
import { buildSky } from './engine/sky.js';
import { buildTextures } from './city/textures.js';
import { buildCity } from './city/city.js';
import { cull, look, watch } from './engine/cull.js';
import { quality, setQuality, pickQuality } from './engine/quality.js';
import { Pace } from './engine/pace.js';
import { light, buildSunShadow, buildVolume, followLight } from './engine/light.js';
import { Post } from './engine/post.js';
import { buildStreet } from './street/street.js';
import { DUR, cameraPose, exposure, falconPose, flare } from './shot/timeline.js';

const Q = new URLSearchParams(location.search), CAPTURE = Q.has('capture');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE });
renderer.autoClear = false; renderer.info.autoReset = true; renderer.setPixelRatio(1); renderer.debug.checkShaderErrors = CAPTURE || Q.has('debug');
const gl = renderer.getContext(); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); pickQuality(gl, Q.get('q') || (CAPTURE ? 'ultra' : ''));
const scene = new THREE.Scene(), fx = new THREE.Scene(); scene.matrixAutoUpdate = false;
const cam = new THREE.PerspectiveCamera(60, 16 / 9, .22, 9000); const post = new Post(renderer);
const msg = document.getElementById('msg'), pg = document.getElementById('pg');
const bar = (label, k) => { if (msg.textContent !== label) msg.textContent = label; pg.style.width = (k * 100).toFixed(1) + '%'; }, breathe = () => new Promise((r) => (CAPTURE ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
const step = async (label, k, fn) => { bar(label, k); await breathe(); const t0 = performance.now(); const r = await fn(); if (CAPTURE) { gl.finish(); (window.__times = window.__times || []).push(label.split(' ')[0] + ' ' + (performance.now() - t0).toFixed(0)); } return r; };

// The game is what the address opens. ?film shows the opening shot as a film instead, and so do the capture tools unless they ask for ?game
const GAME = Q.has('game') || (!CAPTURE && !Q.has('film')), game = GAME ? import('./game/game.js') : null; if (GAME && !Q.has('stream') && navigator.deviceMemory < 6) Q.set('stream', ''); // little memory: load along the way
// who drives: the shot's timeline by default, the game replaces these
const view = { camera: cameraPose, exposure, fill: false }, cast = {};
const updaters = []; // (t, prevT) → pose every moving thing as a pure function of time
let volume;
async function init() {
  await step('Baking the sunset sky', .01, () => buildSky(renderer));
  await step('Weathering stone, copper and asphalt', .03, () => buildTextures(renderer));
  const city = await step('Raising the canyon', .05, () => { const c = buildCity(); scene.add(c.group); setBoxes(c.solids); return c; });
  const street = await step('Wetting the street', .1, () => { const s = buildStreet(renderer, city); scene.add(s.group); fx.add(s.fx); return s; }); updaters.push(() => { street.tdepth.value = post.depth; });
  // self-contained performers. Each is optional so one broken module never takes the shot down (?skip=falcon,birds,steam)
  const tdepth = street.tdepth, ctx = { renderer, city, street, tdepth, sources: city.steam.concat(street.steam) }, skip = (Q.get('skip') || '').split(',');
  for (const [name, load, fn] of [['falcon', () => import('./life/falcon.js'), 'buildFalcon'], ['birds', () => import('./life/birds.js'), 'buildBirds'], ['steam', () => import('./life/steam.js'), 'buildSteam']]) {
    if (skip.includes(name)) continue;
    try { const o = await step('Preparing the ' + name, .2, async () => (await load())[fn](ctx)); if (o.group) { o.group.traverse((m) => { if (m.isMesh) { m.userData.dynamic = true; m.frustumCulled = false; } }); scene.add(o.group); } if (o.fx) fx.add(o.fx); if (o.update) updaters.push((t, tp, c) => o.update(t, tp, c)); cast[name] = o; } catch (e) { console.error(name + ' failed: ' + (e.stack || e)); }
  }
  // sky dome with the sun disc
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat(`out vec3 vD; void main(){vD=position; vec4 c=uPV*vec4(position,0.); vCur=uVP*vec4(position,0.); vPrv=uPrevVP*vec4(position,0.); gl_Position=c.xyww; }`,
    `in vec3 vD; void main(){ vec3 d=normalize(vD); vec2 q=d.xz/(max(d.y,0.)+.16); vec3 wd=vec3(fbm2(q*46.)-.5,(fbm2(q*46.+31.)-.5)*.7,fbm2(q*46.+77.)-.5)+.45*vec3(vn2(q*430.)-.5,vn2(q*430.+9.)-.5,vn2(q*430.+5.)-.5); vec3 c=sky(normalize(d+wd*.0085*smoothstep(.0,.10,d.y)),0.); float a=acos(clamp(dot(d,uSunDir),-1.,1.)); float R=.0080; float s=smoothstep(R*1.04,R*.94,a); float mu=sqrt(max(0.,1.-a*a/(R*R))); c+=uSunCol*s*(260.+240.*mu); c+=uSunCol*(5.*exp(-a*95.)+.9*exp(-a*34.)+.10*exp(-a*9.)); emitG(c,vec3(0,1,0),1.,0.,vec3(0),0.); }`, { side: THREE.BackSide, name: 'dome' }));
  dome.frustumCulled = false; dome.userData.noCull = true; dome.renderOrder = 10; scene.add(dome);
  scene.updateMatrixWorld(true);
  const dyn = []; scene.traverse((o) => { if (o.userData.dynamic && o.visible) { o.visible = false; dyn.push(o); } });
  dome.visible = false; await step('Casting the low sun', .23, () => buildSunShadow(renderer, scene)); watch(scene); dome.visible = true; dyn.forEach((o) => (o.visible = true));
  volume = await step('Bouncing light through the street', .25, () => buildVolume(renderer, street.emit));
  window.__city = cast.city = city; window.__street = cast.street = street;
  if (GAME && !Q.has('stream')) { await step('Furnishing every block', .27, () => city.stream.loadAll(async (k) => { bar('Furnishing every block', .27 + .1 * k); await breathe(); })); await step('Filling the streets', .37, () => street.streets.loadAll(async (k) => { bar('Filling the streets', .37 + .05 * k); await breathe(); })); }
  updaters.push((t, tp, c) => followLight(c.position, !post.live, !post.still)); if (city.update) updaters.push((t, tp, c) => city.update(c.position, c));
}

// ------------------------------------------------ one sample of the shot at time t (velocity measured against tPrev)
let frame = 0; const v3 = new THREE.Vector3(), vp = new THREE.Matrix4();
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function setCam(t) { view.camera(t, cam); if (window.__cam) window.__cam(cam, t); cam.aspect = post.ow / post.oh; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
function sample(t, tPrev, jx, jy) {
  setCam(tPrev); U.uPrevVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); setCam(t); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uCam.value.copy(cam.position);
  { const i = (frame % 64) + 1; cam.projectionMatrix.elements[8] += ((jx ?? halton(i, 2)) - .5) * 2 / post.w; cam.projectionMatrix.elements[9] += ((jy ?? halton(i, 3)) - .5) * 2 / post.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  U.uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uTime.value = t; U.uPrevTime.value = tPrev; U.uFrame.value = frame % 64; frame++;
  look(cam); for (const f of updaters) f(t, tPrev, cam); post.scene(scene, fx.children.length ? fx : null, cam);
}
function sunScreen(out) { v3.copy(cam.position).addScaledVector(U.uSunDir.value, 4000); const p = v3.clone().project(cam); const front = v3.sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) > 0; out.set(p.x * .5 + .5, p.y * .5 + .5, 0); if (!front || Math.abs(p.x) > 1.25 || Math.abs(p.y) > 1.25) return out; out.z = sunOcc(cam.position); return out; }
function sunOcc(o) { if (view.sunOcc) return view.sunOcc(o); const d = U.uSunDir.value; let v = 1; for (const b of window.__city.boxes) { let a = -1e9, e = 1e9; for (const k of [0, 1, 2]) { const c = o.getComponent(k), i = 1 / d.getComponent(k); let p = (b.min[k] - c) * i, q = (b.max[k] - c) * i; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); e = Math.min(e, q); } if (a < e && e > 0) v = 0; } return v; }
const sunS = new THREE.Vector3(); let sunSm = 0;
const SHUTTER = 1 / 90; // seconds the virtual shutter stays open

// offline quality: true sub-frame accumulation across the shutter
// The pixel offsets use the R2 sequence: a base-2 one alternates left and right, locks onto the motion and leaves stepped ghosts.
// Each sub-frame is smeared over several time steps, so neighbours overlap into an even streak with soft shutter edges.
function still(t, n) { post.live = false; post.still = true; post.size(1); let tex; for (let i = 0; i < n; i++) { const a = t + ((i + .5) / n - .5) * SHUTTER; sample(a, a - SHUTTER / n, (.5 + i * .7548776662) % 1, (.5 + i * .5698402910) % 1); post.blur(post.C.textures[0], n > 3 ? Math.min(6, Math.max(2, n / 3)) : 1, post.B); tex = post.accumulate(post.B.texture, 1 / n, i === 0); } setCam(t); let occ = 0; for (let k = -3; k <= 3; k++) { view.camera(t + k * .02, cam); occ += sunOcc(cam.position) / 7; } setCam(t); sunScreen(sunS); sunS.z = sunS.z || occ > 0 ? occ : 0; const p = sunS; if (Math.abs(p.x - .5) > .75 || Math.abs(p.y - .5) > .75) p.z = 0; post.final(tex, view.exposure(t), sunS, t); }

// realtime quality: one sample per displayed frame, temporal AA, velocity-buffer motion blur
function live(t, tPrev) { if (!CAPTURE) pace.begin(); post.live = !post.reset; post.still = false; post.size(); sample(t, tPrev); const h = post.taa(); post.blur(h, SHUTTER / Math.max(t - tPrev, 1e-3), post.B); sunScreen(sunS); sunSm += (sunS.z - sunSm) * .25; sunS.z = sunSm; post.final(post.B.texture, view.exposure(t), sunS, t); if (!CAPTURE) pace.end(); }

let dyn = 1; // factor on the render size, moved by pace so that the picture is as sharp as the graphics card can hold
const pace = new Pace(gl, { get: () => dyn, set: (k) => { dyn = post.dyn = k; }, top: () => 1 / quality.scale });
function resize() { let w, h; if (CAPTURE) { w = +Q.get('w') || 1920; h = +Q.get('h') || 1080; } else { const W = innerWidth, H = innerHeight; let cw = W, ch = Math.round(W * 9 / 16); if (ch > H) { ch = H; cw = Math.round(H * 16 / 9); } if (view.fill) { cw = W; ch = H; } const s = clamp((+Q.get('scale') || Math.min(devicePixelRatio, 1.5)), .3, 3); w = Math.round(cw * s); h = Math.round(ch * s); const cap = Math.min(1, 2560 / w); w = Math.round(w * cap); h = Math.round(h * cap); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; } renderer.setSize(w, h, false); post.dyn = dyn; post.resize(w, h); }

init().then(async () => {
  resize(); await precompile(); const info = gl.getExtension('WEBGL_debug_renderer_info'); window.__info = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  window.__shot = { frame(t, n, type, q) { view.before?.(t); frame = Math.round(t * 960) % 64; still(t, n); return canvas.toDataURL(type, q); }, live(t, type, q) { post.reset = true; for (let i = 14; i >= 0; i--) live(t - i / 60, t - (i + 1) / 60); return canvas.toDataURL(type, q); },
    bench(t, n = 30) { const px = new Uint8Array(4); const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); live(t, t - 1 / 60); sync(); const a = performance.now(); for (let i = 0; i < n; i++) live(t + i / 600, t + i / 600 - 1 / 60); renderer.setRenderTarget(null); sync(); return +((performance.now() - a) / n).toFixed(2); },
    stats: () => ({ calls: post.calls, tris: post.tris, boxes: U.uBoxN.value }), post, U, scene, renderer, cam, light, cull, quality, setQuality, pace, step(t, tPrev, cut) { if (cut) post.reset = true; live(t, tPrev); } };
  await warm(); await rehearse(); const w0 = performance.now(); live(0, -1 / 60); post.reset = true; still(0, 1); gl.finish(); if (CAPTURE) window.__times.push('first ' + (performance.now() - w0).toFixed(0));
  if (GAME) { bar('Ready', 1); const { startGame } = await game; window.__game = startGame({ Q, CAPTURE, canvas, renderer, gl, scene, fx, cam, post, view, cast, live, still, resize, pace }); } else if (!CAPTURE) player(); document.getElementById('load').style.opacity = 0; window.__ready = true;
}).catch((e) => { console.error(e); window.__fail = String(e.stack || e); msg.textContent = 'This scene needs WebGL 2 with float render targets. ' + e.message; });

// compile every program up front and in parallel, instead of one by one on the first frame
async function precompile() {
  const w0 = performance.now(); setCam(0); bar('Compiling shaders', .42); const quad = new THREE.PlaneGeometry(2, 2), ps = new THREE.Scene(); for (const k in post.m) if (k !== 'fin') ps.add(new THREE.Mesh(quad, post.m[k]));
  const jobs = []; renderer.setRenderTarget(post.P); jobs.push(renderer.compileAsync(scene, cam)); renderer.setRenderTarget(post.C); jobs.push(renderer.compileAsync(fx, cam)); renderer.setRenderTarget(post.S); jobs.push(renderer.compileAsync(ps, cam)); renderer.setRenderTarget(null); let busy = true; const all = Promise.all(jobs).finally(() => (busy = false)); while (busy) { const P = renderer.info.programs; let n = 0; for (const p of P) if (p.isReady()) n++; bar('Compiling shaders', .42 + .28 * n / P.length); await Promise.race([all, new Promise((r) => setTimeout(r, 60))]); } await all;
  if (CAPTURE) window.__times.push('compile ' + (performance.now() - w0).toFixed(0));
}
// D3D builds the real pixel shader at the first draw, not at link time. Draw every material once behind the
// loading bar, so that nothing stalls halfway down the canyon when a new surface comes into view.
async function warm() {
  const w0 = performance.now(), all = [], todo = new Map(); setCam(0); for (const f of updaters) f(0, 0, cam); scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate = fx.matrixWorldAutoUpdate = false; // the traffic re-culls itself on every matrix update
  for (const s of [scene, fx]) s.traverse((o) => { if (o === s) return; all.push([o, o.visible]); if (o.isMesh) { const k = o.material.uuid + !!o.isInstancedMesh; if (!todo.has(k)) todo.set(k, [s, o]); } o.visible = !o.isMesh; });
  const drawn = () => new Promise((ok) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const poll = () => (gl.isContextLost() || gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED ? (gl.deleteSync(f), ok()) : setTimeout(poll, 4)); setTimeout(poll, 0); });
  let i = 0; for (const [s, o] of todo.values()) {
    bar('Compiling shaders', .7 + .25 * ++i / todo.size); const g = o.geometry, fc = o.frustumCulled, n = o.count, gn = g.instanceCount;
    o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !n) o.count = 1; if (gn === 0) g.instanceCount = 1;
    renderer.setRenderTarget(s === fx ? post.C : post.P); const t0 = performance.now(); renderer.render(s, cam); await drawn(); (window.__slow = window.__slow || []).push([(o.material.name || o.material.type) + '/' + o.name, performance.now() - t0]);
    o.visible = false; o.frustumCulled = fc; if (o.isInstancedMesh) o.count = n; if (gn === 0) g.instanceCount = gn;
  }
  for (const [o, v] of all) o.visible = v; scene.matrixWorldAutoUpdate = fx.matrixWorldAutoUpdate = true; renderer.setRenderTarget(null); if (CAPTURE) window.__times.push('warm ' + (performance.now() - w0).toFixed(0));
}
// a flight in leaps behind the loading bar: every buffer grows to the size it needs, and all of it lies on the graphics card before take-off
async function rehearse() {
  if (!GAME || Q.has('stream')) return; const w0 = performance.now(), keep = view.camera; let k = 0;
  const SPOTS = [[0, 14, -60, 0, -1], [0, 14, -900, 0, 1], [208, 20, -1300, 0, -1], [-416, 60, -700, 0, 1], [-300, 40, 0, -1, 0], [60, 60, -1200, 1, 0], [0, 120, -300, 0, -1], [416, 170, -1160, -1, 0], [-1144, 60, -1300, 0, -1], [208, 420, -1300, 0, 1, -.7], [0, 300, -700, .1, .1, -1], [0, 540, -760, 0, -1, -.4], [0, 40, -2600, 0, 1], [-900, 220, -1920, 1, 0, -.2], [800, 90, -2400, 0, -1], [0, 640, -200, 0, -1, -.6]];
  for (const [x, y, z, dx, dz, dy = -.1] of SPOTS) { view.camera = (t, c) => { c.position.set(x, y, z); c.fov = 66; c.up.set(0, 1, 0); c.lookAt(x + dx, y + dy, z + dz); return c; }; bar('Test flight', .95 + .05 * ++k / SPOTS.length); post.reset = true; live(1e-3 * k, 1e-3 * k - 1 / 60); gl.finish(); await breathe(); }
  view.camera = keep; post.reset = true; pace.clear(); if (CAPTURE) window.__times.push('rehearse ' + (performance.now() - w0).toFixed(0));
}
// ------------------------------------------------ realtime player
function player() {
  let t = +Q.get('t') || 0, playing = !Q.has('paused'), last = performance.now(), tPrev = t, dirty = true; const play = document.getElementById('play'), seek = document.getElementById('seek'), tc = document.getElementById('tc'); let hide; const ui = () => { document.body.classList.add('ui'); clearTimeout(hide); hide = setTimeout(() => playing && document.body.classList.remove('ui'), 1800); };
  const setPlay = (p) => { playing = p; play.textContent = p ? 'Pause' : 'Play'; dirty = true; post.reset = true; ui(); }; play.onclick = () => setPlay(!playing); seek.oninput = () => { t = +seek.value; setPlay(false); }; addEventListener('pointermove', ui); addEventListener('resize', () => { resize(); dirty = true; });
  addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target !== play) { e.preventDefault(); setPlay(!playing); } if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { e.preventDefault(); t = clamp(t + (e.code === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? .5 : 1 / 60), 0, DUR); setPlay(false); } if (e.code === 'KeyR') { t = 0; setPlay(true); } });
  const adapt = (dt) => { if (!Q.has('scale')) pace.step(dt); };
  if (/Intel|UHD|Iris|Radeon\(TM\) Graphics|SwiftShader|Basic Render/i.test(window.__info)) { const n = document.getElementById('note'); n.textContent = 'Running on integrated graphics. For full speed, start it with: npm start'; n.style.opacity = 1; setTimeout(() => (n.style.opacity = 0), 9000); }
  const loop = (now) => { requestAnimationFrame(loop); const raw = (now - last) / 1000, dt = Math.min(.12, raw); last = now; if (playing && !document.hidden) adapt(raw); if (playing) { tPrev = t; t += dt; if (t >= DUR) { t = 0; tPrev = 0; post.reset = true; } live(t, tPrev); } else if (dirty) { still(t, 16); dirty = false; } seek.value = t; tc.textContent = t.toFixed(2) + ' / 16.00'; };
  requestAnimationFrame(loop);
}
