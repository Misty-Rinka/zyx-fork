// The sea of the Beach player (20/12): one shader over the whole screen. The song's cover lies under it as the sand.
// Left of the shore it is clear (only a darker strip of wet sand where the last wave reached); right of it is water
// in the cover's colour: thin and see-through at the edge, deep further out, with foam where it meets the sand, small
// ripples, glints, and long swells rolling in to the shore.
// The lyric words in BeachPlayer float on the same swell: swellPhase() below is the shader's own formula.
export const SWELL_LENGTH = 150; // points from one swell to the next
export const SWELL_SPEED = 1.1; // radians per second

// the shore runs from the right edge (20 % down) to the left edge (59 % down); `to` points from the sea to the sand
export function shoreOf(w: number, h: number) {
  const ax = w;
  const ay = h * 0.2;
  const dx = -w;
  const dy = h * 0.39;
  const len = Math.hypot(dx, dy);
  const tx = dx / len;
  const ty = dy / len;
  return { ax, ay, tx, ty, toX: -ty, toY: tx };
}
// where a point is on the swell at time t (radians); a crest is where sin() of it is 1
export function swellPhase(x: number, y: number, t: number, toX: number, toY: number) {
  'worklet';
  return ((x * toX + y * toY) * 2 * Math.PI) / SWELL_LENGTH - SWELL_SPEED * t;
}

export const WATER_SKSL = `
uniform float2 res;
uniform float t;
uniform float calm;
uniform float3 deep;
uniform float3 shallow;

float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1.0, 0.0)), u.x), mix(hash(i + float2(0.0, 1.0)), hash(i + float2(1.0, 1.0)), u.x), u.y);
}
float fbm(float2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) {
    v += a * noise(p);
    p = float2(p.x * 1.6 - p.y * 1.2, p.x * 1.2 + p.y * 1.6) + 17.0;
    a *= 0.5;
  }
  return v;
}

half4 main(float2 p) {
  float2 a = float2(res.x, res.y * 0.2);
  float2 ab = float2(-res.x, res.y * 0.39);
  float2 tng = ab / length(ab);
  float2 toSand = float2(-tng.y, tng.x);
  float s = dot(p - a, -toSand); // how far out to sea
  float u = dot(p - a, tng);     // how far along the shore

  // the water's edge: an uneven line that runs up the sand and slides back
  float shape = (fbm(float2(u * 0.012, 3.0)) - 0.5) * 46.0;
  float reach = 58.0 * calm;
  float run = 0.5 + 0.5 * sin(t * 0.85 + u * 0.006);
  float edge = shape - run * reach + (fbm(float2(u * 0.03, t * 0.35)) - 0.5) * 22.0;
  float d = s - edge;

  // sand: dry is left alone, the strip the waves reach stays darker (wet)
  float wet = smoothstep(0.0, 16.0, s - (shape - reach - 10.0));
  if (d < -1.0) {
    float k = wet * 0.26;
    return half4(0.0, 0.0, 0.0, k);
  }

  float depth = smoothstep(0.0, 300.0, d);
  float3 col = mix(shallow, deep, depth);

  // the moving surface
  float2 q = p * 0.018 + float2(t * 0.05, -t * 0.07);
  float n1 = fbm(q);
  float n2 = fbm(q * 2.3 + 7.0 - float2(t * 0.08, t * 0.03));
  col += (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.07;

  // long swells rolling in
  float ph = dot(p, toSand) * 6.2831853 / ${SWELL_LENGTH}.0 - ${SWELL_SPEED} * t + (n1 - 0.5) * 1.6;
  float sw = sin(ph);
  col += pow(max(sw, 0.0), 6.0) * 0.13 * calm * (1.0 - depth * 0.45);
  col -= pow(max(-sw, 0.0), 2.0) * 0.05;

  // glints
  float sp = smoothstep(0.78, 0.96, noise(p * 0.2 + float2(t * 0.5, t * 0.3))) * pow(max(sw, 0.0), 3.0) * (1.0 - depth * 0.5);
  col += sp * 0.3 * calm;

  // foam: a bright rim on the sand, lace trailing behind it
  float rim = 1.0 - smoothstep(0.0, 14.0, d);
  float lace = smoothstep(0.5, 0.78, fbm(float2(u * 0.045 + t * 0.12, d * 0.07 - t * 0.35)));
  float foam = clamp(rim * 1.1 + lace * (1.0 - smoothstep(8.0, 86.0, d)) * 0.75, 0.0, 1.0);
  col = mix(col, float3(1.0), foam * 0.88);

  // a little darker at the bottom, where the words are
  col *= mix(1.0, 0.78, smoothstep(res.y * 0.55, res.y, p.y));

  float alpha = clamp(0.42 + 0.58 * smoothstep(0.0, 110.0, d), 0.0, 1.0);
  alpha = max(alpha, foam);
  alpha *= smoothstep(-1.0, 3.0, d);
  col = clamp(col, 0.0, 1.0);
  return half4(col * alpha, alpha);
}
`;
