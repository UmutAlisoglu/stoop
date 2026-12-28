import * as THREE from 'three';
import { U, pass, draw } from './core.js';
import { SunShadow } from './shadow.js';
import { Volume } from './volume.js';
import { quality } from './quality.js';

// ------------------------------------------------ light that follows the player: sun shadow (shadow.js) and bounce light (volume.js)
export const light = { shadow: null, volume: null };
export function buildSunShadow(renderer, scene) { const s = light.shadow = new SunShadow(renderer, U.uSunDir.value, quality.shadow); s.add(scene); s.follow(new THREE.Vector3(0, 300, 0), true); U.uShadowMap.value = s.t.depthTexture; return s; }
export function buildVolume(renderer, emitters) { const v = light.volume = new Volume(renderer, emitters, { pass, draw }); return v; }
// once per rendered sample. now: finish all updates before drawing (stills and cuts) instead of spreading them over frames
const last = new THREE.Vector3(1e9, 0, 0);
export function followLight(p, now) { const cut = !now && last.distanceToSquared(p) > 1e4; last.copy(p); light.shadow?.follow(p, now || cut); light.volume?.follow(p, now || cut, cut); }
