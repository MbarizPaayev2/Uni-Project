// ============================================================
// The look of the film: light, colour and lens for every moment. One table,
// so the whole picture can be read (and changed) like a colour script.
// Story seconds; sequences cut into the story bring their own line.
// ============================================================

export interface Look {
  /** Tone-mapping exposure. */
  exposure: number;
  /** Multipliers on the sun and on the sky light. */
  sun: number;
  sky: number;
  /** Colour of the shadows and of the bright parts (1,1,1 = untouched). */
  shadows: [number, number, number];
  lights: [number, number, number];
  /** Opens up the darkest parts, 0..1. */
  lift: number;
  contrast: number;
  saturation: number;
  /** Glow around bright things. */
  bloom: number;
  /** Softness towards the edge of the frame, like a fast lens. */
  edgeBlur: number;
  vignette: number;
  /** Film grain. */
  grain: number;
  /** Shimmering hot air. */
  heat: number;
  /** Hand-held movement of the camera. */
  hand: number;
}

const DAY: Look = {
  exposure: 1.72, sun: 1.12, sky: 1.9,
  shadows: [0.97, 1.0, 1.06], lights: [1.04, 1.01, 0.94],
  lift: 0.75, contrast: 1.04, saturation: 1.12, bloom: 0.32, edgeBlur: 0.35, vignette: 0.28, grain: 0.028, heat: 0, hand: 0.25,
};
const with_ = (l: Partial<Look>, base: Look = DAY): Look => ({ ...base, ...l });

const DUSK = with_({
  lift: 0.55,
  exposure: 1.42, sun: 1.05, sky: 1.45, shadows: [0.95, 0.98, 1.08], lights: [1.09, 1.0, 0.86], bloom: 0.42, vignette: 0.36,
});
const FIRE = with_({
  lift: 0.3,
  exposure: 1.2, sun: 0.95, sky: 1.1, shadows: [1.02, 0.97, 1.0], lights: [1.07, 1.0, 0.9], contrast: 1.1, saturation: 1.06,
  bloom: 0.72, edgeBlur: 0.45, vignette: 0.42, grain: 0.042, heat: 0.75, hand: 0.8,
});
const RESCUE = with_({ lift: 0.5, exposure: 1.36, sky: 1.4, bloom: 0.5, heat: 0.25, hand: 0.5, vignette: 0.36, contrast: 1.08, saturation: 1.06 });
const ASH = with_({
  lift: 0.7,
  exposure: 1.55, sun: 0.95, sky: 1.75, shadows: [0.96, 0.99, 1.07], lights: [1.0, 1.0, 1.0], saturation: 0.78, contrast: 1.02,
  bloom: 0.26, edgeBlur: 0.3, vignette: 0.34, grain: 0.034, heat: 0, hand: 0.35,
});

/** New life: warm light on the ash, greens come back. */
const RENEWAL = with_({
  exposure: 1.92, sun: 1.22, sky: 2.1, lift: 0.9, lights: [1.07, 1.02, 0.9], saturation: 1.2, bloom: 0.42, edgeBlur: 0.6, vignette: 0.34, hand: 0.06,
});

/** The same light from down in the black ash, which swallows most of it. */
const SPROUT = with_({ exposure: 2.7, sky: 2.9, lift: 1.35, edgeBlur: 0.8 }, RENEWAL);

