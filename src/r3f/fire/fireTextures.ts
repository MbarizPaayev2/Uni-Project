// ============================================================
// Procedural Soft Swirling Smoke Sprite Texture
// Uses Worker-computed RGBA DataTexture (zero main-thread Canvas2D
// getImageData GPU readback stall) with a fast 128x128 typed-array fallback.
// ============================================================

import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  UnsignedByteType,
} from 'three';
import { createSeededRng } from '@/r3f/environment/terrainMath';

let cachedSmokeTex: Texture | null = null;

function createDataTextureFromRGBA(rgba: Uint8Array, size: number): DataTexture {
  const tex = new DataTexture(
    rgba as unknown as BufferSource,
    size,
    size,
    RGBAFormat,
    UnsignedByteType
  );
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = true;
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildPureTypedSmokeSpriteRGBA(size: number): Uint8Array {
  const rng = createSeededRng(6502);
  const premulR = new Float32Array(size * size);
  const premulG = new Float32Array(size * size);
  const premulB = new Float32Array(size * size);
  const premulA = new Float32Array(size * size);

  for (let i = 0; i < 72; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.pow(rng(), 0.78) * size * 0.23;
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist;
    const rad = size * (0.14 + rng() * 0.2);

    const verticalBias = cy < size * 0.48 ? 38 : -18;
    const lum = Math.max(115, Math.min(242, Math.round(184 + verticalBias + (rng() - 0.5) * 34)));
    const baseAlpha = 0.16 + rng() * 0.15;

    const minX = Math.max(0, Math.floor(cx - rad));
    const maxX = Math.min(size - 1, Math.ceil(cx + rad));
    const minY = Math.max(0, Math.floor(cy - rad));
    const maxY = Math.min(size - 1, Math.ceil(cy + rad));

    const c0 = lum / 255;
    const c1 = (lum - 14) / 255;
    const c2 = (lum - 10) / 255;
    const c3 = (lum - 26) / 255;
    const c4 = (lum - 22) / 255;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const t = Math.hypot(dx, dy) / rad;
        if (t >= 1) continue;

        let sr = c0;
        let sg = c0;
        let sb = c0;
        let sa = baseAlpha;
        if (t > 0.5) {
          const k = (t - 0.5) / 0.5;
          sr = c1 + (c3 - c1) * k;
          sg = c1 + (c3 - c1) * k;
          sb = c2 + (c4 - c2) * k;
          sa = baseAlpha * 0.62 * (1 - k);
        } else if (t > 0.05) {
          const k = (t - 0.05) / 0.45;
          sr = c0 + (c1 - c0) * k;
          sg = c0 + (c1 - c0) * k;
          sb = c0 + (c2 - c0) * k;
          sa = baseAlpha * (1 - 0.38 * k);
        }

        const pIdx = y * size + x;
        const omt = 1 - sa;
        premulR[pIdx] = sr * sa + premulR[pIdx] * omt;
        premulG[pIdx] = sg * sa + premulG[pIdx] * omt;
        premulB[pIdx] = sb * sa + premulB[pIdx] * omt;
        premulA[pIdx] = sa + premulA[pIdx] * omt;
      }
    }
  }

  const rgba = new Uint8Array(size * size * 4);
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);
      const pIdx = y * size + x;
      const idx = pIdx * 4;
      const a = premulA[pIdx];
      if (r >= 0.94 || a <= 0.0001) continue;

      let outAlpha = a;
      if (r > 0.48) {
        const edgeFade = 1 - (r - 0.48) / 0.46;
        outAlpha *= edgeFade * edgeFade * edgeFade;
      }
      rgba[idx] = Math.min(255, Math.round((premulR[pIdx] / a) * 255));
      rgba[idx + 1] = Math.min(255, Math.round((premulG[pIdx] / a) * 255));
      rgba[idx + 2] = Math.min(255, Math.round((premulB[pIdx] / a) * 255));
      rgba[idx + 3] = Math.min(255, Math.round(outAlpha * 255));
    }
  }
  return rgba;
}

export function hydrateSmokeSpriteTexture(rgba: Uint8Array, size: number): Texture {
  if (cachedSmokeTex) return cachedSmokeTex;
  cachedSmokeTex = createDataTextureFromRGBA(rgba, size);
  return cachedSmokeTex;
}

export function getSmokeSpriteTexture(): Texture {
  if (cachedSmokeTex) return cachedSmokeTex;
  // Fast 128x128 pure TypedArray fallback (< 3 ms, zero Canvas2D getImageData stall)
  const size = 128;
  cachedSmokeTex = createDataTextureFromRGBA(buildPureTypedSmokeSpriteRGBA(size), size);
  return cachedSmokeTex;
}

export function disposeFireTextures(): void {
  if (cachedSmokeTex) {
    cachedSmokeTex.dispose();
    cachedSmokeTex = null;
  }
}
