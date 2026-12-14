// DN-11 prototype, step 1b: Pearl, as fragment shaders. Pearl by day is
// chosen; this file holds it and three candidates for its night, one
// program each. All of them are drawn once (wallpaper.tsx), so the cost per
// pixel only matters on the first paint.
//
// Day and night share one flow: smooth noise folded into itself twice, which
// makes the long marbled streaks of oil on water. By day the folded value is
// the thickness of a film and sets its colour. Each night reads the same
// value its own way, so its lines run where the day's do.

export type WallKind = "day" | "black" | "ribbons" | "eclipse"

const HEAD = `#version 300 es
precision highp float;
// Whole numbers too: a fragment shader gives them 16 bits unless asked, and a
// phone GPU takes that literally, which turns the hash into one flat value.
precision highp int;
uniform vec2 uRes;
out vec4 outColor;

// lowbias32 (Chris Wellons, public domain): an integer hash, so the pattern
// is the same on every GPU. It needs all 32 bits, hence highp on every step.
highp uint mixu(highp uint x) {
  x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
  return x;
}
float hash(vec2 p) {
  highp ivec2 i = ivec2(floor(p));
  // The top 24 bits: every one of them fits a float exactly.
  return float(mixu(uint(i.x) + mixu(uint(i.y))) >> 8) / 16777216.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
// The short side of the screen is 1 unit; y points up.
vec2 place() { return (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y); }
// A little noise in the last bit hides the steps in slow gradients.
void finish(vec3 col) {
  float d = hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 71.0) - 1.0;
  outColor = vec4(clamp(col + d / 255.0, 0.0, 1.0), 1.0);
}

float soft2(vec2 p) { return 0.66 * noise(p) + 0.34 * noise(TURN * p + 3.7); }
struct Flow { vec2 q; vec2 r; float t; };
Flow flow(vec2 p) {
  vec2 q = vec2(soft2(p + vec2(0.0, 1.3)), soft2(p + vec2(5.2, 2.8)));
  vec2 r = vec2(soft2(p + 2.8 * q + vec2(1.7, 9.2)), soft2(p + 2.8 * q + vec2(8.3, 2.8)));
  float f = soft2(p * 0.9 + 3.1 * r);
  return Flow(q, r, 3.2 * f + 1.1 * r.x);
}
// How much of each of the film's four colours a thickness shows.
vec4 lobes(float t) {
  return vec4(pow(0.5 + 0.5 * cos(6.2832 * (t - 0.00)), 2.0),
              pow(0.5 + 0.5 * cos(6.2832 * (t - 0.26)), 2.0),
              pow(0.5 + 0.5 * cos(6.2832 * (t - 0.50)), 2.0),
              pow(0.5 + 0.5 * cos(6.2832 * (t - 0.76)), 2.0));
}
// The white glints of the day; the nights that keep them use the same ones.
float glint(Flow w) {
  return pow(0.5 + 0.5 * cos(6.2832 * (w.t - 0.50)), 14.0) * smoothstep(0.30, 0.70, w.r.y);
}
// Pearl by day: mother-of-pearl in pink, blue, white and lilac.
vec3 day(Flow w) {
  vec4 k = lobes(w.t);
  vec3 col = (k.x * vec3(0.985, 0.820, 0.895) + k.y * vec3(0.780, 0.860, 1.000)
            + k.z * vec3(0.985, 0.975, 0.990) + k.w * vec3(0.865, 0.810, 0.990)) / (k.x + k.y + k.z + k.w);
  col = mix(col, vec3(0.80, 0.955, 0.93), 0.32 * smoothstep(0.50, 0.80, w.q.y));
  return mix(col, vec3(1.0), 0.75 * glint(w));
}
`

// Every night reads the flow as one number, `field`, and is lit by how that
// number slopes across the screen. The slope comes from two more looks at
// the field, a pixel and a half away (the GPU's own dFdx is the same for a
// whole 2 by 2 block of pixels, which shows as dots along thin lines).
const NIGHT = `
void main() {
  vec2 p = place() * 0.78;
  Flow w = flow(p);
  float apart = 1.5 / min(uRes.x, uRes.y);
  vec2 px = p + vec2(0.78 * apart, 0.0), py = p + vec2(0.0, 0.78 * apart);
  float s = field(p, w);
  vec2 g = vec2(field(px, flow(px)) - s, field(py, flow(py)) - s) / apart;
  finish(night(w, s, g));
}
`

const DAY = `
void main() { finish(day(flow(place() * 0.78))); }
`

// The day's four colours at full strength: on black a pastel is only grey.
const VIVID = `
vec3 vivid(float t) {
  vec4 k = lobes(t);
  return (k.x * vec3(1.00, 0.40, 0.66) + k.y * vec3(0.28, 0.56, 1.00)
        + k.z * vec3(0.84, 0.90, 1.00) + k.w * vec3(0.62, 0.44, 1.00)) / (k.x + k.y + k.z + k.w);
}
`

