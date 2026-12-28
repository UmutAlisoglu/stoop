// The operator's hand on the iris: meters the finished picture on the graphics card's own small copies, a few times a second and without waiting for it.
import * as THREE from 'three';
export const METER = { key: .50, pow: .33, lo: .55, hi: 1.9 };
export const LOCAL = { k: .5, max: 2.6, edge: .8 };
export class Iris {
  constructor(renderer, post) { this.r = renderer; this.post = post; this.v = .8; this.want = .8; this.busy = false; this.n = 0; this.L = 0; }
  // log average, weighted to the middle and the lower part of the frame. Very bright sky counts only up to a limit
  measure(px, w, h) { let s = 0, k = 0; const f = THREE.DataUtils.fromHalfFloat, half = px instanceof Uint16Array; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, r = half ? f(px[i]) : px[i], g = half ? f(px[i + 1]) : px[i + 1], b = half ? f(px[i + 2]) : px[i + 2], l = Math.min(4, Math.max(.002, .2126 * r + .7152 * g + .0722 * b)), dx = (x + .5) / w - .5, dy = (y + .5) / h - .45, q = Math.exp(-(dx * dx * 5 + dy * dy * 6)); s += Math.log(l) * q; k += q; } return Math.exp(s / k); }
  target(L) { return Math.min(METER.hi, Math.max(METER.lo, METER.key * Math.pow(L, -METER.pow))); }
  read() { const t = this.post.D[5]; if (this.busy || !t) return; const w = t.width, h = t.height, half = t.texture.type === THREE.HalfFloatType; if (!this.buf || this.buf.length !== w * h * 4 || half !== this.buf instanceof Uint16Array) this.buf = half ? new Uint16Array(w * h * 4) : new Float32Array(w * h * 4); this.busy = true; this.r.readRenderTargetPixelsAsync(t, 0, 0, w, h, this.buf).then((px) => { if (!px || px.length < w * h * 4) return; /* the picture changed its size meanwhile */ this.L = this.measure(px, w, h); this.want = this.target(this.L); }, () => {}).finally(() => { this.busy = false; }); }
  // how far the picture may open up in deep shade: strength, stops, corner darkening. on: 0 in the film, 1 in flight
  local(on, L = LOCAL) { this.post.m.fin.uniforms.uLoc.value.set(L.k * on, L.max * on, .62 + (L.edge - .62) * on); }
  step(dt) { if (++this.n % 6 === 0) this.read(); const up = this.want > this.v; this.v += (this.want - this.v) * (1 - Math.exp(-dt * (up ? 1.5 : 2.6))); return this.v; } /* opening up takes longer than closing */
}
