// ============================================================
// Production Blender 5.3 GLTF/GLB Fleet Loader & Articulated Rig Bindings:
//   - Family Silver SUV (/models/family_suv.glb): 4 steerable/rolling wheels,
//     4 hinged side doors (Door_FL/FR/RL/RR), lifting Tailgate, LED lights
//   - Euro 4x4 Fire Engine (/models/fire_engine.glb): 4-station 4x4 dual wheels,
//     hinged crew doors (Door_FL/FR/RL/RR), pulsing BeaconRed/BeaconBlue strobes
//   - Rescue 112 Helicopter (/models/helicopter.gltf + /models/bambi_bucket.glb):
//     Red/White rescue livery, centered main/tail rotors, pendulum Bambi bucket
// ============================================================

import {
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';
import { createEmblemMaterial } from './fhnEmblem';

export interface CarAssembly {
  root: Group;
  chassisTiltGroup: Group;
  wheelRollGroups: Object3D[];
  frontSteerPivots: Object3D[];
  doorPivots: {
    fl: Object3D | null;
    fr: Object3D | null;
    rl: Object3D | null;
    rr: Object3D | null;
  };
  tailgatePivot: Object3D | null;
  headLightMat: MeshStandardMaterial;
  tailLightMat: MeshStandardMaterial;
  wheelRadius: number;
}

export interface FireTruckAssembly {
  root: Group;
  wheels: Object3D[];
  doorPivots: {
    fl: Object3D | null;
    fr: Object3D | null;
    rl: Object3D | null;
    rr: Object3D | null;
  };
  beaconRedMat: MeshStandardMaterial;
  beaconBlueMat: MeshStandardMaterial;
  hoseConnectorLocal: [number, number, number];
  wheelRadius: number;
}

export interface HelicopterAssembly {
  root: Group;
  mainRotorPivot: Group;
  tailRotorPivot: Group;
  bucketRigGroup: Group;
  /** Unit-length line from the shackle up to the belly hook. */
  bucketLine: Mesh;
  /** The bucket itself, without its line. */
  bucketBody: Object3D | null;
  waterSurfaceObj: Object3D | null;
  dumpValveObj: Object3D | null;
  waterFullY: number;
}

export interface LoadedVehicleFleet {
  suv: CarAssembly;
  truck1: FireTruckAssembly;
  truck2: FireTruckAssembly;
  heli: HelicopterAssembly;
}

function findMaterialByName(root: Object3D, namePrefix: string): MeshStandardMaterial | null {
  let found: MeshStandardMaterial | null = null;
  root.traverse((obj) => {
    if (found) return;
    const m = obj as Mesh;
    if (!m.isMesh || !m.material) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (mat.name && mat.name.startsWith(namePrefix)) {
        found = mat as MeshStandardMaterial;
        return;
      }
    }
  });
  return found;
}

interface TrackedDisposables {
  geometries: Set<BufferGeometry>;
  materials: Set<Material>;
}

function createDisposableTracker(root: Object3D): TrackedDisposables {
  const tracker: TrackedDisposables = {
    geometries: new Set<BufferGeometry>(),
    materials: new Set<Material>(),
  };
  root.userData.__trackedDisposables = tracker;
  return tracker;
}

/**
 * Replaces mesh materials across `root` and disposes any overwritten per-instance
 * cloned/procedural materials that are no longer referenced in `root`.
 * Note: `cloneIsolatedGLTF` clones every material per mesh (`m.clone()`), so
 * disposing replaced materials here never touches `loadCinematicGLTF`'s cached
 * GLTF materials or shared GLTF textures across replays.
 */
function replaceMeshMaterials(
  root: Object3D,
  mapMaterial: (mat: Material, mesh: Mesh) => Material
): void {
  const replaced = new Set<Material>();
  const retained = new Set<Material>();

  root.traverse((obj) => {
    const m = obj as Mesh;
    if (!m.isMesh || !m.material) return;

    const prevMats = Array.isArray(m.material) ? m.material : [m.material];
    const nextMats = prevMats.map((mat) => mapMaterial(mat, m));

    for (const next of nextMats) {
      retained.add(next);
    }
    for (const prev of prevMats) {
      if (!nextMats.includes(prev)) {
        replaced.add(prev);
      }
    }

    m.material = nextMats.length === 1 ? nextMats[0] : nextMats;
  });

  for (const prev of replaced) {
    if (!retained.has(prev) && !prev.userData?.__sharedGltfMaterial) {
      prev.dispose();
    }
  }
}

