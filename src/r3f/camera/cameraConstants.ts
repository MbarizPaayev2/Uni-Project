import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';

// Scenic foreground clearing vista overlooking dense forested hills & distant ridges
export const DEFAULT_CAMERA_POSITION: [number, number, number] = [
  -14,
  sampleTerrainHeight(-14, 134) + 40,
  134,
];

export const DEFAULT_CAMERA_TARGET: [number, number, number] = [
  10,
  sampleTerrainHeight(10, -48) + 30,
  -48,
];
