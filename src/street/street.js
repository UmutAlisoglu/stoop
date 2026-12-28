import * as THREE from 'three';
import { rng, U } from '../engine/core.js';
import { Ticker, Kind, record, REC } from './street-kit.js';
import { buildGround } from './street-road.js';
import { buildTraffic } from './street-traffic.js';
import { buildPeople } from './street-people.js';
import { buildSigns, signKind } from './street-signs.js';
import { buildProps, makeKinds, Lamps } from './street-props.js';
import { furnish } from './street-furniture.js';
import { squeezed, narrow, slope } from './street-crowd.js';
import { Streets } from './street-stream.js';
import { Room, around } from './street-room.js';
import { BLOCK, COL } from './street-grid.js';

// Everything at street level. Each part lives in its own street-*.js file; this one assembles them.
// The main street of the shot is placed by hand, every other street comes from the grid and is streamed around the camera.
// Both write into the same pools, which are filled again for every rendered sample.
export function buildStreet(renderer, city) {
  const game = new URLSearchParams(location.search).has('game'), group = new THREE.Group(), fxg = new THREE.Group(), emit = [], steam = [], tdepth = { value: null }, lamps = new Lamps(), lit = [];
  const streets = new Streets(city.solids), ground = buildGround(group), K = makeKinds(group, city, lamps), sign = signKind(group);
  const traffic = buildTraffic(group, fxg, tdepth, streets, game), people = buildPeople(renderer, group, traffic.fx.shade, streets, game), signs = buildSigns(group, city, lit, lamps, rng(808), sign);
  const props = buildProps(group, K, traffic.fx.glow, city, emit, steam, lamps, signs, signs.fronts, game), extra = furnish(streets, K, sign, group, city); signs.flush(); group.add(lamps.mesh());
  const room = new Room(streets, people.stand, props.swarms, props.boxes); streets.gen.push((slot, s) => room.settle(slot, s)); // last: it looks at everything the others have placed
  emit.push(...lit); for (const z of [-240, -120, 0, -360]) emit.push({ p: [0, 3, z], r: 7, c: [.42, .17, .07] }); // lamps first: the irradiance volume only keeps the first 24
  emit.push(...extra.emit); steam.push(...extra.steam);
  // the pavement of a block between two side streets, near and far version
  const block = new Kind(group, 'pave', [{ geo: ground.blocks[0], mat: ground.mat, to: 190, cap: 24 }, { geo: ground.blocks[1], mat: ground.mat, to: 900, cap: 260 }], 74, 0), P = new Float32Array(REC), Z = [0, 0, 0, 0];
  const pave = (cam) => { const k0 = Math.floor(cam.x / COL), j0 = Math.floor(-cam.z / BLOCK); for (let k = k0 - 8; k <= k0 + 8; k++) { if (k === 0 || k === -1) continue; for (let j = j0 - 7; j <= j0 + 7; j++) { record(P, 0, (k + .5) * COL, 0, -(j + .5) * BLOCK, 0, Z, Z); block.put(P, 0); } } };
  const cast = [...traffic.cast, ...people.cast, ...props.cast], last = new THREE.Vector3(1e6, 0, 0); let lt = -1e9;
  group.add(new Ticker((t, cam) => { const cut = !game || last.distanceToSquared(cam) > 3600 || Math.abs(t - lt) > 1; last.copy(cam); lt = t;
    streets.update(cam, cut); traffic.run(t); people.run(t); pave(cam); streets.draw(); traffic.tick(t); people.tick(t); props.tick(t); extra.signals(t, game); signs.faces.tick(t); }, () => { const on = !U.uShadowMap.value; for (const m of cast) m.visible = on; }));
  group.userData.swarms = props.swarms; group.userData.place = (i, x, z) => { const c = people.crowd, k = Math.round(x / COL), lng = !c.ax[i], sq = squeezed(x) ? slope(x) : 1; if (sq !== 1) x = narrow(x); const s = lng ? streets.at('z', k, Math.floor((14 - z) / BLOCK)) : streets.at('x', Math.floor(x / COL), Math.round(-z / BLOCK)); if (!s) return [x, z]; const m = lng ? s.k * COL : -s.j * BLOCK, v = (lng ? x : z) - m, w = around(s, lng ? z : x, v, v - c.lat[i] * (lng ? sq : 1)); return lng ? [m + w, z] : [x, m + w]; }; // for the tests
  group.userData.people = people.people; group.userData.crowd = people.crowd; group.userData.traffic = traffic; return { group, fx: fxg, steam, emit, tdepth, streets, traffic };
}
