// ============================================================
// Mountain rescue base: the terrace, helipad, hangar and watch tower of
// mountainBase.ts plus the operations cabin and radio mast of
// /models/mountain_station.glb standing on it.
// ============================================================

import {
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';
import { buildMountainBase } from './mountainBase';
import { buildDetailedFireTruck } from './vehicleModels';

/** Parts of the GLB replaced by the larger terrace and helipad. */
const REPLACED_PARTS =
  /^(Helipad|ConcreteComplexApron|ApronCurbs|ApronExpansionJoints|PerimeterGuardrails|RetainingStonePlinth|SafetyYellowBollards)/;
const CABIN_OFFSET: [number, number, number] = [-13, -0.12, -8];

export interface MountainStationAssembly {
  root: Group;
  towerBeaconMat: MeshStandardMaterial;
  watchBeaconMat: MeshStandardMaterial;
  padBeaconMat: MeshStandardMaterial;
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

  const base = buildMountainBase();
  root.add(base.group);

  const model = cloneIsolatedGLTF(stationGltf, true);
  model.position.set(...CABIN_OFFSET);
  const replaced: Object3D[] = [];
  model.traverse((obj) => {
    if (REPLACED_PARTS.test(obj.name)) replaced.push(obj);
  });
  replaced.forEach((obj) => obj.removeFromParent());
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

  return {
    root,
    towerBeaconMat,
    watchBeaconMat: base.towerBeaconMat,
    padBeaconMat: base.padBeaconMat,
  };
}

export async function loadMountainStation(): Promise<MountainStationAssembly | null> {
  const stationGltf = await loadCinematicGLTF('/models/mountain_station.glb');
  if (!stationGltf) return null;
  const station = buildMountainStation(stationGltf);
  // A third engine stays on the base
  const truckGltf = await loadCinematicGLTF('/models/fire_engine.glb');
  if (truckGltf) {
    const { root } = buildDetailedFireTruck(truckGltf);
    root.position.set(-6.7, 0, -5.2);
    root.rotation.y = 0.04;
    station.root.add(root);
  }
  return station;
}
