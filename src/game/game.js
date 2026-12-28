// The game: the opening shot plays, and at any moment the player can take the bird over from it. ?game in the address opens this.
import * as THREE from 'three';
import { U, clamp, smooth, lerp } from '../engine/core.js';
import { cameraPose, exposure as shotExposure, falconPose, flare as shotFlare, bodyRoll } from '../shot/timeline.js';
import { title } from './title.js'; import { quality, setQuality } from '../engine/quality.js'; import { World } from './world.js'; import { Flight, findPerch } from './flight.js'; import { Chase } from './camera.js'; import { Input } from './input.js'; import { Iris, LOCAL } from './exposure.js'; import { Hud } from '../ui/hud.js'; import { Sound } from '../audio/audio.js';
const HANDOVER = 12.6, LIMIT = { x: 2550, z0: -4700, z1: 520, y: 690 };
const TIPS = [['steer', 'Move the <kbd>mouse</kbd> to steer', (g) => g.steered > 1.2], ['flap', 'Hold <kbd>W</kbd> to flap and climb', (g) => g.F.S.p.y > 90], ['tuck', 'Hold <kbd>Space</kbd> to fold your wings and dive', (g) => g.F.S.v > 45 && g.F.S.tuck > .8], ['flare', 'Hold <kbd>S</kbd> to brake and turn tightly', (g) => g.F.S.flare > .9], ['roll', 'Tap <kbd>A</kbd> or <kbd>D</kbd> to roll aside', (g) => g.F.rollS !== 0], ['land', 'Brake just above a roof to land on it', (g) => g.F.sitting]];

