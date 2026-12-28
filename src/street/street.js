import * as THREE from 'three';
import { rng, U } from '../engine/core.js';
import { Ticker } from './street-kit.js';
import { buildGround } from './street-road.js';
import { buildTraffic } from './street-traffic.js';
import { buildPeople } from './street-people.js';
import { buildSigns } from './street-signs.js';
import { buildProps, Lamps } from './street-props.js';
import { buildBehind } from './street-far.js';

// Everything at street level. Each part lives in its own street-*.js file; this one assembles them and re-culls the moving crowd every rendered sample.
export function buildStreet(renderer, city) {
  const group = new THREE.Group(), fxg = new THREE.Group(), emit = [], steam = [], tdepth = { value: null }, lamps = new Lamps(), lit = [];
  buildGround(group); const traffic = buildTraffic(group, fxg, tdepth), people = buildPeople(group, fxg, tdepth), signs = buildSigns(group, city, lit, lamps, rng(808)), behind = buildBehind(group, city);
  const props = buildProps(group, fxg, tdepth, city, emit, steam, lamps, signs, [...signs.fronts, ...behind]); signs.flush(); group.add(lamps.mesh());
  emit.push(...lit); for (const z of [-240, -120, 0, -360]) emit.push({ p: [0, 3, z], r: 7, c: [.42, .17, .07] }); // lamps first: the irradiance volume only keeps the first 24
  // k: how much longer than the reference lens the current one is, so detail levels follow magnification
  group.add(new Ticker(() => { const e = U.uVP.value.elements, k = 1.84 / Math.max(.2, Math.hypot(e[1], e[5], e[9])), t = U.uTime.value, cam = U.uCam.value; traffic.tick(t, cam, k); people.tick(t, cam, k); if (U.uShadowMap.value) props.tick(t, cam, k); }));
  return { group, fx: fxg, steam, emit, tdepth };
}