export function disposeVehicleAssembly(root: Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.__sharedGltfGeometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat && !mat.userData?.__sharedGltfMaterial) {
          mat.dispose();
        }
      }
    }
  });

  const tracker = root.userData.__trackedDisposables as TrackedDisposables | undefined;
  if (tracker) {
    for (const geo of tracker.geometries) {
      if (!geo.userData?.__sharedGltfGeometry) geo.dispose();
    }
    for (const mat of tracker.materials) {
      if (!mat.userData?.__sharedGltfMaterial) mat.dispose();
    }
    tracker.geometries.clear();
    tracker.materials.clear();
  }
}

export function disposeVehicleFleet(fleet: LoadedVehicleFleet): void {
  disposeVehicleAssembly(fleet.suv.root);
  disposeVehicleAssembly(fleet.truck1.root);
  disposeVehicleAssembly(fleet.truck2.root);
  disposeVehicleAssembly(fleet.heli.root);
}

let cachedHeli112Tex: CanvasTexture | null = null;
function getHeli112Texture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedHeli112Tex) return cachedHeli112Tex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 96);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(46, 48, 18, Math.PI * 0.65, Math.PI * 1.35);
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('112', 74, 52);
  cachedHeli112Tex = new CanvasTexture(c);
  cachedHeli112Tex.colorSpace = SRGBColorSpace;
  return cachedHeli112Tex;
}

export function disposeVehicleTextureCache(): void {
  if (cachedHeli112Tex) {
    cachedHeli112Tex.dispose();
    cachedHeli112Tex = null;
  }
}

function upgradeAutomotiveMaterials(
  root: Object3D,
  paintColorHex: string | null,
  paintHints: string[],
  tracker?: TrackedDisposables,
  glass: { color: string; opacity: number } = { color: '#0e202c', opacity: 0.82 }
): void {
  let glassMat: MeshPhysicalMaterial | null = null;
  const getGlassMat = (): MeshPhysicalMaterial => {
    if (!glassMat) {
      glassMat = new MeshPhysicalMaterial({
        color: glass.color,
        roughness: 0.06,
        metalness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: glass.opacity,
        depthWrite: false,
      });
      tracker?.materials.add(glassMat);
    }
    return glassMat;
  };

  replaceMeshMaterials(root, (mat, obj) => {
    const objLower = obj.name.toLowerCase();
    const matLower = (mat.name || '').toLowerCase();
    if (
      objLower.includes('glass') ||
      objLower.includes('windshield') ||
      objLower.includes('window') ||
      matLower.includes('glass') ||
      matLower.includes('window')
    ) {
      return getGlassMat();
    }
    if (
      mat instanceof MeshStandardMaterial &&
      !matLower.includes('headlight') &&
      !matLower.includes('taillight') &&
      !matLower.includes('beacon') &&
      !matLower.includes('tire') &&
      !matLower.includes('rubber') &&
      paintHints.some((h) => matLower.includes(h))
    ) {
      const paintMat = new MeshPhysicalMaterial({
        color: paintColorHex ? paintColorHex : mat.color,
        roughness: 0.22,
        metalness: 0.35,
        clearcoat: 0.88,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.3,
      });
      tracker?.materials.add(paintMat);
      return paintMat;
    }
    return mat;
  });
}