// B1: a black pearl. The day's own swirl in the day's own colours, but the
// film lies on black and shows only where a slope turns to the light; the
// day's white glints are here too, coloured.
const BLACK =
  VIVID +
  `
float field(vec2 p, Flow w) { return w.t; }
vec3 night(Flow w, float s, vec2 g) {
  vec3 tint = mix(vivid(w.t), vec3(0.30, 0.95, 0.80), 0.32 * smoothstep(0.50, 0.80, w.q.y));
  float slope = length(g);
  float facing = max(dot(g / (slope + 1e-4), normalize(vec2(-0.6, 0.8))), 0.0);
  float steep = slope / (slope + 5.0);
  float body = facing * facing * facing * steep * steep;
  vec3 edge = vivid(w.t + 0.30 + 0.9 * w.q.x);
  vec3 col = vec3(0.010, 0.010, 0.015);
  col += tint * (0.012 + 0.80 * body);
  col += mix(edge, vec3(1.0), 0.20) * 0.62 * glint(w) * (0.30 + 0.70 * facing);
  return col;
}
`

// B2: ribbons. The flow is combed along one diagonal and cut into sheets
// that lie over each other. Each sheet starts at a lit lip and sinks under
// the next; the lip is lit cold from one side of the screen and warm from
// the other, and most of the cloth stays black.
const RIBBONS = `
float field(vec2 p, Flow w) {
  return 1.5 * dot(p, normalize(vec2(-0.62, 0.78))) + 1.35 * w.q.x + 0.30 * w.r.x;
}
vec3 night(Flow w, float s, vec2 g) {
  float slope = length(g) + 1e-4;
  float k = s * 2.6;
  float u = fract(k);
  float each = hash(vec2(floor(k), 3.0));
  float from = u / (slope * 2.6);
  float to = (1.0 - u) / (slope * 2.6);
  float px = 1.0 / min(uRes.x, uRes.y);
  float facing = dot(g / slope, normalize(vec2(-0.80, 0.50)));
  float lit = pow(max(facing, 0.0), 1.5) + 0.5 * pow(max(-facing, 0.0), 1.5);
  vec2 at = gl_FragCoord.xy / uRes;
  float warmth = smoothstep(0.25, 0.75, 0.9 * at.x - 0.7 * at.y + 0.45 + 0.5 * (w.q.x - 0.5));
  vec3 light = mix(vec3(0.26, 0.54, 1.00), vec3(1.00, 0.55, 0.22), warmth);
  // The lip, and a second thin line a little behind it: the cloth's hem.
  float rim = exp(-from / 0.004) + 0.30 * exp(-abs(from - 0.030) / 0.0025);
  float glow = exp(-from / 0.05);
  float sheen = exp(-pow((u - 0.38) / 0.16, 2.0));
  vec3 col = vec3(0.006, 0.007, 0.011);
  col += light * lit * (0.85 * rim + 0.52 * glow) * mix(0.50, 1.0, each);
  col += vec3(1.0, 0.97, 0.94) * lit * 0.22 * exp(-from / 0.0015);
  col += mix(vec3(0.30, 0.38, 0.52), light, 0.25) * 0.11 * sheen * (0.25 + 0.75 * lit);
  col *= 1.0 - 0.85 * smoothstep(0.45, 1.0, u);
  col *= 1.0 - 0.6 * exp(-to / 0.02);
  return mix(vec3(0.003), col, smoothstep(0.0, 1.5 * px, from));
}
`

// B3: eclipse. One great drop of black liquid fills the lower right of the
// screen, with the light behind it. Its edge, bent a little by the flow, is
// a thin bright line; past the edge the light spills out and fades, and in
// that spill the day's film shows in the day's colours.
const ECLIPSE =
  VIVID +
  `
float field(vec2 p, Flow w) {
  vec2 at = p / 0.78 + 0.26 * (w.q - 0.5) + 0.06 * (w.r - 0.5);
  return length(at - vec2(0.75, -0.95)) - 1.45;
}
vec3 night(Flow w, float s, vec2 g) {
  // How far outside the edge, in screen units (inside is negative).
  float d = s / (length(g) + 1e-4);
  float past = max(d, 0.0);
  vec3 hue = vivid(0.5 * w.t + 0.30);
  float key = mix(0.30, 1.0, smoothstep(0.0, 1.0, gl_FragCoord.x / uRes.x));
  vec3 col = vec3(0.006, 0.007, 0.011);
  col += hue * step(0.0, d) * (0.42 * exp(-past / 0.04) + 0.26 * exp(-past / 0.30)) * key;
  col += mix(hue, vec3(1.0), 0.6) * 0.55 * exp(-abs(d) / 0.003) * key;
  col += vec3(0.55, 0.62, 0.80) * 0.07 * exp(-abs(d + 0.045) / 0.012) * key;
  return col;
}
`

export const FRAGMENT: Record<WallKind, string> = {
  day: HEAD + DAY,
  black: HEAD + BLACK + NIGHT,
  ribbons: HEAD + RIBBONS + NIGHT,
  eclipse: HEAD + ECLIPSE + NIGHT,
}

export const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`
