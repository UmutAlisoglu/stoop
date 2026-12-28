import * as THREE from 'three';
import { U, mat, COMMON, clamp, smooth, lerp } from '../engine/core.js';
import { falconPose, flare as flareAt, bodyRoll, noise } from '../shot/timeline.js';
import { buildFeatherTex } from './falcon-tex.js';
import { layBody, laySolids, D2R } from './falcon-body.js';
import { layWings, poseWings } from './falcon-wing.js';
import { buildLive, record, unpack, P as LP } from './falcon-live.js';
import { FEATHER_VS, FEATHER_FS, SOLID_VS, SOLID_FS, SHADOW_FS } from './falcon-shade.js';

// ------------------------------------------------ the shot's performance: a pure function of time. The game uses falcon-live.js instead; both fill the same control record
let tPeak = 11.35; { let m = -1; for (let t = 6; t < 16; t += .01) { const f = flareAt(t); if (f > m) { m = f; tPeak = t; } } }
const yawQ = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ORG = new THREE.Vector3();
const bump = (a, b, c, d, t) => smooth(a, b, t) * (1 - smooth(c, d, t));
export function control(t) {
  const P = falconPose(t); if (t < 1.4) P.head.multiply(yawQ.setFromAxisAngle(UP, -.62 * (1 - smooth(.30, 1.3, t)))); /* one eye on the street before it commits */ const f = P.flare, after = t > tPeak; const n = (fr, s) => noise(t * fr, s);
  const o = after ? 1 : t < 5 ? f * .86 : f, g = after ? 1 - smooth(.68, .96, f) : 0, brake = after ? 1 - g : smooth(.35, 1, f); // opening, settled glide, braking load
  const tuck = 1 - smooth(.0, .30, o); const steer = clamp((bodyRoll(t + .07) - bodyRoll(t - .07)) / .14 * .5, -1, 1); // roll rate: the wing on the outside opens a touch
  // a few deep recovery strokes after the pull-out, then short bursts between glides
  const env = (after ? 1 : 0) * (.55 * bump(tPeak + .25, tPeak + .55, 13.15, 13.7, t) + .85 * bump(12.3, 12.5, 13.1, 13.6, t) * .6 + .75 * bump(14.35, 14.7, 15.6, 16.4, t)), w = 2 * Math.PI * 4.1, ph = w * (t - tPeak - .02);
  const beat = (lag) => Math.cos(ph - lag) * env, vel = (lag) => Math.sin(ph - lag) * env; // vel>0 on the downstroke
  const wing = (sd) => { const s = sd > 0 ? 0 : 7; const live = lerp(.012, .0, smooth(0, .3, o)) * (1 + 1.6 * Math.abs(steer)); const oo = clamp(o + (1 - smooth(.1, .5, o)) * (live * (1.2 + n(2.6, 31 + s) + .6 * n(6.3, 33 + s)) + .035 * Math.max(0, -steer * sd)), 0, 1);
    const tr = (n(1.6, 41 + s) * .05 + n(4.1, 43 + s) * .025) * smooth(.3, .8, o); const b0 = tr - steer * sd * .10 * g;
    return { tip: t < 5, o: oo, k: smooth(.0, .42, oo), g, fold2: .16 * Math.max(0, -vel(.5)) * 1.4, b1: b0 + .40 * beat(0) + .02 * g, b2: b0 + .48 * beat(.35) + .0, b3: b0 + .62 * beat(.85) - .03 * g, load: smooth(.25, .9, o) * lerp(.95, .42, g) + .75 * vel(.75) + .10 * n(7, 51 + s) * smooth(.3, .8, o), alula: smooth(.55, .95, o) * lerp(1, .08, g) }; };
  const tw = P.speed / 88; const tips = (sd, q) => { const s = sd > 0 ? 0 : 5; const a = .20 + .75 * n(2.3, 61 + s) * .35 + .22 * n(7.1, 63 + s) + .10 * n(13, 70 + q + s) - steer * sd * .30; return [a * tw * (.6 + .03 * q), (.12 * n(3.1, 65 + s) + .10 * n(11, 90 + q + s)) * tw]; };
  const sp = lerp(.026 + .010 * n(2.1, 81) + .03 * Math.abs(steer), 1.02, smooth(.12, 1, o)); const spread = lerp(sp, .34 + .05 * n(1.3, 82) + .10 * Math.abs(n(.9, 83)), g);
  const tail = { spread, pitch: lerp(.52 * smooth(.3, 1, o), .06 + .05 * n(1.7, 84), g) + .02 * n(5.1, 85) * tw, twist: .10 * n(1.4, 86) + .16 * steer + .02 * n(8, 87), bend: .9 * brake * o + .12 * n(6, 88), droop: .16 * smooth(.2, 1, spread), trim: (sd, i) => .006 * n(9, 100 + i + sd * 7) * (1 + 2 * o) };
  const legs = brake * smooth(.4, 1, o); return { P, t, fill: 1 + 3.6 * bump(7.4, 8.3, 9.9, 11.0, t) + .7 * smooth(9.8, 11.2, t) + .5 * smooth(12, 13, t) + 1.1 * (1 - smooth(.4, 1.5, t)), glow: smooth(7.4, 8.4, t), back: 0, neck: smooth(.02, .4, o) * (t < 5 ? 1 : .35 * (1 - g)), ankle: [lerp(1.35, 1.9, legs), lerp(-2.55, -4.9, legs), lerp(6.6, 3.2, legs)], o, g, tuck, brake, legs, wind: (P.speed / 88) ** 2 * lerp(1, 1.25, brake * o) + .12, R: wing(1), L: wing(-1), tips, tail };
}