export function buildDetailedSUV(suvGltf: GLTF): CarAssembly {
  const root = new Group();
  root.name = 'cinematic-family-suv';
  const tracker = createDisposableTracker(root);

  const chassisTiltGroup = new Group();
  root.add(chassisTiltGroup);

  const model = cloneIsolatedGLTF(suvGltf, true);
  // Clear glass: the family must be seen sitting inside
  upgradeAutomotiveMaterials(model, null, ['pearlsilver', 'paint'], tracker, {
    color: '#5f7d86',
    opacity: 0.2,
  });
  // The model has its wheel on the wrong side for Azerbaijan: move it to the left seat
  const wheel = model.getObjectByName('InteriorSteeringWheel');
  if (wheel) wheel.position.x += 0.82;
  chassisTiltGroup.add(model);

  const wheelRollGroups: Object3D[] = [];
  for (const wName of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    const w = model.getObjectByName(wName);
    if (w) wheelRollGroups.push(w);
  }

  const frontSteerPivots: Object3D[] = [];
  for (const sName of ['Steer_FL', 'Steer_FR']) {
    const sp = model.getObjectByName(sName);
    if (sp) frontSteerPivots.push(sp);
  }

  let headLightMat = findMaterialByName(model, 'SUVHeadlight');
  if (!headLightMat) {
    headLightMat = new MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fef08a',
      emissiveIntensity: 0.2,
    });
    tracker.materials.add(headLightMat);
  }
  let tailLightMat = findMaterialByName(model, 'SUVTaillight');
  if (!tailLightMat) {
    tailLightMat = new MeshStandardMaterial({
      color: '#991b1b',
      emissive: '#ef4444',
      emissiveIntensity: 0.25,
    });
    tracker.materials.add(tailLightMat);
  }

  return {
    root,
    chassisTiltGroup,
    wheelRollGroups,
    frontSteerPivots,
    doorPivots: {
      fl: model.getObjectByName('Door_FL') ?? null,
      fr: model.getObjectByName('Door_FR') ?? null,
      rl: model.getObjectByName('Door_RL') ?? null,
      rr: model.getObjectByName('Door_RR') ?? null,
    },
    tailgatePivot: model.getObjectByName('Tailgate') ?? null,
    headLightMat,
    tailLightMat,
    wheelRadius: 0.39,
  };
}

export function buildDetailedFireTruck(truckGltf: GLTF): FireTruckAssembly {
  const root = new Group();
  root.name = 'cinematic-euro-fire-engine';
  const tracker = createDisposableTracker(root);

  const model = cloneIsolatedGLTF(truckGltf, true);
  upgradeAutomotiveMaterials(model, null, ['emergencycrimson', 'paint'], tracker);
  root.add(model);

  const wheels: Object3D[] = [];
  for (const wName of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    const w = model.getObjectByName(wName);
    if (w) wheels.push(w);
  }

  // FHN emblem: large on both flanks, smaller on the crew doors (it swings with them)
  const emblemMat = createEmblemMaterial();
  tracker.materials.add(emblemMat);
  const badge = (parent: Object3D, size: number, x: number, y: number, z: number, side: number) => {
    const geo = new PlaneGeometry(size, size);
    tracker.geometries.add(geo);
    const mesh = new Mesh(geo, emblemMat);
    mesh.name = 'FhnEmblem';
    mesh.position.set(x, y, z);
    mesh.rotation.y = (side * Math.PI) / 2;
    parent.add(mesh);
  };
  for (const side of [-1, 1]) {
    badge(model, 1.1, side * 1.25, 1.88, -1.45, side);
    const door = model.getObjectByName(side < 0 ? 'Door_RL' : 'Door_RR');
    if (door) badge(door, 0.56, side * 0.02, -0.07, -0.56, side);
  }

  let beaconRedMat = findMaterialByName(model, 'BeaconRed');
  if (!beaconRedMat) {
    beaconRedMat = new MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 2.0,
    });
    tracker.materials.add(beaconRedMat);
  }
  let beaconBlueMat = findMaterialByName(model, 'BeaconBlue');
  if (!beaconBlueMat) {
    beaconBlueMat = new MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#3b82f6',
      emissiveIntensity: 2.0,
    });
    tracker.materials.add(beaconBlueMat);
  }

  return {
    root,
    wheels,
    doorPivots: {
      fl: model.getObjectByName('Door_FL') ?? null,
      fr: model.getObjectByName('Door_FR') ?? null,
      rl: model.getObjectByName('Door_RL') ?? null,
      rr: model.getObjectByName('Door_RR') ?? null,
    },
    beaconRedMat,
    beaconBlueMat,
    hoseConnectorLocal: [1.2, 1.08, -1.53],
    wheelRadius: 0.56,
  };
}

