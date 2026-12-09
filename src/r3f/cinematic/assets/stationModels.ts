// ============================================================
// Mountain Forest Monitoring Radio Station & Civil Defense 112
// Emergency Aviation Base (/models/mountain_station.glb)
//   - Reinforced concrete terrace + stone retaining plinth (-1.8 m)
//   - Forest monitoring operations cabin + SW console glow + solar/weather gear
//   - 24 m ICAO red/white steel lattice tower + microwave dishes + TowerBeaconRed
//   - Octagonal 13.5 m Civil Defense 112 helipad + HelipadBeacons + 4,000 L tank
// ============================================================

import {
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';

/**
 * Local offset from the MountainStationComplex origin (0, 0, 0) to the exact
 * center top surface of the octagonal concrete helipad deck (+y = 0.22 m).
 */
export const STATION_HELIPAD_LOCAL_OFFSET: [number, number, number] = [9.5, 0.22, 2.0];

export interface MountainStationAssembly {
  root: Group;
  towerBeaconMat: MeshStandardMaterial;
  padBeaconMat: MeshStandardMaterial;
  beaconLights: Object3D[];
}

function findMaterialByName(root: Object3D, namePrefix: string): MeshStandardMaterial | null {
  let found: MeshStandardMaterial | null = null;
  root.traverse((obj) => {
    if (found) return;
    const mesh = obj as Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat.name && mat.name.startsWith(namePrefix)) {
        found = mat as MeshStandardMaterial;
        return;
      }
    }
  });
  return found;
}

export function buildMountainStation(stationGltf: GLTF): MountainStationAssembly {
  const root = new Group();
  root.name = 'mountain-station-complex';

  const model = cloneIsolatedGLTF(stationGltf, true);
  root.add(model);

  const towerBeaconMat =
    findMaterialByName(model, 'StationBeaconRed') ??
    new MeshStandardMaterial({
      name: 'StationBeaconRed',
      color: '#ef4444',
      emissive: '#ff1e1e',
      emissiveIntensity: 3.5,
      roughness: 0.2,
    });

  const padBeaconMat =
    findMaterialByName(model, 'StationPadBeacon') ??
    new MeshStandardMaterial({
      name: 'StationPadBeacon',
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 2.8,
      roughness: 0.22,
    });

  const beaconLights: Object3D[] = [];
  model.traverse((obj) => {
    if (obj.name === 'TowerBeaconRed' || obj.name.startsWith('HelipadBeacons')) {
      beaconLights.push(obj);
    }
  });

  return {
    root,
    towerBeaconMat,
    padBeaconMat,
    beaconLights,
  };
}

export async function loadMountainStation(): Promise<MountainStationAssembly | null> {
  const stationGltf = await loadCinematicGLTF('/models/mountain_station.glb');
  if (!stationGltf) return null;
  return buildMountainStation(stationGltf);
}
