// ============================================================
// Procedural Soft Swirling Smoke Sprite Texture
// Uses higher-contrast cloud density wisps with smooth Gaussian
// envelope so GPU shader UV-warping creates billowing layers cleanly.
// ============================================================

import { CanvasTexture, ClampToEdgeWrapping, SRGBColorSpace } from 'three';
import { createSeededRng } from '@/r3f/environment/terrainMath';

let cachedSmokeTex: CanvasTexture | null = null;

export function getSmokeSpriteTexture(): CanvasTexture {
  if (cachedSmokeTex) return cachedSmokeTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D context unavailable for smoke sprite texture');
  }

  ctx.clearRect(0, 0, size, size);
  const rng = createSeededRng(6502);

  // Sculpted turbulent puffs with varied internal shading contrast (no uniform flat blob)
  for (let i = 0; i < 72; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.pow(rng(), 0.78) * size * 0.23;
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist;
    const rad = size * (0.14 + rng() * 0.2);

    const verticalBias = cy < size * 0.48 ? 38 : -18;
    const lum = Math.max(115, Math.min(242, Math.round(184 + verticalBias + (rng() - 0.5) * 34)));
    const alpha = 0.16 + rng() * 0.15;

    const grad = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
    grad.addColorStop(0, `rgba(${lum}, ${lum}, ${lum}, ${alpha})`);
    grad.addColorStop(0.5, `rgba(${lum - 14}, ${lum - 14}, ${lum - 10}, ${alpha * 0.62})`);
    grad.addColorStop(1, `rgba(${lum - 26}, ${lum - 26}, ${lum - 22}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft outer radial falloff preventing quad seams under UV distortion
  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const idx = (y * size + x) * 4;
      if (r >= 0.94) {
        d[idx + 3] = 0;
      } else if (r > 0.48) {
        const edgeFade = 1 - (r - 0.48) / 0.46;
        d[idx + 3] = Math.round(d[idx + 3] * edgeFade * edgeFade * edgeFade);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new CanvasTexture(canvas);
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSmokeTex = tex;
  return tex;
}

export function disposeFireTextures(): void {
  if (cachedSmokeTex) {
    cachedSmokeTex.dispose();
    cachedSmokeTex = null;
  }
}
