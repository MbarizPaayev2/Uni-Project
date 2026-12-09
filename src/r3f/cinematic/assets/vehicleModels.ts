// ============================================================
// Production Blender 5.3 GLTF/GLB Fleet Loader & Articulated Rig Bindings:
//   - Family Silver SUV (/models/family_suv.glb): 4 steerable/rolling wheels,
//     4 hinged side doors (Door_FL/FR/RL/RR), lifting Tailgate, LED lights
//   - Euro 4x4 Fire Engine (/models/fire_engine.glb): 4-station 4x4 dual wheels,
//     hinged crew doors (Door_FL/FR/RL/RR), pulsing BeaconRed/BeaconBlue strobes
//   - Rescue 112 Helicopter (/models/helicopter.glb + /models/bambi_bucket.glb):
//     Red/White rescue livery, centered main/tail rotors, pendulum Bambi bucket
// ============================================================

import {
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
  bellyDropOriginLocal: [number, number, number];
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

export function buildDetailedSUV(suvGltf: GLTF): CarAssembly {
  const root = new Group();
  root.name = 'cinematic-family-suv';

  const chassisTiltGroup = new Group();
  root.add(chassisTiltGroup);

  const model = cloneIsolatedGLTF(suvGltf, true);
  chassisTiltGroup.add(model);
  // Placeholder passenger heads baked into the model: the real family now
  // rides in the seats, so hide them.
  model.traverse((o) => {
    if (o.name.startsWith('Head_')) o.visible = false;
  });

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

  const headLightMat =
    findMaterialByName(model, 'SUVHeadlight') ??
    new MeshStandardMaterial({ color: '#fffbeb', emissive: '#fef08a', emissiveIntensity: 0.2 });
  const tailLightMat =
    findMaterialByName(model, 'SUVTaillight') ??
    new MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 0.25 });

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

  const model = cloneIsolatedGLTF(truckGltf, true);
  root.add(model);

  const wheels: Object3D[] = [];
  for (const wName of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    const w = model.getObjectByName(wName);
    if (w) wheels.push(w);
  }

  const beaconRedMat =
    findMaterialByName(model, 'BeaconRed') ??
    new MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.0 });
  const beaconBlueMat =
    findMaterialByName(model, 'BeaconBlue') ??
    new MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 2.0 });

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

  const mainRotorPivot = new Group();
  const tailRotorPivot = new Group();

  const rescueRedMat = new MeshPhysicalMaterial({
    color: '#d41b22',
    roughness: 0.24,
    metalness: 0.42,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const rescueWhiteMat = new MeshPhysicalMaterial({
    color: '#f1f5f9',
    roughness: 0.28,
    metalness: 0.18,
    clearcoat: 0.75,
  });
  const darkMetalMat = new MeshStandardMaterial({
    color: '#1e242c',
    roughness: 0.45,
    metalness: 0.75,
  });

  if (heliGltf) {
    const modelWrap = new Group();
    const scale = 2.05;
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

      const m = obj as Mesh;
      if (!m.isMesh || !m.material) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const mapped = mats.map((mat) => {
        const name = (mat as Material).name;
        if (name.startsWith('HelicopterBody')) return rescueRedMat;
        if (name.startsWith('WindsheildGasket') || name === 'Stand') return darkMetalMat;
        if (name === 'Windsheild' || name === 'WindSheildDark') {
          return new MeshPhysicalMaterial({
            color: '#0d2230',
            roughness: 0.06,
            metalness: 0.3,
            clearcoat: 1.0,
            transparent: true,
            opacity: 0.78,
          });
        }
        return mat;
      });
      m.material = mapped.length === 1 ? mapped[0] : mapped;
    });

    heliScene.position.set(-0.29, -1.08, 0.58);
    modelWrap.scale.setScalar(scale);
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
      fin.scale.setScalar(scale);
      mainRotorPivot.add(fin);

      const blurDisc = new Mesh(
        new RingGeometry(1.1, 5.2, 36),
        new MeshStandardMaterial({
          color: '#334155',
          transparent: true,
          opacity: 0.16,
          side: DoubleSide,
          depthWrite: false,
        })
      );
      blurDisc.rotation.x = -Math.PI / 2;
      blurDisc.position.y = 0.04;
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
      fan.scale.setScalar(scale);
      tailRotorPivot.add(fan);
      root.add(tailRotorPivot);
    }

    // White rescue belly accent stripe + "112" emergency side markings (matching reference sheet)
    const tex112 = getHeli112Texture();
    for (const sx of [-1, 1]) {
      const stripe = new Mesh(new CylinderGeometry(0.11, 0.11, 2.8, 8), rescueWhiteMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.scale.set(0.35, 1.0, 0.85);
      stripe.position.set(sx * 0.96, -0.58, 0.25);
      root.add(stripe);

      if (tex112) {
        const badge = new Mesh(
          new PlaneGeometry(1.15, 0.43),
          new MeshStandardMaterial({ map: tex112, transparent: true, roughness: 0.3 })
        );
        badge.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        badge.position.set(sx * 1.04, 0.02, -0.35);
        root.add(badge);
      }
    }
  } else {
    const hull = new Mesh(new SphereGeometry(1.4, 14, 12), rescueRedMat);
    hull.scale.set(0.9, 0.9, 2.2);
    root.add(hull, mainRotorPivot, tailRotorPivot);
  }

  // Cable-Rigged Blender Bambi Water Bucket beneath belly
  const bucketRigGroup = new Group();
  bucketRigGroup.position.set(0, -1.12, 0.15);
  if (bucketGltf) {
    const bucket = cloneIsolatedGLTF(bucketGltf, true);
    bucket.scale.setScalar(1.12);
    bucketRigGroup.add(bucket);
  }
  root.add(bucketRigGroup);

  return {
    root,
    mainRotorPivot,
    tailRotorPivot,
    bucketRigGroup,
    bellyDropOriginLocal: [0, -5.85, 0.15],
  };
}

export async function loadAllVehicleFleet(): Promise<LoadedVehicleFleet | null> {
  const [suvGltf, truckGltf, heliGltf, bucketGltf] = await Promise.all([
    loadCinematicGLTF('/models/family_suv.glb'),
    loadCinematicGLTF('/models/fire_engine.glb'),
    loadCinematicGLTF('/models/helicopter.glb'),
    loadCinematicGLTF('/models/bambi_bucket.glb'),
  ]);

  if (!suvGltf || !truckGltf || !heliGltf) return null;

  return {
    suv: buildDetailedSUV(suvGltf),
    truck1: buildDetailedFireTruck(truckGltf),
    truck2: buildDetailedFireTruck(truckGltf),
    heli: buildDetailedHelicopter(heliGltf, bucketGltf),
  };
}