/** [story second, look]; neighbours blend, two equal times make a hard change on a cut. */
const SCRIPT: ReadonlyArray<[number, Look]> = [
  [0, with_({ exposure: 1.36, sky: 1.25, hand: 0, lights: [1.07, 1.01, 0.92], edgeBlur: 0.15 })],
  [8.6, with_({ exposure: 1.36, sky: 1.25, hand: 0, lights: [1.07, 1.01, 0.92], edgeBlur: 0.15 })],
  [8.6, with_({ hand: 0.1 })],
  [43.6, DAY],
  [60, with_({ lights: [1.07, 1.01, 0.9] })],
  [76, with_({ exposure: 1.62, lights: [1.1, 1.0, 0.86] })],
  [92, DUSK],
  [101, with_({ exposure: 1.4, bloom: 0.6, hand: 0.4, edgeBlur: 0.7 }, DUSK)],
  [110, with_({ bloom: 0.66, hand: 0.55 }, FIRE)],
  [122, FIRE],
  [131.4, with_({ hand: 1 }, FIRE)],
  [131.4, with_({ exposure: 1.28, hand: 0.3, heat: 0.35, edgeBlur: 0.2 }, FIRE)],
  [146.8, with_({ exposure: 1.28, hand: 0.15, heat: 0.15, edgeBlur: 0.1 }, FIRE)],
  [146.8, with_({ hand: 0.6 }, RESCUE)],
  [160.9, with_({ hand: 0.2 }, RESCUE)],
  [160.9, with_({ hand: 0.35, heat: 0.5, exposure: 1.28 }, RESCUE)],
  [167.4, with_({ hand: 0.35, heat: 0.4 }, RESCUE)],
  [175.5, with_({ exposure: 1.5 }, RESCUE)],
  [178.5, ASH],
  [179.8, ASH],
  [179.8, SPROUT],
  [183.0, RENEWAL],
  [190, with_({ hand: 0.05 }, RENEWAL)],
  [197, with_({ hand: 0 }, RENEWAL)],
  [200, with_({ exposure: 1.14, sun: 1, sky: 1, shadows: [1, 1, 1], lights: [1, 1, 1], lift: 0, contrast: 1, saturation: 1, bloom: 0, edgeBlur: 0, vignette: 0, grain: 0, heat: 0, hand: 0 })],
];

const SCOUTS = with_({ exposure: 1.4, sky: 1.5, bloom: 0.6, hand: 1.1, lights: [1.08, 1.0, 0.88], edgeBlur: 0.55 }, RESCUE);
const RELIEF = with_({ exposure: 1.95, sun: 1.1, sky: 2.25, lift: 0.95, saturation: 1.0, hand: 0.45, edgeBlur: 0.5 }, ASH);
const WATER = with_({ exposure: 2.45, sky: 2.7, lift: 1.25, hand: 0.25, saturation: 1.02, edgeBlur: 0.6, lights: [1.04, 1.01, 0.95] }, RELIEF);

const m = (a: number, b: number, k: number) => a + (b - a) * k;
const m3 = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [
  m(a[0], b[0], k), m(a[1], b[1], k), m(a[2], b[2], k),
];

function blend(a: Look, b: Look, k: number): Look {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    exposure: m(a.exposure, b.exposure, k), sun: m(a.sun, b.sun, k), sky: m(a.sky, b.sky, k),
    shadows: m3(a.shadows, b.shadows, k), lights: m3(a.lights, b.lights, k),
    lift: m(a.lift, b.lift, k), contrast: m(a.contrast, b.contrast, k), saturation: m(a.saturation, b.saturation, k),
    bloom: m(a.bloom, b.bloom, k), edgeBlur: m(a.edgeBlur, b.edgeBlur, k), vignette: m(a.vignette, b.vignette, k),
    grain: m(a.grain, b.grain, k), heat: m(a.heat, b.heat, k), hand: m(a.hand, b.hand, k),
  };
}

export function evaluateLook(story: number, sequence: 'scouts' | 'relief' | 'water' | 'renewal' | null): Look {
  if (sequence === 'scouts') return SCOUTS;
  if (sequence === 'relief') return RELIEF;
  if (sequence === 'water') return WATER;
  if (sequence === 'renewal') return SPROUT;
  let i = 0;
  while (i < SCRIPT.length - 2 && story >= SCRIPT[i + 1][0]) i++;
  const [t0, a] = SCRIPT[i];
  const [t1, b] = SCRIPT[i + 1];
  return t1 <= t0 ? b : blend(a, b, Math.max(0, Math.min(1, (story - t0) / (t1 - t0))));
}

/** Written by the director every frame, read by the lens and by the forest's lights. */
export const cinematicLook: { active: boolean; look: Look } = { active: false, look: DAY };
