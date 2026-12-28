// ------------------------------------------------ what the picture may cost: one plain object, read every frame
// Change a value, or call setQuality('medium'), at any time: nothing is compiled again. Two exceptions, marked (start), are read while
// the shaders are being built. The offline path (stills, film) ignores scale and always uses the values of ultra.
//   scale      size of the rendered picture relative to the output, .5 to 1. The temporal pass rebuilds the full size
//   bounces    traced reflections: 2 a mirrored tower mirrors its surroundings, 1 it mirrors the sky, 0 (start) no rays, sky and light volume only
//   steps      farthest a ray walks through the street grid, in cells of 26 x 30 m
//   ssr        steps of the screen space reflections, 0 off            ao    samples of the ambient occlusion, 0 off
//   fog        steps through haze and street mist                      taps  sun shadow: samples for searching and for softening
//   shadow (start)  edge length of the sun shadow atlas                rows  lines of the bounce light volume traced per frame
//   detail     for city and streets: 1 full distances and triangle budgets, .4 the least that still looks whole
export const LEVELS = {
  ultra:  { scale: .77, bounces: 2, steps: 72, ssr: 42, ao: 9, fog: 44, taps: [6, 10], shadow: 8192, rows: 32, detail: 1 },
  high:   { scale: .67, bounces: 2, steps: 60, ssr: 32, ao: 8, fog: 32, taps: [5, 8],  shadow: 8192, rows: 32, detail: 1 },
  medium: { scale: .6,  bounces: 1, steps: 40, ssr: 22, ao: 6, fog: 22, taps: [4, 6],  shadow: 4096, rows: 24, detail: .7 },
  low:    { scale: .6,  bounces: 0, steps: 24, ssr: 0,  ao: 5, fog: 12, taps: [3, 4],  shadow: 4096, rows: 12, detail: .4 } };
export const quality = { level: 'high', ...LEVELS.high };
export function setQuality(level, extra) { if (LEVELS[level]) Object.assign(quality, { level }, LEVELS[level]); return Object.assign(quality, extra); }
// ?q=low in the address, otherwise by the name of the graphics card
export function pickQuality(gl, wish) { if (LEVELS[wish]) return setQuality(wish); const x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; return setQuality(/SwiftShader|Basic Render|UHD|HD Graphics|Iris|Intel\(R\) Graphics|Radeon\(TM\) (Vega|Graphics)|Mali|Adreno/i.test(n) ? 'low' : /RTX [3-9]0[6-9]0|RTX 50|RX [6-9][7-9]00|RX 90|Apple M\d+ (Max|Ultra)/i.test(n) ? 'ultra' : /GTX|RTX|RX |Arc|Apple M\d+ Pro/i.test(n) ? 'high' : 'medium'); }
