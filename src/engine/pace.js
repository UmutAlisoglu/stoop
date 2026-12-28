// Keeps the picture as sharp as this computer can hold. It reads how long the graphics card really works on a frame, so it knows
// about spare time too: a screen shows 60 pictures a second whether the card needed 5 ms or 15. One bad moment changes nothing,
// what counts is the typical frame. Without timers in the browser it watches the frame rate and feels its way up instead.
const STEP = 1 / 16, AIM = 13.4, MAX_UP = 1.09; // ms of graphics work per frame that is aimed for: 60 pictures a second with some air
export class Pace {
  // get and set the factor on the render size, top() the largest useful one
  constructor(gl, { get, set, top, low = .4 }) { this.gl = gl; this.get = get; this.set = set; this.top = top; this.low = low; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.free = []; this.wait = []; this.ms = []; this.dt = []; this.rest = 0; this.q = null; this.typical = 0; this.calm = 3; this.n = 0; }
  begin() { if (!this.ext || this.q || this.wait.length > 6) return; const gl = this.gl; this.q = this.free.pop() || gl.createQuery(); gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); }
  end() { const gl = this.gl; if (this.q) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.wait.push(this.q); this.q = null; } while (this.wait.length) { const q = this.wait[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; const bad = gl.getParameter(this.ext.GPU_DISJOINT_EXT), t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.wait.shift(); this.free.push(q); if (!bad && t > .2 && t < 400) this.ms.push(t); } }
  // forget what was measured: after a pause, a new window size, a cut
  clear() { this.ms.length = this.dt.length = 0; this.rest = .4; }
  // dt: seconds since the last frame. Call once per displayed frame
  step(dt) {
    if (dt > 1) { this.clear(); return; } this.rest -= dt; this.dt.push(dt); if (this.rest > 0) { this.ms.length = this.dt.length = 0; return; } const timed = this.ext && this.ms.length, A = timed ? this.ms : this.dt, slow = dt > .07; if (A.length < (slow ? 8 : 24)) return;
    A.sort((a, b) => a - b); const t = this.typical = A[Math.floor(A.length * .7)] * (timed ? 1 : 1000), D = this.dt.sort((a, b) => a - b), shown = D[D.length >> 1] * 1000; this.ms.length = this.dt.length = 0; const k = this.get(), top = this.top(); let to = k;
    if (timed) { const f = Math.pow(AIM / t, .62); if (f < .965) to = k * Math.max(.7, f); else if (f > 1.05 && k < top) to = k * Math.min(MAX_UP, f * .98); if (to >= k && shown > 21) to = k * .94; } // the card says it has time but pictures come late: something else is in the way, give it some room
    else if (shown > 20) { to = k * Math.max(.7, Math.sqrt(16 / shown)); this.calm = Math.min(60, this.calm * 2); this.n = 0; } else if (k < top && ++this.n > this.calm * 2.5) { to = k * 1.07; this.n = 0; }
    to = Math.min(top, Math.max(this.low, to)); const a = Math.round(to / STEP), b = Math.round(k / STEP), g = to < k ? Math.min(a, b - (to < k * .97 ? 1 : 0)) : Math.max(a, b + (to > k * 1.03 ? 1 : 0)), v = Math.min(top, Math.max(this.low, g * STEP)); if (Math.abs(v - k) > 1e-3) { this.set(v); this.rest = v > k ? 1.2 : .35; } }
}
