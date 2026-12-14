// DN-11 prototype, step 1: the four wallpapers, as fragment shaders. Each one
// is drawn once (wallpaper.ts), so the cost per pixel only matters on the
// first paint. `uLight` picks the light or the dark version of the same idea.
//
// All four share one recipe: a smooth height field from warped noise, its
// slope as a surface normal, then light on that surface. What differs is the
// field (folds, swirls, a net, one slow swell) and what the light does.

export type WallKind = "silk" | "pearl" | "net" | "still"

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uLight;
out vec4 outColor;

// lowbias32 (Chris Wellons, public domain): an integer hash, so the pattern
// is the same on every GPU.
uint mixu(uint x) {
  x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
  return x;
}
float hash(vec2 p) {
  ivec2 i = ivec2(floor(p));
  return float(mixu(uint(i.x) + mixu(uint(i.y)))) / 4294967295.0;
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + vec2(37.0, 17.0))); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = TURN * p; a *= 0.5; }
  return s / 0.9375;
}
float spec(vec3 n, vec3 l) { return max(reflect(-l, n).z, 0.0); }
// The short side of the screen is 1 unit; y points up.
vec2 place() { return (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y); }
// A little noise in the last bit hides the steps in slow gradients.
void finish(vec3 col) {
  float d = hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 71.0) - 1.0;
  outColor = vec4(clamp(col + d / 255.0, 0.0, 1.0), 1.0);
}
`

// A: sheets of satin lying over each other. A slow field is cut into bands;
// each band is one sheet that starts at a lit lip and sinks under the next.
// A lip is lit as far as it faces the light, cold over most of the cloth and
// warm where a second, lower light takes over.
const SILK = `
float field(vec2 p) {
  vec2 w = vec2(noise(p * 0.5 + vec2(3.1, 1.7)), noise(p * 0.5 + vec2(8.3, 5.2))) - 0.5;
  vec2 q = p + 1.1 * w;
  return dot(q, vec2(-0.62, 0.78)) * 1.05 + 1.7 * noise(q * 0.62 + 2.0) + 0.35 * noise(q * 1.5 + 7.0);
}
void main() {
  vec2 p = place();
  float e = 1.0 / min(uRes.x, uRes.y);
  float s = field(p);
  // The field is smooth, so the GPU's own pixel-to-pixel difference is a
  // good enough slope, and four fewer samples of the field.
  vec2 gs = vec2(dFdx(s), dFdy(s)) / e;
  vec2 dir = normalize(gs + 1e-5);
  float bands = 2.3;
  float k = s * bands;
  float u = fract(k);
  float each = hash(vec2(floor(k), 3.0));
  float soft = smoothstep(0.0, length(gs) * bands * e * 1.5, u);
  float facing = dot(dir, normalize(vec2(-0.80, 0.50)));
  float lit = pow(max(facing, 0.0), 1.5) + 0.55 * pow(max(-facing, 0.0), 1.5);
  float zone = smoothstep(0.30, 0.62, noise(p * 0.6 + 11.0) + 0.55 * p.x - 0.36 * p.y);
  float cold = lit * (1.0 - zone);
  float warm = lit * zone;
  float lip = exp(-u * 70.0);
  float glow = exp(-u * mix(3.5, 6.5, each));
  vec3 col;
  if (uLight < 0.5) {
    vec3 night = vec3(0.008, 0.009, 0.014);
    vec3 tint = cold * vec3(0.26, 0.54, 1.00) + warm * vec3(1.00, 0.55, 0.22) + 0.030;
    float body = exp(-pow((u - 0.34) / 0.13, 2.0));
    col = night + tint * (0.80 * lip + 0.52 * glow + 0.10 * body) * mix(0.55, 1.0, each);
    col += (cold + warm) * vec3(1.0, 0.96, 0.92) * 0.16 * exp(-u * 240.0);
    col *= 1.0 - 0.75 * smoothstep(0.55, 1.0, u);
    col = mix(night * 0.4, col, soft);
  } else {
    vec3 paper = vec3(0.968, 0.966, 0.962);
    vec3 shade = vec3(0.71, 0.74, 0.83);
    float fall = smoothstep(0.30, 1.0, u);
    col = mix(paper, shade, 0.80 * fall * fall * mix(0.55, 1.0, each));
    col = mix(col, vec3(0.80, 0.88, 1.00), 0.38 * cold * glow);
    col = mix(col, vec3(1.00, 0.87, 0.76), 0.40 * warm * glow);
    col = mix(col, vec3(1.0), 0.85 * lip);
    col = mix(shade * 0.92, col, soft);
  }
  finish(col);
}
`

// B: oil on water. Smooth noise folded into itself twice makes the long
// marbled streaks; the folded value is read as the thickness of a film,
// which sets its colour. Light: mother-of-pearl. Dark: a petrol sheen.
const PEARL = `
float soft2(vec2 p) { return 0.66 * noise(p) + 0.34 * noise(TURN * p + 3.7); }
void main() {
  vec2 p = place() * 0.78;
  vec2 q = vec2(soft2(p + vec2(0.0, 1.3)), soft2(p + vec2(5.2, 2.8)));
  vec2 r = vec2(soft2(p + 2.8 * q + vec2(1.7, 9.2)), soft2(p + 2.8 * q + vec2(8.3, 2.8)));
  float f = soft2(p * 0.9 + 3.1 * r);
  float t = 3.2 * f + 1.1 * r.x;
  vec3 col;
  if (uLight > 0.5) {
    float a = pow(0.5 + 0.5 * cos(6.2832 * (t - 0.00)), 2.0);
    float b = pow(0.5 + 0.5 * cos(6.2832 * (t - 0.26)), 2.0);
    float c = pow(0.5 + 0.5 * cos(6.2832 * (t - 0.50)), 2.0);
    float d = pow(0.5 + 0.5 * cos(6.2832 * (t - 0.76)), 2.0);
    col = (a * vec3(0.985, 0.820, 0.895) + b * vec3(0.780, 0.860, 1.000)
         + c * vec3(0.985, 0.975, 0.990) + d * vec3(0.865, 0.810, 0.990)) / (a + b + c + d);
    col = mix(col, vec3(0.80, 0.955, 0.93), 0.32 * smoothstep(0.50, 0.80, q.y));
    float gloss = pow(0.5 + 0.5 * cos(6.2832 * (t - 0.50)), 14.0);
    col = mix(col, vec3(1.0), 0.75 * gloss * smoothstep(0.30, 0.70, r.y));
  } else {
    // A black pearl: the film only ever takes petrol colours (teal, blue,
    // sea green, a little copper), in broad swathes with a thin bright crest.
    float wave = 0.5 + 0.5 * cos(6.2832 * t * 0.62);
    float hue = t * 0.34 + 0.7 * q.x;
    float a = pow(0.5 + 0.5 * cos(6.2832 * (hue - 0.00)), 2.0);
    float b = pow(0.5 + 0.5 * cos(6.2832 * (hue - 0.27)), 2.0);
    float c = pow(0.5 + 0.5 * cos(6.2832 * (hue - 0.52)), 2.0);
    float d = pow(0.5 + 0.5 * cos(6.2832 * (hue - 0.78)), 2.0) * 0.55;
    vec3 film = (a * vec3(0.05, 0.58, 0.60) + b * vec3(0.10, 0.36, 0.82)
               + c * vec3(0.30, 0.66, 0.46) + d * vec3(0.92, 0.56, 0.30)) / (a + b + c + d);
    float lit = smoothstep(0.25, 0.75, r.y);
    col = vec3(0.008, 0.010, 0.016);
    col += film * (0.035 + (0.30 * pow(wave, 1.6) + 0.20 * pow(wave, 9.0)) * mix(0.35, 1.0, lit));
    col += vec3(0.85, 0.93, 1.00) * 0.16 * pow(wave, 48.0) * lit;
  }
  finish(col);
}
`

// C: the net of light that water throws on what lies under it. The strands
// are the borders between scattered cells, bent by slow noise so none runs
// straight; a finer net under the first crosses it. Each strand swells and
// thins along its length, and red and blue are read a hair apart, as water
// splits them.
const NET = `
float border(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y));
    vec2 v = c + 0.1 + 0.8 * hash2(i + c) - f;
    float d = dot(v, v);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(d2) - sqrt(d1);
}
float slow(vec2 p) { return 0.66 * noise(p) + 0.34 * noise(TURN * p + 3.7); }
vec2 bend(vec2 p) {
  return p + 1.25 * (vec2(slow(p * 0.7 + 2.0), slow(p * 0.7 + 7.0)) - 0.5);
}
float strands(vec2 q) {
  float e = border(q);
  float thick = 0.55 + 0.9 * noise(q * 1.3 + 4.0);
  return thick * (0.55 * pow(1.0 - smoothstep(0.0, 0.42, e), 2.6)
                + 0.75 * pow(1.0 - smoothstep(0.0, 0.085, e), 2.0));
}
float light(vec2 qa, vec2 qb) {
  float a = strands(qa), b = strands(qb);
  return 0.62 * a + 0.55 * a * b + 0.12 * b;
}
void main() {
  vec2 p = place();
  float depth = gl_FragCoord.y / uRes.y;
  vec2 pc = p * 1.75 + vec2(3.0, 1.0);
  // Bent once per net; the three colours only shift a hair from there.
  vec2 qa = bend(pc), qb = bend(pc * 1.9 + 11.3);
  vec2 split = vec2(0.010, 0.007);
  vec3 c = vec3(light(qa + split, qb + 1.9 * split), light(qa, qb),
                light(qa - split, qb - 1.9 * split));
  float patchy = smoothstep(0.25, 0.75, slow(p * 0.9 + 3.0));
  vec3 col;
  if (uLight < 0.5) {
    col = mix(vec3(0.004, 0.016, 0.036), vec3(0.010, 0.078, 0.120), pow(depth, 1.5));
    float reach = (0.07 + 0.30 * depth * depth) * mix(0.30, 1.0, patchy);
    col += c * vec3(0.40, 0.88, 0.98) * reach;
  } else {
    col = mix(vec3(0.770, 0.905, 0.935), vec3(0.925, 0.975, 0.970), depth);
    col *= 0.955 + 0.045 * patchy;
    col += c * vec3(1.00, 0.99, 0.95) * (0.06 + 0.10 * patchy);
  }
  finish(col);
}
`

// D: one slow swell of thick, still liquid, and what it mirrors: a dim room
// with a long strip of light above and an ember low on one side. The only
// detail is where that mirror image bends.
const STILL = `
float swell(vec2 p) {
  vec2 w = vec2(noise(p * 0.5 + 1.0), noise(p * 0.5 + 6.0)) - 0.5;
  vec2 q = p + 0.8 * w;
  return 0.5 * sin(dot(q, vec2(0.42, 0.91)) * 2.3 + 2.6 * noise(q * 0.55 + 2.0))
       + 0.5 * noise(q * 0.8 + 4.0);
}
float strip(float y, float at, float wide) {
  float d = (y - at) / wide;
  return exp(-d * d);
}
void main() {
  vec2 p = place();
  float h = swell(p);
  vec2 g = vec2(dFdx(h), dFdy(h)) * min(uRes.x, uRes.y);
  vec3 n = normalize(vec3(-g * 0.50, 1.0));
  vec2 r = 2.0 * n.z * n.xy;
  float side = smoothstep(-0.25, 0.65, r.x);
  vec3 col;
  if (uLight < 0.5) {
    col = mix(vec3(0.010, 0.015, 0.026), vec3(0.018, 0.070, 0.094), smoothstep(-0.7, 0.8, r.y));
    col += vec3(0.48, 0.66, 0.85) * (0.19 * strip(r.y, 0.46, 0.27) + 0.07 * strip(r.y, 0.46, 0.07));
    col += vec3(0.46, 0.19, 0.08) * 0.55 * strip(r.y, -0.52, 0.26) * side;
  } else {
    col = mix(vec3(0.840, 0.860, 0.885), vec3(0.962, 0.953, 0.938), smoothstep(-0.8, 0.5, r.y));
    col = mix(col, vec3(0.760, 0.905, 0.880), 0.80 * strip(r.y, 0.02, 0.24) * (1.0 - side));
    col = mix(col, vec3(0.995, 0.850, 0.740), 0.80 * strip(r.y, -0.50, 0.28) * side);
    col = mix(col, vec3(1.0), 0.80 * strip(r.y, 0.46, 0.13));
  }
  finish(col);
}
`

export const FRAGMENT: Record<WallKind, string> = {
  silk: HEAD + SILK,
  pearl: HEAD + PEARL,
  net: HEAD + NET,
  still: HEAD + STILL,
}

export const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`
