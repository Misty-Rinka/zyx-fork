// The sea of the Beach player (20/12): one shader over the whole screen. The song's cover lies under it as the sand.
// Left of the shore it is clear (only a darker strip of wet sand where the last wave reached); right of it is water
// in the cover's colour: thin near the sand so the cover shows through, closing over further out, with a bubbly foam
// rim, a moving net of sunlight on the bottom, sun stars, small ripples, and long swells rolling in to the shore.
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
// the net of sunlight that the ripples throw on the bottom
float caustic(float2 uv, float tm) {
  float2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  float2 i = p;
  float c = 1.0;
  for (int n = 0; n < 5; n++) {
    float tt = tm * (1.0 - 3.5 / float(n + 1));
    i = p + float2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(float2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
  }
  c /= 5.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}
// sun stars: one per cell at most, each twinkling at its own pace
float star(float2 p, float tm) {
  float2 g = p / 46.0;
  float2 id = floor(g);
  float2 f = fract(g) - 0.5;
  float r = hash(id);
  float2 q = f - (float2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.5;
  float tw = pow(max(0.0, sin(tm * (0.9 + r * 1.6) + r * 40.0)), 5.0);
  float l = length(q);
  float arms = 0.0016 / (abs(q.x) * abs(q.y) + 0.0016);
  return step(0.38, r) * tw * (arms * smoothstep(0.3, 0.0, l) * 0.8 + smoothstep(0.075, 0.0, l) * 1.2 + smoothstep(0.24, 0.0, l) * 0.22);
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

  // sand: dry is left alone. The strip the waves reach is wet: an uneven upper line with a thin trace of old foam on
  // it, darkest right behind the water, and there the film of water left on the sand still mirrors the sky
  float hi = shape - reach - 12.0 + (fbm(float2(u * 0.05, 9.0)) - 0.5) * 26.0;
  float wet = smoothstep(0.0, 30.0, s - hi);
  if (d < -1.0) {
    float near = 1.0 - smoothstep(0.0, reach + 46.0, -d);
    float k = wet * (0.1 + 0.24 * near);
    float film = wet * pow(near, 3.0) * (0.1 + 0.1 * noise(p * 0.05 + float2(t * 0.1, 0.0)));
    float grain = film * smoothstep(0.86, 1.0, hash(floor(p * 0.9))) * 1.6;
    float line = (1.0 - smoothstep(0.0, 2.5, abs(s - hi - 4.0))) * smoothstep(0.45, 0.7, noise(float2(u * 0.09, 5.0))) * 0.22;
    float la = clamp(film + grain + line, 0.0, 1.0);
    float3 sky = mix(float3(1.0), shallow, 0.25);
    return half4(sky * la, la + k * (1.0 - la));
  }

  float depth = smoothstep(0.0, 320.0, d);
  float3 col = mix(mix(shallow, float3(1.0), 0.18), deep, pow(depth, 0.8));

  // the moving surface
  float2 q = p * 0.018 + float2(t * 0.05, -t * 0.07);
  float n1 = fbm(q);
  float n2 = noise(q * 2.3 + 7.0 - float2(t * 0.08, t * 0.03));
  col += (n1 - 0.5) * 0.1 + (n2 - 0.5) * 0.05;

  // long swells rolling in
  float ph = dot(p, toSand) * 6.2831853 / ${SWELL_LENGTH}.0 - ${SWELL_SPEED} * t + (n1 - 0.5) * 1.6;
  float sw = sin(ph);
  float crest = pow(max(sw, 0.0), 6.0);
  col += crest * 0.1 * calm * (1.0 - depth * 0.45);
  col -= pow(max(-sw, 0.0), 2.0) * 0.05;

  // sunlight: the net on the bottom (strongest where the water is thin), then the stars on top
  float2 cuv = p / 250.0 + (float2(n1, n2) - 0.5) * 0.12 + toSand * sw * 0.02;
  float ca = caustic(cuv, t * 0.55) * (0.55 + 0.45 * calm);
  float thin = 1.0 - smoothstep(0.0, 420.0, d);
  float light = ca * (0.24 + 0.72 * thin) * smoothstep(4.0, 40.0, d);
  float3 sun = float3(1.0, 0.9, 0.66);
  col += mix(float3(1.0), sun, 0.45) * light;
  float st = star(p + float2(t * 2.0, -t * 1.4), t) * smoothstep(20.0, 70.0, d) * (0.35 + 0.65 * thin) * (0.4 + 0.6 * calm);
  col += sun * st;

  // foam: a thick bubbly rim on the sand, a web of it trailing behind, a thin shade under its seaward side
  float rim = 1.0 - smoothstep(2.0, 20.0, d);
  float web = smoothstep(0.74, 0.93, 1.0 - abs(2.0 * fbm(float2(u * 0.04 + t * 0.1, d * 0.06 - t * 0.3)) - 1.0));
  float bub = 0.55 + 0.45 * smoothstep(0.3, 0.62, noise(p * 0.6 + float2(t * 0.4, -t * 0.25)));
  float foam = clamp(rim * bub * 1.25 + web * (1.0 - smoothstep(10.0, 120.0, d)) * 0.8, 0.0, 1.0);
  col *= 1.0 - 0.16 * smoothstep(14.0, 24.0, d) * (1.0 - smoothstep(24.0, 52.0, d));
  col = mix(col, float3(1.0, 0.995, 0.97), foam * 0.92);

  // a little darker at the bottom, where the words are
  col *= mix(1.0, 0.8, smoothstep(res.y * 0.55, res.y, p.y));

  // thin water lets the cover show through; it closes over further out
  float alpha = clamp(0.2 + 0.74 * smoothstep(0.0, 230.0, d), 0.0, 1.0);
  alpha = max(alpha, smoothstep(res.y * 0.56, res.y * 0.68, p.y)); // the cover ends at 70 % of the height
  alpha = max(alpha, max(foam, clamp(light * 1.6 + st, 0.0, 1.0)));
  alpha *= smoothstep(-1.0, 3.0, d);
  col = clamp(col, 0.0, 1.0);
  return half4(col * alpha, alpha);
}
`;
