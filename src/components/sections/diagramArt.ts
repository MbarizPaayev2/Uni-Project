// Shared drawing helpers for the hand-built SVG forest diagrams.

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const f1 = (n: number) => n.toFixed(1);

/** Irregular blob outline (shrubs, pine foliage clumps). */
export function blobPath(cx: number, cy: number, rx: number, ry: number, rnd: () => number, n = 16, jag = 0.22): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 - jag / 2 + rnd() * jag;
    pts.push(`${f1(cx + Math.cos(a) * rx * r)},${f1(cy + Math.sin(a) * ry * r)}`);
  }
  return `M${pts.join(' L')} Z`;
}

/** One drooping spruce branch tier: apex at the trunk, jagged needle fringe below. */
export function tierPath(cx: number, y: number, w0: number, h: number, rnd: () => number): string {
  const wl = w0 * (0.85 + rnd() * 0.3);
  const wr = w0 * (0.85 + rnd() * 0.3);
  const w = (wl + wr) / 2;
  cx += (wr - wl) / 2;
  const pts: string[] = [`${f1(cx)},${f1(y)}`];
  // right upper edge droops down to the tip
  pts.push(`${f1(cx + w * 0.55)},${f1(y + h * 0.42)}`);
  pts.push(`${f1(cx + w)},${f1(y + h * (0.86 + rnd() * 0.1))}`);
  // jagged lower fringe, right -> left
  const steps = Math.max(6, Math.round((w * 2) / 4.5));
  for (let i = 1; i < steps; i++) {
    const x = cx + w - (i / steps) * w * 2;
    const edge = Math.abs(x - cx) / w; // 0 at trunk, 1 at tip
    const base = 0.62 + edge * 0.22;
    const tooth = i % 2 === 0 ? 0.08 + rnd() * 0.22 : -0.04 + rnd() * 0.1;
    pts.push(`${f1(x)},${f1(y + h * (base + tooth))}`);
  }
  pts.push(`${f1(cx - w)},${f1(y + h * (0.86 + rnd() * 0.1))}`);
  pts.push(`${f1(cx - w * 0.55)},${f1(y + h * 0.42)}`);
  return `M${pts.join(' L')} Z`;
}

/** Teardrop flame tongue standing on (x, base). */
export function flamePath(x: number, base: number, w: number, h: number, lean: number): string {
  const tx = x + lean;
  return (
    `M${f1(x - w / 2)},${f1(base)} ` +
    `C${f1(x - w / 2)},${f1(base - h * 0.45)} ${f1(tx - w * 0.18)},${f1(base - h * 0.62)} ${f1(tx)},${f1(base - h)} ` +
    `C${f1(tx + w * 0.12)},${f1(base - h * 0.58)} ${f1(x + w / 2)},${f1(base - h * 0.42)} ${f1(x + w / 2)},${f1(base)} Z`
  );
}