export function buildFalcon({ renderer }) {
  const group = new THREE.Group(), feath = buildFeatherTex(renderer); const scn = new THREE.Scene(), dcam = new THREE.Camera(); scn.matrixAutoUpdate = false;
  const SM = 1536, HALF = .68, DEP = 1.6; const srt = new THREE.WebGLRenderTarget(SM, SM, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); srt.depthTexture = new THREE.DepthTexture(SM, SM, THREE.UnsignedIntType); srt.depthTexture.minFilter = srt.depthTexture.magFilter = THREE.NearestFilter;
  const u = { uBody: { value: new THREE.Matrix4() }, uBodyP: { value: new THREE.Matrix4() }, uHead: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeadP: { value: new THREE.Vector4(0, 0, 0, 1) }, uWind: { value: new THREE.Vector2(1, 1) }, uTuck: { value: 1 }, uTailP: { value: new THREE.Vector2() }, uNeck: { value: new THREE.Vector2() }, uTuckF: { value: 1 }, uFill: { value: 1 }, uGlow: { value: 0 }, uSunVP: { value: new THREE.Matrix4() }, uFeath: { value: feath },
    uSelf: { value: srt.depthTexture }, uSelfM: { value: new THREE.Matrix4() }, uSelfI: { value: new THREE.Vector4(1 / (2 * HALF), 1 / DEP, 0, 0) }, uFootR: { value: new THREE.Matrix4() }, uFootL: { value: new THREE.Matrix4() }, uFootRP: { value: new THREE.Matrix4() }, uFootLP: { value: new THREE.Matrix4() }, uCurl: { value: new THREE.Vector4(1, 1, 1, 1) }, uOff: { value: new THREE.Vector3() }, uOffP: { value: new THREE.Vector3() }, uBack: { value: 0 }, uCull: { value: -2 } };
  // --- feather cards
  const card = (nx, ny) => { const p = [], i = []; for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) p.push(x / nx * 2 - 1, Math.pow(y / ny, .9), 0); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = y * (nx + 1) + x; i.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } return [new THREE.BufferAttribute(new Float32Array(p), 3), i]; };
  const dtex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  const cards = (F, nx, ny, tex, dyn) => { const g = new THREE.InstancedBufferGeometry(), [pos, idx] = card(nx, ny); g.setAttribute('position', pos); g.setIndex(idx); g.instanceCount = F.n; for (const [k, a] of [['aA', F.A], ['aB', F.B], ['aC', F.C], ['aD', F.D]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    const un = { ...u, uPose: { value: tex } }, defines = dyn ? { DYN: 1 } : {}; const m = new THREE.Mesh(g, mat(FEATHER_VS, FEATHER_FS, { side: THREE.DoubleSide, uniforms: un, defines, name: 'falcon-feather' })); m.frustumCulled = false; group.add(m);
    const s = new THREE.Mesh(g, mat(FEATHER_VS, SHADOW_FS, { side: THREE.DoubleSide, uniforms: un, defines: { ...defines, SHADOW: 1 }, nolight: true, noouts: true, name: 'falcon-shadow' })); s.frustumCulled = false; scn.add(s); return m; };
  const B = layBody(); cards(B, 4, 4, dtex(new Float32Array(B.curve), 5, B.n), false);
  const { F: W, REC } = layWings(); const pose = new Float32Array(W.n * 40), ptex = dtex(pose, 10, W.n); cards(W, 4, 9, ptex, true);
  // --- solids
  { const S = laySolids(), g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', S.p, 3], ['normal', S.n, 3], ['aP2', S.p2, 3], ['aN2', S.n2, 3], ['aCol', S.c, 3], ['aM', S.m, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); g.setIndex(S.i);
    const m = new THREE.Mesh(g, mat(SOLID_VS, SOLID_FS, { side: THREE.DoubleSide, uniforms: u, name: 'falcon-solid' })); m.frustumCulled = false; group.add(m); const s = new THREE.Mesh(g, mat(SOLID_VS, SHADOW_FS, { side: THREE.DoubleSide, uniforms: u, defines: { SHADOW: 1 }, nolight: true, noouts: true, name: 'falcon-shadow2' })); s.frustumCulled = false; scn.add(s); }

  // --- per-sample update
  const one = new THREE.Vector3(1, 1, 1), qi = new THREE.Quaternion(), v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), e = new THREE.Euler(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), lv = new THREE.Matrix4(), lp = new THREE.Matrix4();
  const foot = (out, c, sd) => { if (c.feet) { const k = sd > 0 ? 0 : 1, a = c.ankles[k]; out.compose(v3.set(sd * a[0], a[1], a[2]), c.feet[k], one); return; } const l = c.legs, n = c.P; const sw = .06 * noise(n.speed * .1 + l * 3, 5 + sd); e.set(lerp(-1.92, -.28, l) + sw, sd * .10, sd * lerp(.05, .16, l), 'XYZ'); out.makeRotationFromEuler(e); out.setPosition(sd * c.ankle[0], c.ankle[1], c.ankle[2]); };
  const setPose = (c, cur) => { u[cur ? 'uBody' : 'uBodyP'].value.compose(c.P.p, c.P.body, one); qi.copy(c.P.body).invert().multiply(c.P.head); if (qi.w < 0) qi.set(-qi.x, -qi.y, -qi.z, -qi.w); u[cur ? 'uHead' : 'uHeadP'].value.set(qi.x, qi.y, qi.z, qi.w); u.uWind.value[cur ? 'x' : 'y'] = c.wind; u.uTailP.value[cur ? 'x' : 'y'] = c.tail.pitch; u.uNeck.value[cur ? 'x' : 'y'] = c.neck; { const C = u.uCurl.value, a = c.curls ? c.curls[0] : 1 - .6 * c.legs, b = c.curls ? c.curls[1] : a; if (cur) { C.x = a; C.z = b; } else { C.y = a; C.w = b; } } if (c.off) u[cur ? 'uOff' : 'uOffP'].value.copy(c.off); else u[cur ? 'uOff' : 'uOffP'].value.set(0, 0, 0); foot(u[cur ? 'uFootR' : 'uFootRP'].value, c, 1); foot(u[cur ? 'uFootL' : 'uFootLP'].value, c, -1); poseWings(REC, c, pose, cur ? 0 : 20, 40); };
  // two drivers for one rig: the timeline, or the flight state
  let last = null; const shown = { t: -99, c: null }; const N = W.n, live = buildLive({ control, recent: (t) => (Math.abs(shown.t - t) < .25 ? shown.c : null) }), flat = new Float64Array(LP.n), recs = [record(), record()]; let ri = 0; const lastL = { t: 0, c: null, live: 0 };
  const at = (t) => (live.on ? unpack(live.at(t, flat), recs[ri ^= 1]) : control(t));
  function update(t, tPrev) {
    const prev = renderer.getRenderTarget(), mode = live.on ? live.version : 0; let cp;
    if (last && last.t === tPrev && last.live === mode) { cp = last.c; setPoseLight(cp); for (let i = 0; i < N; i++) pose.copyWithin(i * 40 + 20, i * 40, i * 40 + 20); } else { cp = at(tPrev); setPose(cp, false); }
    const c = tPrev === t ? cp : at(t); setPose(c, true); lastL.t = t; lastL.c = c; lastL.live = mode; last = lastL; if (!live.on) { shown.t = t; shown.c = c; } ptex.needsUpdate = true; u.uTuck.value = u.uTuckF.value = c.tuck; u.uGlow.value = c.glow; u.uFill.value = c.fill; u.uBack.value = c.back; u.uCull.value = live.on ? live.cull : -2; U.uFalcon.value.copy(c.P.p);
    // own sun shadow: tight ortho box on the bird
    const S = U.uSunDir.value; v3.copy(c.P.p); lp.makeOrthographic(-HALF, HALF, HALF, -HALF, 0, DEP); lv.lookAt(S, ORG, UP); lv.setPosition(v3.addScaledVector(S, DEP / 2)); m4.copy(lv).invert(); u.uSunVP.value.multiplyMatrices(lp, m4); u.uSelfM.value.multiplyMatrices(bias, u.uSunVP.value);
    renderer.setRenderTarget(srt); renderer.clear(true, true, false); renderer.render(scn, dcam); renderer.setRenderTarget(prev);
  }
  const setPoseLight = (c) => { u.uBodyP.value.copy(u.uBody.value); u.uHeadP.value.copy(u.uHead.value); u.uWind.value.y = u.uWind.value.x; u.uTailP.value.y = u.uTailP.value.x; u.uNeck.value.y = u.uNeck.value.x; u.uCurl.value.y = u.uCurl.value.x; u.uCurl.value.w = u.uCurl.value.z; u.uOffP.value.copy(u.uOff.value); u.uFootRP.value.copy(u.uFootR.value); u.uFootLP.value.copy(u.uFootL.value); };
  if (typeof window !== 'undefined') window.__falcon = { update, control, live, u, pose, setPose, REC, shadow: scn };
  return { group, update, control, live, stats: () => ({ body: B.n, wing: W.n }) };
}
