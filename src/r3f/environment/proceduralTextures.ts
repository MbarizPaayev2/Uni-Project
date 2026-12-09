// ============================================================
// Procedural Canvas Texture Suite (Zero External Dependencies)
// Generates tileable & alpha-cutout textures for:
//   - Forest floor (humus soil, pine needles, pebble flecks, moss)
//   - Tree bark (furrowed pine/oak vertical grain)
//   - Botanical foliage spray atlas (conifer needle sprays + broadleaf oak sprays)
//   - Forest floor fern / grass clump alpha spray
// ============================================================

import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearSRGBColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { createSeededRng } from './terrainMath';
import type { TexturePixelWorkerBuffers } from './forestWorkerTypes';
import { hydrateSmokeSpriteTexture } from '@/r3f/fire/fireTextures';

export interface MaterialTextureSet {
  groundMap: CanvasTexture;
  groundNormalMap: CanvasTexture;
  groundRoughnessMap: CanvasTexture;
  barkMap: CanvasTexture;
  barkNormalMap: CanvasTexture;
  /**
   * 512x512 RGBA botanical sprite atlas:
   * - Top half (UV.y 0.5..1.0): Pine/Spruce needle-branch sprays
   * - Bottom half (UV.y 0.0..0.5): Caucasus Oak serrated leaf-branch sprays
   */
  foliageMap: CanvasTexture;
  /** 256x256 RGBA forest fern & tussock grass frond cutout */
  fernMap: CanvasTexture;
}

let cachedSet: MaterialTextureSet | null = null;

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for procedural textures');
  }
  return [canvas, ctx];
}

function buildTileableHeightField(size: number, seed: number): Float32Array {
  const rng = createSeededRng(seed);
  const field = new Float32Array(size * size);

  for (let i = 0; i < 480; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const radius = 6 + rng() * 22;
    const amp = (rng() - 0.45) * 0.48;
    const rCeil = Math.ceil(radius);

    for (let dy = -rCeil; dy <= rCeil; dy++) {
      const py = ((Math.floor(cy) + dy) % size + size) % size;
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const px = ((Math.floor(cx) + dx) % size + size) % size;
        const dist = Math.hypot(dx, dy) / radius;
        if (dist < 1) {
          const w = 1 - dist * dist;
          field[py * size + px] += amp * w * w;
        }
      }
    }
  }

  for (let i = 0; i < size * size; i++) {
    field[i] += (rng() - 0.5) * 0.28;
  }

  return field;
}

function buildNormalCanvasFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const at = (x: number, y: number) =>
    height[((y % size + size) % size) * size + ((x % size + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;

      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  clamp = false
): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = clamp ? ClampToEdgeWrapping : RepeatWrapping;
  tex.wrapT = clamp ? ClampToEdgeWrapping : RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? SRGBColorSpace : LinearSRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildGroundTextures(): {
  groundMap: CanvasTexture;
  groundNormalMap: CanvasTexture;
  groundRoughnessMap: CanvasTexture;
} {
  const size = 512;
  const rng = createSeededRng(4109);
  const height = buildTileableHeightField(size, 4109);

  const [albedoCanvas, aCtx] = createCanvas(size);
  const aImg = aCtx.createImageData(size, size);

  const [roughCanvas, rCtx] = createCanvas(size);
  const rImg = rCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const h = height[i];
    const grain = (rng() - 0.5) * 26;
    const base = Math.max(145, Math.min(252, Math.round(210 + h * 50 + grain)));
    const warm = Math.max(135, Math.min(248, Math.round(base * (0.96 + rng() * 0.06))));

    const idx = i * 4;
    aImg.data[idx] = warm;
    aImg.data[idx + 1] = base;
    aImg.data[idx + 2] = Math.round(base * 0.88);
    aImg.data[idx + 3] = 255;

    const rough = Math.max(185, Math.min(255, Math.round(230 - h * 30)));
    rImg.data[idx] = rough;
    rImg.data[idx + 1] = rough;
    rImg.data[idx + 2] = rough;
    rImg.data[idx + 3] = 255;
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Tile-wrapped pine needles, dry twigs, fallen leaves & gravel pebbles
  aCtx.lineCap = 'round';
  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        fn(ox, oy);
      }
    }
  };

  // Dry leaves / soil humus flecks
  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 2 + rng() * 4.5;
    const ry = 1.2 + rng() * 2.5;
    const angle = rng() * Math.PI * 2;
    const tone = 110 + Math.floor(rng() * 75);
    aCtx.fillStyle = `rgba(${tone + 35}, ${tone + 12}, ${Math.max(40, tone - 35)}, 0.42)`;
    drawWrapped((ox, oy) => {
      const sx = x + ox;
      const sy = y + oy;
      if (sx < -12 || sx > size + 12 || sy < -12 || sy > size + 12) return;
      aCtx.save();
      aCtx.translate(sx, sy);
      aCtx.rotate(angle);
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();
    });
  }

  // Fallen pine needles & small twigs
  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const angle = rng() * Math.PI * 2;
    const len = 4 + rng() * 10;
    const shade = 115 + Math.floor(rng() * 80);
    aCtx.strokeStyle = `rgba(${shade + 22}, ${shade + 8}, ${Math.max(38, shade - 30)}, 0.52)`;
    aCtx.lineWidth = 0.7 + rng() * 1.0;

    drawWrapped((ox, oy) => {
      const sx = x + ox;
      const sy = y + oy;
      if (sx < -16 || sx > size + 16 || sy < -16 || sy > size + 16) return;
      aCtx.beginPath();
      aCtx.moveTo(sx, sy);
      aCtx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
      aCtx.stroke();
    });
  }

  // Tiny pebbles / gravel grains
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.2;
    const c = 155 + Math.floor(rng() * 65);
    aCtx.fillStyle = `rgba(${c}, ${c - 4}, ${c - 10}, 0.55)`;
    drawWrapped((ox, oy) => {
      const sx = x + ox;
      const sy = y + oy;
      if (sx < -8 || sx > size + 8 || sy < -8 || sy > size + 8) return;
      aCtx.beginPath();
      aCtx.arc(sx, sy, r, 0, Math.PI * 2);
      aCtx.fill();
    });
  }

  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.6);

  return {
    groundMap: configureTexture(albedoCanvas, 58, 58, true),
    groundNormalMap: configureTexture(normalCanvas, 58, 58, false),
    groundRoughnessMap: configureTexture(roughCanvas, 58, 58, false),
  };
}

function buildBarkTextures(): {
  barkMap: CanvasTexture;
  barkNormalMap: CanvasTexture;
} {
  const size = 256;
  const rng = createSeededRng(7723);
  const height = new Float32Array(size * size);

  const colPhase = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    colPhase[x] =
      Math.sin((x / size) * Math.PI * 18) * 0.45 +
      Math.sin((x / size) * Math.PI * 44 + 1.3) * 0.25 +
      (rng() - 0.5) * 0.22;
  }

  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const wave = Math.sin((y / size) * Math.PI * 6) * 2.4;
    for (let x = 0; x < size; x++) {
      const sampleX = ((Math.round(x + wave) % size) + size) % size;
      const crack = Math.sin((y / size) * Math.PI * 24 + sampleX * 0.2) * 0.16;
      const h = colPhase[sampleX] + crack + (rng() - 0.5) * 0.16;
      const idx = y * size + x;
      height[idx] = h;

      const v = Math.max(0.3, Math.min(1.0, 0.74 + h * 0.35));
      const p = idx * 4;
      img.data[p] = Math.round(148 * v);
      img.data[p + 1] = Math.round(122 * v);
      img.data[p + 2] = Math.round(98 * v);
      img.data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 3.0);

  return {
    barkMap: configureTexture(canvas, 2, 4, true),
    barkNormalMap: configureTexture(normalCanvas, 2, 4, false),
  };
}

/**
 * Builds a 512x512 RGBA botanical sprite atlas:
 * - Upper region (Y: 0..256 Canvas / V: 0.5..1.0 Three): Pine & Spruce needle spray with serrated edges
 * - Lower region (Y: 256..512 Canvas / V: 0.0..0.5 Three): Broadleaf oak leaf spray with crisp gaps
 */
