// GLSL for the massif, waterfall, spray and river (see MountainRiver.tsx).

const NOISE_GLSL = /* glsl */ `
  float rHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float rNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(rHash(i), rHash(i + vec2(1.0, 0.0)), f.x),
      mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float rFbm(vec2 p) {
    return rNoise(p) * 0.5 + rNoise(p * 2.03 + 17.1) * 0.27 + rNoise(p * 4.1 + 5.3) * 0.15
      + rNoise(p * 8.3 + 31.7) * 0.08;
  }
`;

/** Aerial haze: thinner and bluer than the forest fog so the massif keeps its shape. */
const HAZE_GLSL = /* glsl */ `
  vec3 applyHaze(vec3 col, float dist) {
    float f = 1.0 - exp(-pow(dist * 0.00060, 2.0));
    return mix(col, vec3(0.088, 0.128, 0.158), f);
  }
`;

export const MASSIF_VERT = /* glsl */ `
  attribute float aCliff;
  varying vec3 vPos;
  varying vec3 vNor;
  varying float vCliff;
  void main() {
    vPos = position;
    vNor = normal;
    vCliff = aCliff;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

export const MASSIF_FRAG = /* glsl */ `
  uniform vec3 uSun;
  uniform float uBaseY;
  uniform vec2 uFalls; // x, half width
  varying vec3 vPos;
  varying vec3 vNor;
  varying float vCliff;
  ${NOISE_GLSL}
  ${HAZE_GLSL}

  // rock relief that the mesh is too coarse to carry
  float relief(vec3 p) {
    vec2 wall = vec2(p.x + p.z * 0.6, p.y);
    float beds = rNoise(vec2(wall.x * 0.012, wall.y * 0.30 + rNoise(wall * 0.03) * 1.8));
    float cracks = rFbm(vec2(wall.x * 0.16, wall.y * 0.035));
    float grit = rFbm(wall * 0.33 + p.z * 0.1);
    return beds * 2.6 + cracks * 2.2 + grit * 1.1;
  }

  void main() {
    float dist = length(cameraPosition - vPos);
    vec3 n = normalize(vNor);
    float h = vPos.y - uBaseY;

    // bump from the relief field
    float e = 0.9 + dist * 0.0016;
    float r0 = relief(vPos);
    vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 0.0));
    vec3 ty = cross(n, tx);
    float rx = relief(vPos + tx * e) - r0;
    float ry = relief(vPos + ty * e) - r0;
    float steep = smoothstep(0.86, 0.5, n.y);
    vec3 nb = normalize(n - (tx * rx + ty * ry) / e * mix(0.22, 0.62, steep));

    float big = rFbm(vPos.xz * 0.011 + vPos.y * 0.006);
    float fine = rFbm(vPos.xz * 0.085 + vPos.y * 0.07);

    // brown layered rock, greyer towards the top
    float bed = rNoise(vec2(vPos.x * 0.006, h * 0.155 + big * 2.2));
    vec3 rock = mix(vec3(0.105, 0.074, 0.052), vec3(0.262, 0.200, 0.142), bed);
    rock = mix(rock, vec3(0.215, 0.212, 0.208), smoothstep(210.0, 430.0, h + big * 90.0) * 0.8);
    rock *= 0.70 + 0.55 * fine;
    rock *= mix(1.0, 0.62 + 0.38 * smoothstep(1.4, 3.6, r0), steep);

    // forest on the lower slopes, alpine meadow above it, bare rock where steep
    float canopy = rNoise(vPos.xz * 0.21) * 0.6 + rNoise(vPos.xz * 0.47) * 0.4;
    vec3 forest = mix(vec3(0.016, 0.034, 0.016), vec3(0.050, 0.082, 0.032), canopy);
    vec3 meadow = mix(vec3(0.080, 0.108, 0.040), vec3(0.165, 0.160, 0.072), fine);
    float flatness = smoothstep(0.50, 0.74, n.y + (fine - 0.5) * 0.30);
    vec3 green = mix(forest, meadow, smoothstep(190.0, 330.0, h + (big - 0.5) * 150.0));
    vec3 col = mix(rock, green, flatness * (1.0 - smoothstep(330.0, 470.0, h + (big - 0.5) * 120.0)));

    // old snow lying in the high gullies
    float snow = smoothstep(395.0, 520.0, h + (fine - 0.5) * 150.0 + (n.y - 0.5) * 190.0)
      * smoothstep(0.30, 0.62, n.y + (fine - 0.5) * 0.35);
    col = mix(col, vec3(0.50, 0.55, 0.62), snow);

    // rock either side of the water is wet and dark
    float wet = (1.0 - smoothstep(0.0, 46.0, abs(vPos.x - uFalls.x) - uFalls.y))
      * vCliff * (1.0 - smoothstep(190.0, 230.0, h));
    col *= mix(1.0, 0.55, wet);

    float sun = max(dot(nb, uSun), 0.0);
    float broad = max(dot(n, uSun) * 0.5 + 0.5, 0.0);
    vec3 sky = mix(vec3(0.20, 0.22, 0.19), vec3(0.50, 0.62, 0.74), nb.y * 0.5 + 0.5);
    // grain for the shots that pass close to the wall
    float near = 1.0 - smoothstep(60.0, 420.0, dist);
    if (near > 0.01) {
      vec2 g = vec2(vPos.x + vPos.z * 0.6, vPos.y + vPos.z * 0.35);
      float grain = rNoise(g * 1.7) * 0.5 + rNoise(g * 4.3 + 7.0) * 0.3 + rNoise(g * 9.7 + 3.0) * 0.2;
      col *= mix(1.0, 0.45 + 1.1 * grain, near);
    }
    vec3 lit = col * (vec3(1.0, 0.86, 0.68) * (sun * 1.30 + broad * broad * 0.22) + sky * 0.42);

    gl_FragColor = vec4(applyHaze(lit, dist), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const FALLS_VERT = /* glsl */ `
  varying vec3 vPos;
  varying vec2 vFall;
  void main() {
    vPos = position;
    vFall = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

export const FALLS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uVeil;   // 0 = main curtain, 1 = thin spray in front of it
  uniform float uArc;    // curtain length along the crest
  varying vec3 vPos;
  varying vec2 vFall;
  ${NOISE_GLSL}
  ${HAZE_GLSL}

  void main() {
    float s = vFall.x;
    float drop = vFall.y;
    float dist = length(cameraPosition - vPos);

    // Free fall covers distance with the square of time, so in sqrt(drop)
    // space every parcel of water travels at one constant speed.
    float tau = sqrt(drop + 0.0009) * 6.1;
    float t = uTime + uVeil * 13.7;
    float wander = (rNoise(vec2(s * 0.05, tau * 0.6 - t * 0.6)) - 0.5) * 2.2 * drop;
    float su = s + wander;

    // long threads, then the clumps ("comets") riding down on them
    float threads = rNoise(vec2(su * 0.95, (tau - t) * 0.42)) * 0.55
                  + rNoise(vec2(su * 2.30 + 9.0, (tau - t) * 0.75)) * 0.45;
    float comets = rNoise(vec2(su * 0.55 + 3.0, (tau - t) * 2.10)) * 0.6
                 + rNoise(vec2(su * 1.40 + 21.0, (tau - t) * 3.60)) * 0.4;
    float columns = rNoise(vec2(s * 0.135 + 7.0, 0.5)) * 0.65 + rNoise(vec2(s * 0.42, 3.5)) * 0.35;

    float body = threads * 0.44 + comets * 0.40 + columns * 0.40;
    // breaks up more and more on the way down
    float density = smoothstep(0.16 + drop * 0.16, 0.74 + drop * 0.06, body + 0.18 * (1.0 - drop));

    // green-blue glassy water where it bends over the lip, white once airborne
    float glass = 1.0 - smoothstep(0.004, 0.085, drop + (columns - 0.5) * 0.06);
    vec3 teal = mix(vec3(0.045, 0.265, 0.255), vec3(0.16, 0.46, 0.42), threads);
    vec3 shade = vec3(0.34, 0.42, 0.45);
    vec3 white = vec3(0.93, 0.97, 1.0);
    vec3 col = mix(shade, white, smoothstep(0.18, 0.78, body + comets * 0.22));
    col = mix(col, teal, glass * 0.86);

    float rim = min(s, uArc - s) + (rNoise(vec2(drop * 7.0, s * 0.01)) - 0.5) * 9.0 * drop;
    float edge = smoothstep(0.0, 7.0, rim)
      * smoothstep(0.1, 0.5, rNoise(vec2(s * 0.5, drop * 3.0)) + rim * 0.06);
    float alpha = mix(mix(0.55, 1.0, density), 1.0, glass) * edge;
    if (uVeil > 0.5) {
      alpha = smoothstep(0.48, 0.80, comets * 0.62 + threads * 0.46) * 0.42
        * smoothstep(0.03, 0.22, drop) * edge;
      col = white;
    }
    // dissolves into its own spray near the pool
    alpha *= 1.0 - smoothstep(0.90, 1.0, drop) * 0.75;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(applyHaze(col * 0.50, dist), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const MIST_VERT = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec2 aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying float vLife;
  varying float vDist;
  varying vec2 vSeed;
  void main() {
    float life = fract(uTime * (0.055 + aSeed.y * 0.035) + aSeed.x);
    vec3 c = aOrigin;
    c.y += life * (34.0 + aSeed.y * 52.0);
    c.z += life * 26.0;
    c.x += (aSeed.y - 0.5) * 34.0 * life;
    float size = 34.0 + life * 72.0;
    vec4 mv = viewMatrix * vec4(c, 1.0);
    mv.xy += position.xy * size;
    vUv = uv;
    vLife = life;
    vSeed = aSeed;
    vDist = length(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

export const MIST_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vLife;
  varying float vDist;
  varying vec2 vSeed;
  ${NOISE_GLSL}
  ${HAZE_GLSL}
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float puff = rFbm(vUv * 2.6 + vSeed * 19.0 + vec2(0.0, -uTime * 0.05));
    float a = smoothstep(1.0, 0.15, r + (puff - 0.5) * 0.9) * smoothstep(1.0, 0.8, r);
    a *= smoothstep(0.0, 0.12, vLife) * pow(1.0 - vLife, 1.1) * 0.80;
    if (a < 0.004) discard;
    gl_FragColor = vec4(applyHaze(vec3(0.40, 0.45, 0.49), vDist), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const RIVER_VERT = /* glsl */ `
  attribute vec4 aFlow;
  varying vec4 vFlow;
  varying vec3 vPos;
  void main() {
    vFlow = aFlow;
    vPos = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

export const RIVER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSun;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec4 vFlow;
  varying vec3 vPos;
  ${NOISE_GLSL}

  float ripple(vec2 p) {
    return rNoise(vec2(p.x * 0.55, p.y * 1.15)) * 0.50
         + rNoise(vec2(p.x * 1.35 + 5.0, p.y * 2.60)) * 0.30
         + rNoise(vec2(p.x * 3.60, p.y * 5.40 + 8.0)) * 0.20;
  }

  // Water in mid-stream runs faster than along the banks. Sliding the pattern by
  // a varying speed would tear it apart, so two copies restart out of step and
  // cross-fade: the flow never stretches and never visibly repeats.
  float flowField(vec2 p, float speed, float t, out float streak) {
    float a = fract(t);
    float b = fract(t + 0.5);
    float wa = 1.0 - abs(a * 2.0 - 1.0);
    vec2 pa = vec2(p.x - speed * a * 3.0 + floor(t) * 7.13, p.y);
    vec2 pb = vec2(p.x - speed * b * 3.0 + floor(t + 0.5) * 7.13 + 31.0, p.y);
    streak = rNoise(vec2(pa.x * 0.16, pa.y * 1.9)) * wa
           + rNoise(vec2(pb.x * 0.16, pb.y * 1.9)) * (1.0 - wa);
    return ripple(pa) * wa + ripple(pb) * (1.0 - wa);
  }

  void main() {
    float lat = abs(vFlow.y);
    float yLat = vFlow.y * vFlow.z;
    float dist = length(cameraPosition - vPos);
    float depth = 0.85 * (1.0 - lat * lat * lat);
    float speed = mix(0.35, 1.9, max(0.0, 1.0 - lat * lat));
    float t = uTime / 3.0;

    float s0, s1, s2;
    vec2 p = vec2(vFlow.x, yLat);
    float e = 0.07;
    float h = flowField(p, speed, t, s0);
    float hx = flowField(p + vec2(e, 0.0), speed, t, s1);
    float hy = flowField(p + vec2(0.0, e), speed, t, s2);
    float calm = 1.0 / (1.0 + dist * 0.012);
    vec2 slope = vec2(h - hx, h - hy) / e * 0.17 * calm;
    // flow runs along +z, lateral along +x
    vec3 N = normalize(vec3(slope.y, 1.0, slope.x));

    vec3 V = normalize(cameraPosition - vPos);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y) + 0.02;
    vec3 sky = mix(vec3(0.52, 0.50, 0.40), vec3(0.22, 0.34, 0.42), smoothstep(0.0, 0.5, R.y));
    vec3 trees = vec3(0.022, 0.042, 0.020);
    float shoreShade = (1.0 - smoothstep(0.10, 0.46, R.y))
      * smoothstep(0.15, 0.95, lat + abs(R.x) * 0.5);
    vec3 refl = mix(sky, trees, shoreShade * 0.82);

    // clear mountain water: pebbles show in the shallows, turquoise where deeper
    float pebble = rNoise(vPos.xz * 3.1) * 0.5 + rNoise(vPos.xz * 7.3) * 0.5;
    vec3 bed = mix(vec3(0.105, 0.095, 0.068), vec3(0.265, 0.245, 0.180), pebble);
    vec3 deep = vec3(0.018, 0.118, 0.120);
    vec3 body = mix(bed, deep, smoothstep(0.08, 0.74, depth + (h - 0.5) * 0.12));

    float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 4.5);
    vec3 col = mix(body, refl, clamp(fres, 0.0, 0.9));

    vec3 H = normalize(uSun + V);
    float nh = max(dot(N, H), 0.0);
    col += vec3(1.0, 0.86, 0.62) * (pow(nh, 260.0) * 1.5 + pow(nh, 40.0) * 0.10);

    // white water: riffles over stones, lacy edges, boiling under the falls
    float riffleZone = smoothstep(0.50, 0.78, rNoise(vec2(vFlow.x * 0.035, 2.0)));
    float lace = smoothstep(0.66, 0.90, h * 0.74 + s0 * 0.40);
    // foam gathers in thin torn threads rather than solid patches
    float threads = smoothstep(0.80, 0.98, 1.0 - abs(h * 2.0 - 1.0) * 1.5);
    float grain = 0.45 + 0.55 * rNoise(vec2(vFlow.x * 5.0 - uTime * 4.0, yLat * 6.0));
    float foam = (lace * 0.7 + threads * s0 * 0.9) * (0.10 + riffleZone * 0.62) * grain
      * smoothstep(1.02, 0.7, lat);
    foam += smoothstep(0.84, 1.0, lat) * smoothstep(0.50, 0.80, h) * 0.26;
    float boil = smoothstep(0.34, 0.66,
      rFbm(vPos.xz * 0.09 + vec2(0.0, -uTime * 0.12)) + vFlow.w * 0.30);
    foam = max(foam, vFlow.w * boil);
    col = mix(col, vec3(0.82, 0.88, 0.90), clamp(foam, 0.0, 0.92));

    float alpha = clamp(mix(0.50, 0.97, smoothstep(0.03, 0.5, depth)) + fres * 0.4 + foam, 0.0, 1.0);
    alpha *= 1.0 - smoothstep(1.06, 1.16, lat);

    float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
