// ============================================================
// Environmental Prop Geometries (Rocks & Fallen Forest Logs)
// ============================================================

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  Vector3,
} from 'three';
import { createSeededRng } from './terrainMath';

export interface PropGeometrySet {
  rockBoulder: BufferGeometry;
  fallenLog: BufferGeometry;
}

let cachedProps: PropGeometrySet | null = null;

function buildRockGeometry(seed: number): BufferGeometry {
  const rng = createSeededRng(seed);
  const geom = new IcosahedronGeometry(1.0, 1);
  const nonIndexed = geom.toNonIndexed();

  // Deterministic rock facets via plane noise displacement
  const pos = nonIndexed.getAttribute('position') as BufferAttribute;
  const planes: Array<{ dir: Vector3; shift: number }> = [];
  for (let p = 0; p < 7; p++) {
    planes.push({
      dir: new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      shift: 0.72 + rng() * 0.45,
    });
  }

  const v = new Vector3();
  const colors = new Float32Array(pos.count * 3);
  const darkBase = new Color('#585952');
  const weatheredTop = new Color('#8a8679');
  const mossCrevice = new Color('#586942');

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    for (const pl of planes) {
      const dot = v.dot(pl.dir);
      if (dot > pl.shift * 0.42) {
        v.addScaledVector(pl.dir, -(dot - pl.shift * 0.42) * 0.55);
      }
    }
    v.x *= 1.25;
    v.y *= 0.76;
    v.z *= 1.05;
    pos.setXYZ(i, v.x, v.y, v.z);

    const hNorm = Math.max(0, Math.min(1, (v.y + 0.75) / 1.5));
    const c = new Color().copy(darkBase).lerp(weatheredTop, hNorm);
    if (v.y > 0.12 && rng() > 0.55) {
      c.lerp(mossCrevice, 0.25);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  nonIndexed.setAttribute('color', new BufferAttribute(colors, 3));
  nonIndexed.computeVertexNormals();
  geom.dispose();
  return nonIndexed;
}

function buildFallenLogGeometry(seed: number): BufferGeometry {
  const rng = createSeededRng(seed);
  // Horizontal along Z axis so orientation aligns naturally on terrain slope
  const geom = new CylinderGeometry(0.24, 0.34, 5.4, 7, 4, false);
  geom.rotateX(Math.PI / 2);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();

  const pos = nonIndexed.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const darkBark = new Color('#5a4738');
  const mossyTop = new Color('#667144');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bend = Math.sin((z / 5.4) * Math.PI) * 0.18;
    const jitter = (rng() - 0.5) * 0.03;
    pos.setXYZ(i, x + bend + jitter, y + jitter, z);

    const c = new Color().copy(darkBark);
    if (y > 0.08) {
      c.lerp(mossyTop, Math.min(0.45, (y - 0.08) * 1.8));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  nonIndexed.setAttribute('color', new BufferAttribute(colors, 3));
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function hasPropGeometriesCached(): boolean {
  return cachedProps !== null;
}

export async function buildPropGeometriesIncremental(): Promise<PropGeometrySet> {
  if (cachedProps) return cachedProps;
  const rockBoulder = buildRockGeometry(8801);
  if (typeof requestAnimationFrame !== 'undefined') {
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
  }
  const fallenLog = buildFallenLogGeometry(8802);
  cachedProps = { rockBoulder, fallenLog };
  return cachedProps;
}

export function getPropGeometries(): PropGeometrySet {
  if (cachedProps) return cachedProps;
  cachedProps = {
    rockBoulder: buildRockGeometry(8801),
    fallenLog: buildFallenLogGeometry(8802),
  };
  return cachedProps;
}

export function disposePropGeometries(): void {
  if (!cachedProps) return;
  cachedProps.rockBoulder.dispose();
  cachedProps.fallenLog.dispose();
  cachedProps = null;
}
