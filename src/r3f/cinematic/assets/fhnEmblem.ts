// The Ministry of Emergency Situations (FHN) emblem, shared by every vehicle,
// uniform and building that carries it.

import { MeshStandardMaterial, SRGBColorSpace, TextureLoader, type Texture } from 'three';

let emblem: Texture | null = null;

export function getFhnEmblemTexture(): Texture {
  if (!emblem) {
    emblem = new TextureLoader().load('/textures/fhn_emblem.webp');
    emblem.colorSpace = SRGBColorSpace;
    emblem.anisotropy = 8;
  }
  return emblem;
}

/** Sticker-like material: sits on a surface without z-fighting. */
export function createEmblemMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    name: 'FhnEmblem',
    map: getFhnEmblemTexture(),
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.5,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
}