function buildFoliageCanvasSetup(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  rng: () => number;
  drawBranchStem: (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) => void;
} {
  const size = 512;
  const rng = createSeededRng(9127);
  const [canvas, ctx] = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  const drawBranchStem = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w0: number,
    w1: number
  ) => {
    ctx.strokeStyle = 'rgba(84, 66, 48, 0.96)';
    ctx.lineCap = 'round';
    ctx.lineWidth = (w0 + w1) * 0.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };

  return { canvas, ctx, rng, drawBranchStem };
}

function drawFoliageTopHalf(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  drawBranchStem: (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) => void
): void {
  drawBranchStem(256, 252, 256, 46, 8, 2.5);
  const subBranches: Array<[number, number, number, number]> = [
    [256, 214, 102, 168],
    [256, 206, 412, 162],
    [256, 166, 78, 108],
    [256, 160, 434, 102],
    [256, 122, 122, 68],
    [256, 118, 392, 64],
    [256, 82, 174, 34],
    [256, 82, 338, 32],
    [256, 52, 256, 16],
  ];
  for (const [x0, y0, x1, y1] of subBranches) {
    drawBranchStem(x0, y0, x1, y1, 4.5, 1.5);
  }

  const drawNeedleFan = (bx: number, by: number, dirAngle: number, radius: number, density: number) => {
    for (let i = 0; i < density; i++) {
      const spread = (rng() - 0.5) * 2.25;
      const a = dirAngle + spread;
      const len = radius * (0.48 + rng() * 0.58);
      const bright = rng();
      const r = Math.round(168 + bright * 68);
      const g = Math.round(192 + bright * 58);
      const b = Math.round(140 + bright * 46);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.96)`;
      ctx.lineWidth = 2.1 + rng() * 1.5;
      ctx.beginPath();
      ctx.moveTo(bx + (rng() - 0.5) * 14, by + (rng() - 0.5) * 12);
      ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
      ctx.stroke();
    }
  };

  for (const [x0, y0, x1, y1] of subBranches) {
    const dir = Math.atan2(y1 - y0, x1 - x0);
    for (let s = 0.2; s <= 1.0; s += 0.16) {
      const px = x0 + (x1 - x0) * s;
      const py = y0 + (y1 - y0) * s;
      drawNeedleFan(px, py, dir, 31 + (1 - s) * 16, 34);
    }
  }
  drawNeedleFan(256, 54, -Math.PI / 2, 42, 48);
  drawNeedleFan(256, 140, -Math.PI / 2, 36, 36);
}

function drawFoliageBottomHalf(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  drawBranchStem: (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) => void
): void {
  drawBranchStem(256, 504, 256, 372, 8, 3);
  const oakForks: Array<[number, number, number, number]> = [
    [256, 470, 126, 422],
    [256, 466, 388, 418],
    [256, 426, 86, 362],
    [256, 422, 426, 360],
    [256, 386, 168, 306],
    [256, 384, 346, 304],
    [256, 376, 256, 284],
  ];
  for (const [x0, y0, x1, y1] of oakForks) {
    drawBranchStem(x0, y0, x1, y1, 4.5, 1.5);
  }

  const drawOakLeaf = (cx: number, cy: number, angle: number, leafScale: number) => {
    const tone = rng();
    const r = Math.round(176 + tone * 68);
    const g = Math.round(196 + tone * 54);
    const b = Math.round(130 + tone * 45);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.98)`;
    ctx.beginPath();
    ctx.moveTo(0, -16 * leafScale);
    ctx.bezierCurveTo(10 * leafScale, -13 * leafScale, 15 * leafScale, -4 * leafScale, 9 * leafScale, 4 * leafScale);
    ctx.bezierCurveTo(12 * leafScale, 9 * leafScale, 7 * leafScale, 15 * leafScale, 0, 18 * leafScale);
    ctx.bezierCurveTo(-7 * leafScale, 15 * leafScale, -12 * leafScale, 9 * leafScale, -9 * leafScale, 4 * leafScale);
    ctx.bezierCurveTo(-15 * leafScale, -4 * leafScale, -10 * leafScale, -13 * leafScale, 0, -16 * leafScale);
    ctx.fill();
    ctx.strokeStyle = `rgba(${Math.round(r * 0.72)}, ${Math.round(g * 0.76)}, ${Math.round(b * 0.68)}, 0.75)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -12 * leafScale);
    ctx.lineTo(0, 15 * leafScale);
    ctx.stroke();
    ctx.restore();
  };

  for (const [x0, y0, x1, y1] of oakForks) {
    for (let s = 0.25; s <= 1.05; s += 0.14) {
      const lx = x0 + (x1 - x0) * s + (rng() - 0.5) * 44;
      const ly = y0 + (y1 - y0) * s + (rng() - 0.5) * 34;
      const clampedY = Math.max(272, Math.min(502, ly));
      const clampedX = Math.max(28, Math.min(484, lx));
      drawOakLeaf(clampedX, clampedY, rng() * Math.PI * 2, 0.85 + rng() * 0.75);
      drawOakLeaf(
        Math.max(28, Math.min(484, clampedX + (rng() - 0.5) * 30)),
        Math.max(272, Math.min(502, clampedY + (rng() - 0.5) * 26)),
        rng() * Math.PI * 2,
        0.75 + rng() * 0.7
      );
    }
  }
}

function buildFoliageTexture(): CanvasTexture {
  const { canvas, ctx, rng, drawBranchStem } = buildFoliageCanvasSetup();
  drawFoliageTopHalf(ctx, rng, drawBranchStem);
  drawFoliageBottomHalf(ctx, rng, drawBranchStem);
  return configureTexture(canvas, 1, 1, true, true);
}

async function buildFoliageTextureAsync(): Promise<CanvasTexture> {
  const { canvas, ctx, rng, drawBranchStem } = buildFoliageCanvasSetup();
  drawFoliageTopHalf(ctx, rng, drawBranchStem);
  await nextFrameYield();
  drawFoliageBottomHalf(ctx, rng, drawBranchStem);
  return configureTexture(canvas, 1, 1, true, true);
}

/**
 * 256x256 RGBA forest fern & tussock grass cluster cutout texture.
 */
function buildFernTexture(): CanvasTexture {
  const size = 256;
  const rng = createSeededRng(5381);
  const [canvas, ctx] = createCanvas(size);

  ctx.clearRect(0, 0, size, size);

  const fronds = 9;
  for (let f = 0; f < fronds; f++) {
    const spread = ((f / (fronds - 1)) - 0.5) * 1.95;
    const baseAngle = -Math.PI / 2 + spread;
    const len = 145 + rng() * 75;
    const curve = spread * 46;

    // Frond stem
    const startX = 128 + spread * 14;
    const startY = 248;
    const endX = startX + Math.cos(baseAngle) * len + curve;
    const endY = startY + Math.sin(baseAngle) * len;

    ctx.strokeStyle = 'rgba(130, 152, 92, 0.96)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(
      (startX + endX) * 0.5,
      (startY + endY) * 0.48,
      endX,
      endY
    );
    ctx.stroke();

    // Pinnate fern leaflets along frond curve
    const steps = 16;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const ctrlX = (startX + endX) * 0.5;
      const ctrlY = (startY + endY) * 0.48;
      const fx = omt * omt * startX + 2 * omt * t * ctrlX + t * t * endX;
      const fy = omt * omt * startY + 2 * omt * t * ctrlY + t * t * endY;
      const pinLen = (1 - t * 0.75) * (15 + rng() * 6);
      const bright = rng() * 48;
      ctx.fillStyle = `rgba(${Math.round(145 + bright)}, ${Math.round(174 + bright)}, ${Math.round(104 + bright * 0.5)}, 0.96)`;

      for (const side of [-1, 1]) {
        const a = baseAngle + side * (Math.PI * 0.42);
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(pinLen * 0.5, 0, pinLen * 0.55, 2.8 * (1 - t * 0.45), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  return configureTexture(canvas, 1, 1, true, true);
}

export function hasForestTexturesCached(): boolean {
  return cachedSet !== null;
}

function nextFrameYield(): Promise<void> {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve();
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function putRGBAOnCanvas(rgba: Uint8ClampedArray, size: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(size);
  const copy = new Uint8ClampedArray(rgba);
  const img = new ImageData(copy, size, size);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

async function buildGroundTexturesFromBuffers(
  groundSize: number,
  albedoRGBA: Uint8ClampedArray,
  roughRGBA: Uint8ClampedArray,
  normalRGBA: Uint8ClampedArray
): Promise<{
  groundMap: CanvasTexture;
  groundNormalMap: CanvasTexture;
  groundRoughnessMap: CanvasTexture;
}> {
  const rng = createSeededRng(4109);
  const albedoCanvas = putRGBAOnCanvas(albedoRGBA, groundSize);
  const aCtx = albedoCanvas.getContext('2d')!;
  const roughCanvas = putRGBAOnCanvas(roughRGBA, groundSize);
  const normalCanvas = putRGBAOnCanvas(normalRGBA, groundSize);

  // Discard unused height/pixel RNG advances to stay deterministic with original ground flecks
  const size = groundSize;
  for (let i = 0; i < 480; i++) {
    rng();
    rng();
    rng();
    rng();
  }
  for (let i = 0; i < size * size; i++) {
    rng();
    rng();
    rng();
  }

  aCtx.lineCap = 'round';
  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        fn(ox, oy);
      }
    }
  };

  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 2 + rng() * 4.5;
    const ry = 1.2 + rng() * 2.5;
    const angle = rng() * Math.PI * 2;
    const tone = 110 + Math.floor(rng() * 75);
    aCtx.fillStyle = `rgba(${tone + 35}, ${tone + 12}, ${Math.max(40, tone - 35)}, 0.42)`;
    drawWrapped((ox, oy) => {
      const sx = x + ox;
      const sy = y + oy;
      if (sx < -12 || sx > size + 12 || sy < -12 || sy > size + 12) return;
      aCtx.save();
      aCtx.translate(sx, sy);
      aCtx.rotate(angle);
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();
    });
    if (i === 299 || i === 599) await nextFrameYield();
  }

  await nextFrameYield();

  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const angle = rng() * Math.PI * 2;
    const len = 4 + rng() * 10;
    const shade = 115 + Math.floor(rng() * 80);
    aCtx.strokeStyle = `rgba(${shade + 22}, ${shade + 8}, ${Math.max(38, shade - 30)}, 0.52)`;
    aCtx.lineWidth = 0.7 + rng() * 1.0;

    drawWrapped((ox, oy) => {
      const sx = x + ox;
      const sy = y + oy;
      if (sx < -16 || sx > size + 16 || sy < -16 || sy > size + 16) return;
      aCtx.beginPath();
      aCtx.moveTo(sx, sy);
      aCtx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
      aCtx.stroke();
    });
    if (i > 0 && i % 800 === 0) await nextFrameYield();
  }

  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.2;
    const c = 155 + Math.floor(rng() * 65);
    aCtx.fillStyle = `rgba(${c}, ${c - 4}, ${c - 10}, 0.55)`;
    drawWrapped((ox, oy) => {
      const sx = x + ox;
      const sy = y + oy;
      if (sx < -8 || sx > size + 8 || sy < -8 || sy > size + 8) return;
      aCtx.beginPath();
      aCtx.arc(sx, sy, r, 0, Math.PI * 2);
      aCtx.fill();
    });
  }

  return {
    groundMap: configureTexture(albedoCanvas, 58, 58, true),
    groundNormalMap: configureTexture(normalCanvas, 58, 58, false),
    groundRoughnessMap: configureTexture(roughCanvas, 58, 58, false),
  };
}

async function buildGroundTexturesFallbackAsync(): Promise<{
  groundMap: CanvasTexture;
  groundNormalMap: CanvasTexture;
  groundRoughnessMap: CanvasTexture;
}> {
  const size = 512;
  const rng = createSeededRng(4109);
  const field = new Float32Array(size * size);

  for (let i = 0; i < 480; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const radius = 6 + rng() * 22;
    const amp = (rng() - 0.45) * 0.48;
    const rCeil = Math.ceil(radius);

    for (let dy = -rCeil; dy <= rCeil; dy++) {
      const py = ((Math.floor(cy) + dy) % size + size) % size;
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const px = ((Math.floor(cx) + dx) % size + size) % size;
        const dist = Math.hypot(dx, dy) / radius;
        if (dist < 1) {
          const w = 1 - dist * dist;
          field[py * size + px] += amp * w * w;
        }
      }
    }
    if (i === 239) await nextFrameYield();
  }

  for (let i = 0; i < size * size; i++) {
    field[i] += (rng() - 0.5) * 0.28;
  }
  await nextFrameYield();

  const albedoRGBA = new Uint8ClampedArray(size * size * 4);
  const roughRGBA = new Uint8ClampedArray(size * size * 4);
  const pxRng = createSeededRng(4109);
  for (let i = 0; i < 480; i++) {
    pxRng();
    pxRng();
    pxRng();
    pxRng();
  }
  for (let i = 0; i < size * size; i++) pxRng();

  for (let i = 0; i < size * size; i++) {
    const h = field[i];
    const grain = (pxRng() - 0.5) * 26;
    const base = Math.max(145, Math.min(252, Math.round(210 + h * 50 + grain)));
    const warm = Math.max(135, Math.min(248, Math.round(base * (0.96 + pxRng() * 0.06))));
    const idx = i * 4;
    albedoRGBA[idx] = warm;
    albedoRGBA[idx + 1] = base;
    albedoRGBA[idx + 2] = Math.round(base * 0.88);
    albedoRGBA[idx + 3] = 255;

    const rough = Math.max(185, Math.min(255, Math.round(230 - h * 30)));
    roughRGBA[idx] = rough;
    roughRGBA[idx + 1] = rough;
    roughRGBA[idx + 2] = rough;
    roughRGBA[idx + 3] = 255;
  }
  await nextFrameYield();

  const normalRGBA = new Uint8ClampedArray(size * size * 4);
  const at = (x: number, y: number) =>
    field[((y % size + size) % size) * size + ((x % size + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * 2.6;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * 2.6;
      const len = Math.hypot(dx, dy, 1.0) || 1;
      const idx = (y * size + x) * 4;
      normalRGBA[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normalRGBA[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normalRGBA[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      normalRGBA[idx + 3] = 255;
    }
    if (y === 255) await nextFrameYield();
  }

  return buildGroundTexturesFromBuffers(size, albedoRGBA, roughRGBA, normalRGBA);
}

/**
 * Incrementally constructs all 7 GPU-ready CanvasTextures across short rAF slices
 * using precomputed Worker pixel arrays when available.
 */
export async function buildForestTexturesIncremental(
  workerTex?: TexturePixelWorkerBuffers
): Promise<MaterialTextureSet> {
  if (cachedSet) return cachedSet;

  if (workerTex?.smokeSpriteRGBA) {
    hydrateSmokeSpriteTexture(workerTex.smokeSpriteRGBA, workerTex.smokeSize);
  }

  const ground = workerTex
    ? await buildGroundTexturesFromBuffers(
        workerTex.groundSize,
        workerTex.groundAlbedoRGBA,
        workerTex.groundRoughRGBA,
        workerTex.groundNormalRGBA
      )
    : await buildGroundTexturesFallbackAsync();

  await nextFrameYield();

  const bark = workerTex
    ? {
        barkMap: configureTexture(
          putRGBAOnCanvas(workerTex.barkAlbedoRGBA, workerTex.barkSize),
          2,
          4,
          true
        ),
        barkNormalMap: configureTexture(
          putRGBAOnCanvas(workerTex.barkNormalRGBA, workerTex.barkSize),
          2,
          4,
          false
        ),
      }
    : buildBarkTextures();

  await nextFrameYield();
  const foliageMap = await buildFoliageTextureAsync();

  await nextFrameYield();
  const fernMap = buildFernTexture();

  cachedSet = {
    ...ground,
    ...bark,
    foliageMap,
    fernMap,
  };
  return cachedSet;
}

export function getForestTextures(): MaterialTextureSet {
  if (cachedSet) return cachedSet;
  const ground = buildGroundTextures();
  const bark = buildBarkTextures();
  const foliageMap = buildFoliageTexture();
  const fernMap = buildFernTexture();

  cachedSet = {
    ...ground,
    ...bark,
    foliageMap,
    fernMap,
  };
  return cachedSet;
}

export function disposeForestTextures(): void {
  if (!cachedSet) return;
  cachedSet.groundMap.dispose();
  cachedSet.groundNormalMap.dispose();
  cachedSet.groundRoughnessMap.dispose();
  cachedSet.barkMap.dispose();
  cachedSet.barkNormalMap.dispose();
  cachedSet.foliageMap.dispose();
  cachedSet.fernMap.dispose();
  cachedSet = null;
}