export function buildDetailedHelicopter(
  heliGltf: GLTF | null,
  bucketGltf: GLTF | null
): HelicopterAssembly {
  const root = new Group();
  root.name = 'cinematic-rescue-helicopter';
  const tracker = createDisposableTracker(root);

  const mainRotorPivot = new Group();
  const tailRotorPivot = new Group();

  let rescueRedMat: MeshPhysicalMaterial | null = null;
  const getRescueRedMat = (): MeshPhysicalMaterial => {
    if (!rescueRedMat) {
      rescueRedMat = new MeshPhysicalMaterial({
        color: '#d41b22',
        roughness: 0.24,
        metalness: 0.42,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      });
      tracker.materials.add(rescueRedMat);
    }
    return rescueRedMat;
  };

  let rescueWhiteMat: MeshPhysicalMaterial | null = null;
  const getRescueWhiteMat = (): MeshPhysicalMaterial => {
    if (!rescueWhiteMat) {
      rescueWhiteMat = new MeshPhysicalMaterial({
        color: '#f1f5f9',
        roughness: 0.28,
        metalness: 0.18,
        clearcoat: 0.75,
      });
      tracker.materials.add(rescueWhiteMat);
    }
    return rescueWhiteMat;
  };

  let darkMetalMat: MeshStandardMaterial | null = null;
  const getDarkMetalMat = (): MeshStandardMaterial => {
    if (!darkMetalMat) {
      darkMetalMat = new MeshStandardMaterial({
        color: '#1e242c',
        roughness: 0.45,
        metalness: 0.75,
      });
      tracker.materials.add(darkMetalMat);
    }
    return darkMetalMat;
  };

  let windshieldMat: MeshPhysicalMaterial | null = null;
  const getWindshieldMat = (): MeshPhysicalMaterial => {
    if (!windshieldMat) {
      windshieldMat = new MeshPhysicalMaterial({
        color: '#0d2230',
        roughness: 0.06,
        metalness: 0.25,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.72,
      });
      tracker.materials.add(windshieldMat);
    }
    return windshieldMat;
  };

  if (heliGltf) {
    const modelWrap = new Group();
    const heliScene = cloneIsolatedGLTF(heliGltf, true);

    let topFinObj: Object3D | null = null;
    let backMotorObj: Object3D | null = null;

    heliScene.traverse((obj) => {
      if (obj.name === 'GatlingGun') {
        obj.visible = false;
        return;
      }
      if (obj.name === 'TopFin') topFinObj = obj;
      if (obj.name === 'HelicopterBackWings') backMotorObj = obj;
    });

    replaceMeshMaterials(heliScene, (mat) => {
      const name = mat.name;
      if (name === 'HelicopterBody_White') return getRescueWhiteMat();
      if (name.startsWith('HelicopterBody')) return getRescueRedMat();
      if (name.startsWith('WindsheildGasket') || name === 'DarkMetal' || name === 'Stand') {
        return getDarkMetalMat();
      }
      if (name === 'Windsheild' || name === 'WindSheildDark') {
        return getWindshieldMat();
      }
      return mat;
    });

    modelWrap.add(heliScene);
    root.add(modelWrap);

    if (topFinObj) {
      const fin = topFinObj as Object3D;
      const finWorldPos = new Vector3();
      modelWrap.updateMatrixWorld(true);
      fin.getWorldPosition(finWorldPos);
      mainRotorPivot.position.copy(finWorldPos);
      fin.parent?.remove(fin);
      fin.position.set(0, 0, 0);
      mainRotorPivot.add(fin);

      const blurGeo = new RingGeometry(1.5, 5.32, 40);
      const blurMat = new MeshStandardMaterial({
        color: '#334155',
        transparent: true,
        opacity: 0.08,
        side: DoubleSide,
        depthWrite: false,
      });
      tracker.geometries.add(blurGeo);
      tracker.materials.add(blurMat);
      const blurDisc = new Mesh(blurGeo, blurMat);
      blurDisc.rotation.x = -Math.PI / 2;
      blurDisc.position.y = 0.03;
      mainRotorPivot.add(blurDisc);
      root.add(mainRotorPivot);
    }

    if (backMotorObj) {
      const fan = backMotorObj as Object3D;
      const fanWorldPos = new Vector3();
      modelWrap.updateMatrixWorld(true);
      fan.getWorldPosition(fanWorldPos);
      tailRotorPivot.position.copy(fanWorldPos);
      fan.parent?.remove(fan);
      fan.position.set(0, 0, 0);
      tailRotorPivot.add(fan);
      root.add(tailRotorPivot);
    }

    // Flush "112" civil-defense rescue callsign badge on lower cabin flank
    const tex112 = getHeli112Texture();
    if (tex112) {
      for (const sx of [-1, 1]) {
        const badgeGeo = new PlaneGeometry(0.68, 0.255);
        const badgeMat = new MeshStandardMaterial({
          map: tex112,
          transparent: true,
          roughness: 0.3,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        tracker.geometries.add(badgeGeo);
        tracker.materials.add(badgeMat);
        const badge = new Mesh(badgeGeo, badgeMat);
        badge.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        badge.position.set(sx * 1.055, -0.18, 0.28);
        root.add(badge);
      }
    }
  } else {
    const hullGeo = new SphereGeometry(1.4, 14, 12);
    tracker.geometries.add(hullGeo);
    const hull = new Mesh(hullGeo, getRescueRedMat());
    hull.scale.set(0.9, 0.9, 2.2);
    root.add(hull, mainRotorPivot, tailRotorPivot);
  }

  // Bambi bucket on a long line; its origin is the shackle, posed every frame
  const bucketRigGroup = new Group();
  const lineGeo = new CylinderGeometry(0.045, 0.045, 1, 6);
  lineGeo.translate(0, 0.5, 0);
  tracker.geometries.add(lineGeo);
  const bucketLine = new Mesh(lineGeo, getDarkMetalMat());
  bucketRigGroup.add(bucketLine);
  let waterSurfaceObj: Object3D | null = null;
  let dumpValveObj: Object3D | null = null;
  let waterFullY = 0;
  let bucketBody: Object3D | null = null;
  if (bucketGltf) {
    const bucket = cloneIsolatedGLTF(bucketGltf, true);
    waterSurfaceObj = bucket.getObjectByName('WaterSurface') ?? null;
    dumpValveObj = bucket.getObjectByName('DumpValveSock') ?? null;
    if (waterSurfaceObj) {
      waterFullY = waterSurfaceObj.position.y;
    }
    bucketRigGroup.add(bucket);
    bucketBody = bucket;
  }
  root.add(bucketRigGroup);

  return {
    root,
    mainRotorPivot,
    tailRotorPivot,
    bucketRigGroup,
    bucketLine,
    bucketBody,
    waterSurfaceObj,
    dumpValveObj,
    waterFullY,
  };
}

export async function loadSuvVehicle(): Promise<CarAssembly | null> {
  const suvGltf = await loadCinematicGLTF('/models/family_suv.glb');
  if (!suvGltf) return null;
  return buildDetailedSUV(suvGltf);
}

export interface LoadedEmergencyFleet {
  truck1: FireTruckAssembly;
  truck2: FireTruckAssembly;
  heli: HelicopterAssembly;
}

export async function loadEmergencyFleet(): Promise<LoadedEmergencyFleet | null> {
  const [truckGltf, heliGltf, bucketGltf] = await Promise.all([
    loadCinematicGLTF('/models/fire_engine.glb'),
    loadCinematicGLTF('/models/helicopter.gltf'),
    loadCinematicGLTF('/models/bambi_bucket.glb'),
  ]);
  if (!truckGltf || !heliGltf) return null;
  return {
    truck1: buildDetailedFireTruck(truckGltf),
    truck2: buildDetailedFireTruck(truckGltf),
    heli: buildDetailedHelicopter(heliGltf, bucketGltf),
  };
}

export async function loadAllVehicleFleet(): Promise<LoadedVehicleFleet | null> {
  const [suv, emergency] = await Promise.all([
    loadSuvVehicle(),
    loadEmergencyFleet(),
  ]);
  if (!suv || !emergency) return null;
  return { suv, ...emergency };
}