export function startGame({ Q, CAPTURE, canvas, renderer, cam, post, view, cast, live, still, resize, pace }) {
  const world = new World(cast.city.solids, cast.city.props), F = new Flight(world), C = new Chase(world), IN = new Input(canvas), iris = new Iris(renderer, post), hud = CAPTURE ? null : new Hud(), snd = new Sound(), S = F.S, bird = cast.falcon?.live, flock = cast.birds?.live;
  const g = { F, C, IN, flock, bird, iris, world, snd, mode: CAPTURE ? 'shot' : 'title', t: 0, steered: 0, best: 0, caught: 0, tip: 0, blend: 0, script: null, S, take, fly, crash: 0 };
  const pose = () => ({ t: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60 }); let A = pose(), B = pose(); const from = new THREE.PerspectiveCamera(), v3 = new THREE.Vector3(), prevAim = new THREE.Vector3();
  // the camera between two displayed frames: the renderer asks for moments inside the shutter time
  if (Q.has('loc')) { const [k, m, e] = Q.get('loc').split(',').map(Number); Object.assign(LOCAL, { k, max: m, edge: e }); }
  view.fill = true; view.camera = (t, c) => { if (g.mode === 'shot') return cameraPose(t, c); const k = B.t > A.t ? Math.min(1.5, Math.max(-.5, (t - A.t) / (B.t - A.t))) : 1; c.position.lerpVectors(A.p, B.p, k); c.quaternion.slerpQuaternions(A.q, B.q, clamp(k)); c.fov = lerp(A.fov, B.fov, k); return c; };
  view.exposure = (t) => { const film = g.mode === 'shot'; iris.local(film ? 0 : 1 - g.blend); return film ? shotExposure(t) : iris.v; }; view.sunOcc = (o) => (world.ray(o, U.uSunDir.value, 6000) === Infinity ? 1 : 0);

  // hand the bird over from the shot at time t, keeping place, speed, wings and bank
  function take(t) { const P = falconPose(t), fl = shotFlare(t); F.launch(P.p, P.F.f, P.speed); S.tuck = 1 - smooth(0, .3, fl); S.flare = 0; S.bank = bodyRoll(t); F.pose(0, 0, 9.81); C.reset(F); cameraPose(t, from); C.dir.set(0, 0, -1).applyQuaternion(from.quaternion); iris.v = iris.want = shotExposure(t); g.t = t; g.blend = 1; g.mode = 'fly'; for (const q of [A, B]) { q.t = t; q.p.copy(from.position); q.q.copy(from.quaternion); q.fov = from.fov; } if (bird) { bird.on = true; bird.reset(S, t); } if (flock) { flock.on = true; flock.reset(world); } }
  function place(fn) { fn(); C.reset(F); C.step(1, g.t, F, false); for (const q of [A, B]) { q.t = g.t; q.p.copy(C.p); q.q.copy(C.q); q.fov = C.fov; } bird?.reset(S, g.t); post.reset = true; }
  function react() { for (const e of F.events.splice(0)) { if (e.type === 'graze') { C.hit(e.k); snd.hit(e.k * .7); } else if (e.type === 'crash') { C.hit(1.3); snd.hit(1); g.crash = 1e-3; } else if (e.type === 'roll') snd.whoosh(.8); else if (e.type === 'off') snd.whoosh(.6); else if (e.type === 'land') hud?.say('Landed', 1.4); } }
  // the edge of the world turns you round gently
  function bounds(dt) { const p = S.p, k = 1 - Math.exp(-2.2 * dt); let out = false; if (Math.abs(p.x) > LIMIT.x) { out = true; F.aim.x += (-Math.sign(p.x) - F.aim.x) * k; } if (p.z < LIMIT.z0) { out = true; F.aim.z += (1 - F.aim.z) * k; } if (p.z > LIMIT.z1) { out = true; F.aim.z += (-1 - F.aim.z) * k; } if (p.y > LIMIT.y) F.aim.y = Math.min(F.aim.y, .02 - (p.y - LIMIT.y) * .01); F.aim.normalize(); if (out && !g.out) hud?.say('The city ends here'); g.out = out; }

  function fly(dt) {
    g.t += dt; const t = g.t; world.sync(); prevAim.copy(F.aim); const cmd = g.script ? g.script(t, F, dt) : IN.read(dt, F.aim); g.steered += prevAim.distanceTo(F.aim); bounds(dt); F.step(dt, cmd); react(); C.step(dt, t, F, cmd.back); const q = A; A = B; B = q; q.t = t; q.p.copy(C.p); q.q.copy(C.q); q.fov = C.fov;
    if (g.blend > 0) { g.blend = Math.max(0, g.blend - dt / 1.1); cameraPose(t, from); const k = smooth(0, 1, g.blend); q.p.lerp(from.position, k); q.q.slerp(from.quaternion, k); q.fov = lerp(q.fov, from.fov, k); }
    bird?.step(t, dt, S); flock?.step(t, dt, S, world); if (flock && !F.sitting && !F.down) { const n = flock.strike(S.p, .8, S.vel); if (n) { g.caught += n; C.hit(.55); snd.hit(.45); hud?.say(g.caught === 1 ? 'First catch' : `${g.caught} caught`, 1.8); } } if (!bird) U.uFalcon.value.copy(S.p); iris.step(dt); snd.update(dt, S, F.wall, false, bird?.beat); if (S.v > g.best) g.best = S.v;
    if (g.crash) { g.crash += dt; hud?.black(smooth(.45, .95, g.crash)); if (g.crash > 1.15) { g.crash = 0; const w = findPerch(world, S.p); place(() => { if (w) F.sit(w.p, w.dir); else F.launch(v3.set(0, 120, -300), prevAim.set(0, 0, -1), 20); }); g.fade = 1; g.hold = 8; } }
  }
  // the start screen: the same world and the same bird, flown by title.js and seen by its own camera
  function soar(dt) { g.t += dt; const t = g.t; world.sync(); F.step(dt, title.script(t, F)); F.events.length = 0; const q = A; A = B; B = q; q.t = t; title.camera(t, S, q, cam.aspect); bird?.step(t, dt, S); flock?.step(t, dt, S, world); if (!bird) U.uFalcon.value.copy(S.p); iris.step(dt); }
  g.title = (t0 = 33) => { g.mode = 'title'; g.blend = 0; if (bird) bird.on = true; if (flock) { flock.on = true; flock.reset(world); } title.start(F); g.t = 20; while (g.t < t0) { g.t += 1 / 60; F.step(1 / 60, title.script(g.t, F)); } /* already part of the way round, where public/title.jpg was taken */ F.events.length = 0; g.t = t0; F.pose(0, 0, 9.81); bird?.reset(S, t0); iris.v = iris.want = .6; for (const q of [A, B]) { q.t = t0; title.camera(t0, S, q, cam.aspect); } post.reset = true; };
  // from the start screen into the opening shot
  g.open = () => { g.mode = 'shot'; g.t = 0; g.hold = 8; if (bird) bird.on = false; if (flock) flock.on = false; post.reset = true; };
  if (CAPTURE && Q.has('title')) { g.title(); view.before = (t) => { while (g.t < t + 1 / 180) soar(1 / 60); }; return g; }
  // tools drive the game without a player: script(t, flight, dt) returns the command, frames are asked for one after another
  g.play = (script, t0 = HANDOVER, init) => { take(t0); g.script = script; if (init) { g.blend = 0; place(() => init(F)); } view.before = (t) => { while (g.t < t + 1 / 180) fly(1 / 60); }; return t0; };
  if (CAPTURE) return g;

  // ------------------------------------------------ player
  snd.prepare(); let last = performance.now(), dirty = 1; const run = () => g.mode === 'shot' || g.mode === 'fly'; resize();
  // 'title' leads into the opening shot through black, 'pause' back to where it was held
  const go = async () => { if (g.leave) return; hud.open(false); IN.edge.clear(); snd.start(); const lock = IN.lock(); if (g.mode === 'title') { g.leave = 1e-3; await lock; return; } await lock; g.mode = g.held || 'shot'; g.held = null; last = performance.now(); post.reset = true; pace.clear(); hud.show(g.mode === 'fly'); };
  const stop = () => { if (!run()) return; g.held = g.mode; g.mode = 'pause'; hud.show(false); hud.open(true, true); dirty = 1; snd.update(0, S, 99, true); };
  hud.$('go').onclick = go; hud.$('again').onclick = () => { hud.black(1); g.fade = 1; g.crash = 0; g.open(); g.mode = 'pause'; g.held = 'shot'; go(); };
  g.title(); hud.open(true, false); IN.onlock = (on) => { if (!on) stop(); }; document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }); addEventListener('resize', () => { resize(); dirty = 1; }); addEventListener('keydown', (e) => { if (e.code === 'Escape') stop(); if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey) hud.fullscreen(); });
  const store = (k, d) => { try { return localStorage.getItem('stoop.' + k) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('stoop.' + k, v); } catch {} }; { const s = hud.$('sens'), v = hud.$('vol'), i = hud.$('inv'); const h = hud.$('shake'); h.value = store('shake', matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1); s.value = store('sens', 1); v.value = store('vol', .8); i.checked = store('inv', '0') === '1'; const ap = () => { IN.sens = +s.value; C.shake = +h.value; save('shake', h.value); snd.vol = +v.value; IN.invert = i.checked; save('sens', s.value); save('vol', v.value); save('inv', i.checked ? '1' : '0'); }; s.oninput = v.oninput = h.oninput = i.onchange = ap; ap(); }
  { const q = hud.$('qual'), was = quality.level === 'low', say = () => hud.note((q.value === 'low') !== was && q.value ? 'Reload the page to finish the change.' : ''); q.value = store('qual', ''); q.onchange = () => { save('qual', q.value); if (q.value) setQuality(q.value); pace.auto = !q.value; pace.clear(); dirty = 1; say(); }; pace.auto = !q.value && !Q.has('q'); }
  const adapt = (dt) => { if (!Q.has('scale')) pace.step(dt); };
  let speedRun = 0; const loop = (now) => { requestAnimationFrame(loop); if (!pace.tick(now)) return; const raw = (now - last) / 1000, dt = Math.min(.05, Math.max(raw, 1e-3)); last = now;
    if (IN.took('Pause')) { if (run()) return void (document.exitPointerLock?.(), stop()); }
    if (g.fade > 0) { if (g.hold > 0) g.hold--; else g.fade = Math.max(0, g.fade - dt / .7); hud.black(g.fade); } /* hold: frames that stay black while the light of the new place is worked out */
    if (g.mode === 'title' || g.mode === 'pause') { const pads = navigator.getGamepads?.() || [], b = pads.find((p) => p && p.mapping === 'standard'); if (b) hud.gamepad(true); const on = !!b && (b.buttons[0].pressed || b.buttons[9].pressed); if (on && !g.pad) go(); g.pad = on; }
    if (g.mode === 'title') { adapt(raw); soar(dt); live(g.t, g.t - dt); if (g.leave) { g.leave += dt; hud.black(smooth(0, .38, g.leave)); if (g.leave > .42) { g.leave = 0; g.fade = 1; g.open(); IN.edge.clear(); pace.clear(); if (!IN.locked && !IN.free) stop(); } } return; }
    if (g.mode === 'shot') { if (g.hold > 0) { live(g.t, g.t - 1 / 60); return; } g.t += dt; const skip = IN.edge.size > 0 && g.t > .5; IN.edge.clear(); hud.tip('Press any key to take over'); if (skip || g.t >= HANDOVER) { hud.tip(''); take(g.t); hud.show(true); hud.say('You have the wings', 2); live(g.t, g.t - dt); return; } adapt(raw); live(g.t, g.t - dt); return; }
    if (g.mode === 'fly') { adapt(raw); fly(dt); live(g.t, g.t - dt);
      v3.copy(S.p).addScaledVector(F.aim, 120).project(cam); const w = canvas.clientWidth, h = canvas.clientHeight; hud.update(dt, S, (v3.x * .5 + .5) * w, (.5 - v3.y * .5) * h, v3.z < 1 && !S.stun && !IN.cmd.back && !g.crash && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1);
      if (g.tip < TIPS.length && !g.crash) { const T = TIPS[g.tip]; g.tipT = (g.tipT || 0) + dt; hud.tip(g.tipT > .6 ? T[1] : ''); if (T[2](g) && g.tipT > 1.2) { g.tip++; g.tipT = 0; hud.tip(''); } } else hud.tip('');
      if (S.tuck > .7 && S.v > 60) speedRun = Math.max(speedRun, S.v); else if (speedRun && S.v < speedRun - 6) { if (!F.down) hud.say(`Stoop: ${Math.round(speedRun * 3.6)} km/h`); speedRun = 0; } return; }
    if (dirty) { still(g.t, 12); dirty = 0; } };
  requestAnimationFrame(loop); return g;
}
