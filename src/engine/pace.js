// Keeps the picture as sharp as this computer can hold. It reads how long the graphics card really works on a frame, so it knows
// about spare time too: a screen shows 60 pictures a second whether the card needed 5 ms or 15. One bad moment changes nothing,
// what counts is the typical frame. Without timers in the browser it watches the frame rate and feels its way up instead.
// On fast displays (120 to 240 a second) it draws every second or third refresh, always the same number, because even steps look
// smoother than more pictures at an uneven rate. A card with a lot of spare time gets the next faster rhythm.
const STEP = 1 / 16, MAX_UP = 1.09, AIR = .8; // AIR: share of the time per picture that the graphics card should be busy
export class Pace {
  // get and set the factor on the render size, top() the largest useful one
  constructor(gl, { get, set, top, level, low = .4 }) { this.level = level; this.auto = false; this.spare = 0; this.gl = gl; this.get = get; this.set = set; this.top = top; this.low = low; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.free = []; this.wait = []; this.ms = []; this.dt = []; this.rest = 0; this.q = null; this.typical = 0; this.calm = 3; this.n = 0; this.hz = 16.7; this.raw = []; this.at = this.drawn = 0; this.fast = 0; this.plan(); }
  plan() { let n = 1; while (n * this.hz < 11.8) n++; this.every = Math.max(1, n - this.fast); this.aim = this.every * this.hz * AIR; }
  // once per refresh of the display: is it time for a new picture? Also learns how fast the display is
  tick(now) { const d = now - this.at; this.at = now; if (d > 2 && d < 40 && this.raw.push(d) >= 90) { this.raw.sort((a, b) => a - b); const h = Math.min(this.hz, Math.max(3.9, this.raw[9])); this.raw.length = 0; if (h < this.hz - .2) { this.hz = h; this.plan(); this.clear(); } } if (now - this.drawn < (this.every - .4) * this.hz) return false; this.drawn = now; return true; }
  begin() { if (!this.ext || this.q || this.wait.length > 6) return; const gl = this.gl; this.q = this.free.pop() || gl.createQuery(); gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); }
  end() { const gl = this.gl; if (this.q) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.wait.push(this.q); this.q = null; } while (this.wait.length) { const q = this.wait[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; const bad = gl.getParameter(this.ext.GPU_DISJOINT_EXT), t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.wait.shift(); this.free.push(q); if (!bad && t > .2 && t < 400) this.ms.push(t); } }
  // forget what was measured: after a pause, a new window size, a cut
  clear() { this.ms.length = this.dt.length = 0; this.rest = .4; }
  // dt: seconds since the last frame. Call once per displayed frame
  step(dt) {
    if (dt > 1) { this.clear(); return; } this.rest -= dt; this.dt.push(dt); if (this.rest > 0) { this.ms.length = this.dt.length = 0; return; } const timed = this.ext && this.ms.length, A = timed ? this.ms : this.dt, slow = dt > .07; if (A.length < (slow ? 8 : 24)) return;
    A.sort((a, b) => a - b); const t = this.typical = A[Math.floor(A.length * .7)] * (timed ? 1 : 1000), D = this.dt.sort((a, b) => a - b), shown = D[D.length >> 1] * 1000; this.ms.length = this.dt.length = 0; const k = this.get(), top = this.top(); let to = k;
    if (timed) { const f = Math.pow(this.aim / t, .62); if (f < .965) to = k * Math.max(.7, f); else if (f > 1.05 && k < top) to = k * Math.min(MAX_UP, f * .98); if (to >= k && shown > this.every * this.hz * 1.26) to = k * .94; } // the card says it has time but pictures come late: something else is in the way, give it some room
    else if (shown > this.every * this.hz * 1.2) { to = k * Math.max(.7, Math.sqrt(this.every * this.hz * .96 / shown)); this.calm = Math.min(60, this.calm * 2); this.n = 0; } else if (k < top && ++this.n > this.calm * 2.5) { to = k * 1.07; this.n = 0; }
    if (timed && this.every > 1 || this.fast) { this.idle = k >= top - .01 && t < (this.every - 1) * this.hz * .72 && this.every > 1 ? (this.idle || 0) + 1 : 0; if (this.idle > 6) { this.idle = 0; this.fast++; this.plan(); this.rest = 1; return; } if (this.fast && k < top * .8) { this.fast--; this.plan(); this.rest = 1; return; } }
    // whole settings: a card that is bored at full size gets the finer level, one that cannot even hold half the size the plainer one
    if (timed && this.auto && this.level) { this.spare = k >= top - .01 && t < this.aim * .62 ? this.spare + 1 : k < top * .55 && t > this.aim ? this.spare - 1 : 0; if (this.spare > 5 || this.spare < -3) { const up = this.spare > 0; this.spare = 0; if (this.level(up ? 1 : -1)) { this.rest = 1.5; return; } } }
    to = Math.min(top, Math.max(this.low, to)); const a = Math.round(to / STEP), b = Math.round(k / STEP), g = to < k ? Math.min(a, b - (to < k * .97 ? 1 : 0)) : Math.max(a, b + (to > k * 1.03 ? 1 : 0)), v = Math.min(top, Math.max(this.low, g * STEP)); if (Math.abs(v - k) > 1e-3) { this.set(v); this.rest = v > k ? 1.2 : .35; } }
}
