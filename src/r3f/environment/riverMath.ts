// ============================================================
// Mountain river: course, width, water level and the glade it runs past.
//
// The river springs from the waterfall on the distant northern massif,
// comes down one long valley and passes the picnic glade on its way south.
// Its centreline is a plain function x = riverCenterX(z), so the CPU
// (terrain, tree placement, animals) and the shaders (terrain cut-out,
// grass, scorch decal) can all test "am I in the river?" with the same
// few lines of maths.
// ============================================================

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Z of the plunge pool rim; the river proper starts here. */
export const RIVER_SOURCE_Z = -1165;
/** Southern end: the river leaves the modelled terrain. */
export const RIVER_MOUTH_Z = 1396;

/** Water level beside the picnic glade (z = 100). */
const GLADE_WATER_Y = 4.2;

export function riverCenterX(z: number): number {
  const d = 100 - z;
  // long straight valley upstream (keeps the falls in sight from the glade),
  // turning gently away from the access road downstream
  const spine = 18.5 + 0.11 * d + 0.21 * (Math.sqrt(d * d + 625) - 25);
  const meander =
    smoothstep(40, 220, Math.abs(d)) * (1 - smoothstep(880, 1080, d));
  return spine + meander * (6.5 * Math.sin(z * 0.019 + 0.8) + 2.8 * Math.sin(z * 0.047));
}

export function riverHalfWidth(z: number): number {
  return (
    4.3 +
    0.0045 * Math.max(0, 60 - z) +
    0.45 * Math.sin(z * 0.083) * smoothstep(30, 90, Math.abs(100 - z)) +
    62 * (1 - smoothstep(-1080, -990, z)) // plunge pool under the falls
  );
}

export function riverWaterY(z: number): number {
  const d = 100 - z;
  if (d >= 0) return GLADE_WATER_Y + 0.012 * d + 0.006 * Math.max(0, d - 40);
  return GLADE_WATER_Y + 0.01 * Math.max(-80, d) + 0.0022 * Math.min(0, d + 80);
}

/** Sideways distance (along x) from the river centreline. */
export function riverLateral(x: number, z: number): number {
  return Math.abs(x - riverCenterX(z));
}

/** Metres from the water's edge; negative inside the river. */
export function distanceToRiverBank(x: number, z: number): number {
  return riverLateral(x, z) - riverHalfWidth(z);
}

/** Pushes a ground point out of the river onto the nearer bank. */
export function pushOutOfRiver(x: number, z: number, pad: number): number {
  const cx = riverCenterX(z);
  const minR = riverHalfWidth(z) + pad;
  const dx = x - cx;
  if (Math.abs(dx) >= minR) return x;
  return cx + (dx < 0 ? -minR : minR);
}

/** How far the bank slopes down to the water, measured outward from the edge. */
export const RIVER_BANK_WIDTH = 2.2;
const RIVER_DEPTH = 0.85;

/**
 * Applies the river channel to a ground height: the bank slopes to the
 * water line, then the bed bowls out beneath it.
 */
export function carveRiverChannel(base: number, x: number, z: number): number {
  const lat = riverLateral(x, z);
  const w = riverHalfWidth(z);
  if (lat >= w + RIVER_BANK_WIDTH) return base;
  const y = riverWaterY(z);
  if (lat <= w) {
    const r = lat / w;
    return y - RIVER_DEPTH * (1 - r * r * r) - 0.02;
  }
  return y - 0.02 + (base - y + 0.02) * smoothstep(0, RIVER_BANK_WIDTH, lat - w);
}

// ── Picnic glade ────────────────────────────────────────────
// The camp sits on an evenly sloping meadow. A true plane is reproduced
// exactly by the coarse terrain triangles, so nothing placed on it can
// hover above (or sink into) the ground that is drawn.
export function gladePlaneY(x: number, z: number): number {
  return 5.42 - 0.042 * (x - 4) - 0.012 * (z - 98);
}

export function gladeWeight(x: number, z: number): number {
  return 1 - smoothstep(34, 74, Math.hypot(x - 3, z - 103));
}

/** Blends the surrounding hills into the river's valley floor. */
export function applyRiverValley(raw: number, x: number, z: number): number {
  const lat = riverLateral(x, z);
  const w = riverHalfWidth(z);
  const over = Math.max(0, lat - w);
  const floorY = riverWaterY(z) + 0.6 + over * 0.018;
  const reach = 26 + Math.min(150, 5 * Math.abs(raw - floorY));
  if (over >= 6 + reach) return raw;
  return floorY + (raw - floorY) * smoothstep(6, 6 + reach, over);
}

/** GLSL twins of the functions above. */
export const RIVER_GLSL = /* glsl */ `
  float riverCx(float z) {
    float d = 100.0 - z;
    float spine = 18.5 + 0.11 * d + 0.21 * (sqrt(d * d + 625.0) - 25.0);
    float m = smoothstep(40.0, 220.0, abs(d)) * (1.0 - smoothstep(880.0, 1080.0, d));
    return spine + m * (6.5 * sin(z * 0.019 + 0.8) + 2.8 * sin(z * 0.047));
  }
  float riverHw(float z) {
    return 4.3 + 0.0045 * max(0.0, 60.0 - z)
      + 0.45 * sin(z * 0.083) * smoothstep(30.0, 90.0, abs(100.0 - z))
      + 62.0 * (1.0 - smoothstep(-1080.0, -990.0, z));
  }
  // metres from the water's edge, negative inside the river
  float riverBank(vec2 xz) {
    return abs(xz.x - riverCx(xz.y)) - riverHw(xz.y);
  }
`;

// ── Waterfall / massif anchor ───────────────────────────────
export const FALLS_X = riverCenterX(-1080);
export const FALLS_FRONT_Z = -1088;
export const FALLS_BASE_Y = riverWaterY(-1090);
export const FALLS_HEIGHT = 185;
export const FALLS_CREST_Y = FALLS_BASE_Y + FALLS_HEIGHT;
/** Half width of the falling water. */
export const FALLS_HALF_WIDTH = 72;

export function fallsCrestHeight(dx: number): number {
  return FALLS_CREST_Y + Math.sin(dx * 0.21) * 0.5 + Math.sin(dx * 0.083 + 1) * 0.7;
}

/** Still water just behind the lip of the falls: the helicopter fills its bucket here. */
export const FALLS_HEAD_POOL: [number, number, number] = [
  FALLS_X,
  fallsCrestHeight(0) + 0.35,
  FALLS_FRONT_Z - 62 - 34,
];
