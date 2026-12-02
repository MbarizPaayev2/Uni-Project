// ============================================================
// Realistic Cinematic Vehicles:
//   - Family Outdoor Tourer Car (GLB sculpted chassis + 4 steering/rolling
//     GLB wheels + metallic forest paint + roof expedition rack + dynamic lights)
//   - Rescue Firefighting Helicopter (GLTF aerodynamic hull, weapon pods hidden,
//     centered rotor hub + blur disc, tail fan, pendulum Bambi Water Bucket)
//   - Multi-Contour Wildland Fire Engine (Extruded cab & arched rear wheel-well
//     tank body, 6 real GLB wheels, multi-rung ladder, pump panel, LED bar)
// ============================================================

import {
  Box3,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';

export interface CarAssembly {
  root: Group;
  chassisTiltGroup: Group;
  wheelRollGroups: Group[];
  frontSteerPivots: Group[];
  headLightMat: MeshStandardMaterial;
  tailLightMat: MeshStandardMaterial;
  wheelRadius: number;
}

export interface FireTruckAssembly {
  root: Group;
  wheels: Group[];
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

function buildFallbackWheel(
  radius: number,
  width: number,
  rubberMat: Material,
  rimMat: Material
): Group {
  const g = new Group();
  const tire = new Mesh(
    new TorusGeometry(radius * 0.68, radius * 0.32, 12, 22),
    rubberMat
  );
  tire.rotation.y = Math.PI / 2;
  tire.scale.set(width / (radius * 0.64), 1, 1);
  tire.castShadow = true;
  const rim = new Mesh(
    new CylinderGeometry(radius * 0.45, radius * 0.45, width * 0.72, 14),
    rimMat
  );
  rim.rotation.z = Math.PI / 2;
  g.add(tire, rim);
  return g;
}

function createMountedWheel(
  wheelGltf: GLTF | null,
  targetRadius: number,
  sideSign: -1 | 1,
  fallbackRubberMat: Material,
  fallbackRimMat: Material
): Group {
  const container = new Group();
  if (wheelGltf) {
    const w = cloneIsolatedGLTF(wheelGltf, true);
    w.updateMatrixWorld(true);
    const b = new Box3().setFromObject(w);
    const center = b.getCenter(new Vector3());
    const rawRad = Math.max(0.1, (b.max.y - b.min.y) * 0.5);
    const scale = targetRadius / rawRad;
    w.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    w.scale.setScalar(scale);
    // Align outer spoke dish facing outward (+X side keeps 0, -X side flips 180)
    if (sideSign < 0) {
      w.rotation.y = Math.PI;
      w.position.x = center.x * scale;
    }
    container.add(w);

    // Subtle machined alloy outer hub cap + lip ring for visible rim definition in forest shade
    const alloyMat = new MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.85,
    });
    const halfWidth = Math.max(0.1, (b.max.x - b.min.x) * 0.5 * scale);
    const outerX = sideSign * halfWidth * 0.86;
    const hubCap = new Mesh(
      new CylinderGeometry(targetRadius * 0.2, targetRadius * 0.22, 0.024, 14),
      alloyMat
    );
    hubCap.rotation.z = Math.PI / 2;
    hubCap.position.x = outerX;
    const rimRing = new Mesh(
      new TorusGeometry(targetRadius * 0.54, targetRadius * 0.022, 6, 20),
      alloyMat
    );
    rimRing.rotation.y = Math.PI / 2;
    rimRing.position.x = outerX * 0.92;
    container.add(hubCap, rimRing);
  } else {
    container.add(
      buildFallbackWheel(targetRadius, targetRadius * 0.65, fallbackRubberMat, fallbackRimMat)
    );
  }
  return container;
}

export function buildDetailedSUV(
  carGltf: GLTF | null,
  wheelGltf: GLTF | null
): CarAssembly {
  const root = new Group();
  root.name = 'cinematic-family-car';

  const chassisTiltGroup = new Group();
  root.add(chassisTiltGroup);

  const outdoorPaintMat = new MeshPhysicalMaterial({
    color: '#2a4654',
    roughness: 0.24,
    metalness: 0.58,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const trimAccentMat = new MeshStandardMaterial({
    color: '#1e2c35',
    roughness: 0.45,
    metalness: 0.35,
  });
  const headLightMat = new MeshStandardMaterial({
    color: '#fff9e6',
    emissive: '#fef08a',
    emissiveIntensity: 0.25,
    roughness: 0.15,
  });
  const tailLightMat = new MeshStandardMaterial({
    color: '#991b1b',
    emissive: '#ef4444',
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const rubberMat = new MeshStandardMaterial({ color: '#17191b', roughness: 0.92 });
  const alloyMat = new MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.26,
    metalness: 0.85,
  });

  const wheelRadius = 0.34;
  const wheelRollGroups: Group[] = [];
  const frontSteerPivots: Group[] = [];

  if (carGltf) {
    const carBody = cloneIsolatedGLTF(carGltf, true);
    // Lift chassis cleanly so wheel axles sit at y = 0.34m (tires kiss ground y = 0)
    carBody.position.set(0, 0.48, 0);

    carBody.traverse((obj) => {
      // Remove cockpit floating helper widgets / unused inner wheels from racing sample
      if (
        obj.name === 'Wheel' ||
        obj.name === 'meter' ||
        obj.name === 'pointer-left' ||
        obj.name === 'pointer-right'
      ) {
        obj.visible = false;
        return;
      }

      const mesh = obj as Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const mapped = mats.map((mat) => {
        const name = (mat as Material).name;
        if (name === 'BodyPaint') return outdoorPaintMat;
        if (name === 'BodyPaint_Accent') return trimAccentMat;
        if (name === 'HeadLight') return headLightMat;
        if (name.startsWith('BrakeLight')) return tailLightMat;
        if (name === 'Glass') {
          return new MeshPhysicalMaterial({
            color: '#12222b',
            roughness: 0.08,
            metalness: 0.25,
            clearcoat: 1.0,
            transparent: true,
            opacity: 0.82,
          });
        }
        return mat;
      });
      mesh.material = mapped.length === 1 ? mapped[0] : mapped;
    });

    chassisTiltGroup.add(carBody);

    // Sculpted aluminum expedition roof rails & sleek contoured cargo pod (zero boxes)
    const railMat = alloyMat;
    for (const rx of [-0.54, 0.54]) {
      const rail = new Mesh(new CylinderGeometry(0.022, 0.022, 1.38, 8), railMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(rx, 1.33, -0.08);
      chassisTiltGroup.add(rail);
    }
    const podPts = [
      [0.0, -0.72],
      [0.24, -0.62],
      [0.34, -0.25],
      [0.36, 0.2],
      [0.27, 0.55],
      [0.0, 0.68],
    ].map(([r, y]) => new Vector2(r, y));
    const podGeo = new LatheGeometry(podPts, 14);
    podGeo.rotateX(Math.PI / 2);
    podGeo.scale(1.15, 0.42, 1.0);
    const cargoPod = new Mesh(podGeo, trimAccentMat);
    cargoPod.position.set(0, 1.39, -0.08);
    cargoPod.castShadow = true;
    chassisTiltGroup.add(cargoPod);

    // Mount 4 sculpted GLB wheels accurately inside wheel wells
    const wheelMounts: Array<{ pos: [number, number, number]; front: boolean; side: -1 | 1 }> = [
      { pos: [0.89, wheelRadius, 1.43], front: true, side: 1 },
      { pos: [-0.89, wheelRadius, 1.43], front: true, side: -1 },
      { pos: [0.89, wheelRadius, -1.32], front: false, side: 1 },
      { pos: [-0.89, wheelRadius, -1.32], front: false, side: -1 },
    ];
    for (const wm of wheelMounts) {
      const steer = new Group();
      steer.position.set(wm.pos[0], wm.pos[1], wm.pos[2]);
      const roll = createMountedWheel(
        wheelGltf,
        wheelRadius,
        wm.side,
        rubberMat,
        alloyMat
      );
      steer.add(roll);
      root.add(steer);
      wheelRollGroups.push(roll);
      if (wm.front) frontSteerPivots.push(steer);
    }
  } else {
    // Graceful emergency fallback (non-box sculpted silhouette)
    const fallbackPts = [
      [0, -2.2],
      [0.95, -2.0],
      [1.0, 2.1],
      [0, 2.3],
    ].map(([r, y]) => new Vector2(r, y));
    const hull = new Mesh(new LatheGeometry(fallbackPts, 14), outdoorPaintMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.0, 0.65, 1.0);
    hull.position.y = 0.72;
    chassisTiltGroup.add(hull);
  }

  return {
    root,
    chassisTiltGroup,
    wheelRollGroups,
    frontSteerPivots,
    headLightMat,
    tailLightMat,
    wheelRadius,
  };
}

export function buildDetailedFireTruck(wheelGltf: GLTF | null): FireTruckAssembly {
  const root = new Group();
  root.name = 'cinematic-wildland-fire-engine';

  const redBodyMat = new MeshPhysicalMaterial({
    color: '#b91c1c',
    roughness: 0.26,
    metalness: 0.42,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
  });
  const whiteStripeMat = new MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
  const amberReflectMat = new MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const metalMat = new MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.3,
    metalness: 0.84,
  });
  const darkChassisMat = new MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.8,
    metalness: 0.25,
  });
  const glassMat = new MeshPhysicalMaterial({
    color: '#0d1b22',
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });
  const rubberMat = new MeshStandardMaterial({ color: '#141517', roughness: 0.92 });
  const headLightMat = new MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const beaconRedMat = new MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const beaconBlueMat = new MeshStandardMaterial({
    color: '#3b82f6',
    emissive: '#3b82f6',
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const gaugeDialMat = new MeshStandardMaterial({
    color: '#e2e8f0',
    emissive: '#38bdf8',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  // 1. Chamfered Ladder Chassis Frame & Contoured Front Heavy Bumper
  const bumperShape = new Shape();
  bumperShape.moveTo(-1.18, 0.34);
  bumperShape.lineTo(1.18, 0.34);
  bumperShape.lineTo(1.22, 0.56);
  bumperShape.lineTo(1.06, 0.72);
  bumperShape.lineTo(-1.06, 0.72);
  bumperShape.lineTo(-1.22, 0.56);
  bumperShape.closePath();
  const frontBumperGeo = new ExtrudeGeometry(bumperShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  frontBumperGeo.computeVertexNormals();
  const frontBumper = new Mesh(frontBumperGeo, metalMat);
  frontBumper.position.set(0, 0, 3.68);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  const rearStep = new Mesh(frontBumperGeo, metalMat);
  rearStep.position.set(0, 0, -4.15);
  rearStep.scale.set(1.02, 0.85, 0.9);
  root.add(rearStep);

  // 2. Sculpted Sloped Aerodynamic Crew Cab with Arched Front Wheel Wells (+Z forward)
  const cabSide = new Shape();
  cabSide.moveTo(1.15, 0.52);
  cabSide.lineTo(1.78, 0.52);
  cabSide.quadraticCurveTo(1.85, 1.18, 2.45, 1.18); // Front wheel arch curve
  cabSide.quadraticCurveTo(3.05, 1.18, 3.12, 0.52);
  cabSide.lineTo(3.72, 0.54);
  cabSide.quadraticCurveTo(3.96, 0.65, 3.92, 1.56);
  cabSide.lineTo(3.56, 2.72); // Sloped A-pillar brow
  cabSide.quadraticCurveTo(3.48, 2.86, 3.24, 2.86);
  cabSide.lineTo(1.15, 2.86);
  cabSide.closePath();

  const cabGeo = new ExtrudeGeometry(cabSide, {
    depth: 2.18,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  cabGeo.translate(0, 0, -1.09);
  cabGeo.rotateY(-Math.PI / 2);
  cabGeo.computeVertexNormals();
  const cabMesh = new Mesh(cabGeo, redBodyMat);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  root.add(cabMesh);

  // Inset Front Dual-Pane Sloped Windshield & Side Windows
  const wsSide = new Shape();
  wsSide.moveTo(3.66, 1.66);
  wsSide.lineTo(3.84, 1.66);
  wsSide.lineTo(3.53, 2.66);
  wsSide.lineTo(3.38, 2.66);
  wsSide.closePath();
  const wsGeo = new ExtrudeGeometry(wsSide, {
    depth: 1.94,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
  });
  wsGeo.translate(0, 0, -0.97);
  wsGeo.rotateY(-Math.PI / 2);
  const windshield = new Mesh(wsGeo, glassMat);
  root.add(windshield);

  // Center windshield mullion pillar
  const mullion = new Mesh(new CylinderGeometry(0.024, 0.024, 1.05, 6), darkChassisMat);
  mullion.rotation.x = 0.28;
  mullion.position.set(0, 2.18, 3.72);
  root.add(mullion);

  // Side Crew Doors Windows
  const sideWinShape = new Shape();
  sideWinShape.moveTo(1.32, 1.72);
  sideWinShape.lineTo(3.22, 1.72);
  sideWinShape.lineTo(3.38, 2.6);
  sideWinShape.lineTo(1.32, 2.6);
  sideWinShape.closePath();
  const sideWinGeo = new ExtrudeGeometry(sideWinShape, { depth: 2.34, bevelEnabled: false });
  sideWinGeo.translate(0, 0, -1.17);
  sideWinGeo.rotateY(-Math.PI / 2);
  root.add(new Mesh(sideWinGeo, glassMat));

  // Slatted Chrome Front Radiator Grille + Circular Projector Headlights
  for (let row = 0; row < 4; row++) {
    const bar = new Mesh(new CylinderGeometry(0.022, 0.022, 1.48, 8), metalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.88 + row * 0.14, 3.98);
    root.add(bar);
  }
  for (const sx of [-0.94, 0.94]) {
    const bezel = new Mesh(new CylinderGeometry(0.12, 0.12, 0.08, 12), metalMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx, 0.94, 3.94);
    const lens = new Mesh(new CylinderGeometry(0.095, 0.095, 0.09, 12), headLightMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx, 0.94, 3.95);
    root.add(bezel, lens);

    // Tubular dual-arm exterior side mirrors
    const armTop = new Mesh(new CylinderGeometry(0.02, 0.02, 0.34, 6), darkChassisMat);
    armTop.rotation.z = Math.PI / 2;
    armTop.position.set(sx * 1.32, 2.48, 3.32);
    const armBot = armTop.clone();
    armBot.position.y = 1.92;
    const mirrorGlass = new Mesh(new CylinderGeometry(0.11, 0.11, 0.56, 8), darkChassisMat);
    mirrorGlass.scale.set(0.55, 1.0, 1.15);
    mirrorGlass.position.set(sx * 1.45, 2.2, 3.32);
    root.add(armTop, armBot, mirrorGlass);
  }

  // 3. Sculpted Rear Pump & Tank Superstructure with Arched Tandem Wheel Wells
  const bodySide = new Shape();
  bodySide.moveTo(-3.95, 0.58);
  bodySide.lineTo(-3.32, 0.58);
  bodySide.quadraticCurveTo(-3.26, 1.2, -2.65, 1.2); // Tandem Rear Arch 2
  bodySide.quadraticCurveTo(-2.04, 1.2, -1.96, 0.58);
  bodySide.lineTo(-1.86, 0.58);
  bodySide.quadraticCurveTo(-1.78, 1.2, -1.18, 1.2); // Tandem Rear Arch 1
  bodySide.quadraticCurveTo(-0.56, 1.2, -0.5, 0.58);
  bodySide.lineTo(1.05, 0.58);
  bodySide.lineTo(1.05, 2.84);
  bodySide.lineTo(0.45, 2.84);
  bodySide.lineTo(0.28, 3.04); // Stepped overhead hose bed coaming
  bodySide.lineTo(-3.78, 3.04);
  bodySide.lineTo(-3.95, 2.72);
  bodySide.closePath();

  const rearBodyGeo = new ExtrudeGeometry(bodySide, {
    depth: 2.26,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  rearBodyGeo.translate(0, 0, -1.13);
  rearBodyGeo.rotateY(-Math.PI / 2);
  rearBodyGeo.computeVertexNormals();
  const rearBody = new Mesh(rearBodyGeo, redBodyMat);
  rearBody.castShadow = true;
  rearBody.receiveShadow = true;
  root.add(rearBody);

  // Dark inner chassis tub inside rear wheel wells
  const chassisCore = new Mesh(new CylinderGeometry(0.42, 0.42, 7.6, 10), darkChassisMat);
  chassisCore.rotation.x = Math.PI / 2;
  chassisCore.scale.set(2.4, 0.85, 1.0);
  chassisCore.position.set(0, 0.72, -0.2);
  root.add(chassisCore);

  // Ribbed Aluminum Side Pump Panel & Locker Shutters + Pressure Dials
  for (const sx of [-1.2, 1.2]) {
    for (let i = 0; i < 6; i++) {
      const slat = new Mesh(new CylinderGeometry(0.028, 0.028, 1.15, 6), metalMat);
      slat.rotation.x = Math.PI / 2;
      slat.position.set(sx, 1.48 + i * 0.16, -2.55);
      root.add(slat);
    }
    // Pump gauge control panel ahead of rear tandem wheels
    for (const gz of [0.15, 0.42, 0.69]) {
      const dial = new Mesh(new CylinderGeometry(0.08, 0.08, 0.04, 12), gaugeDialMat);
      dial.rotation.z = Math.PI / 2;
      dial.position.set(sx * 1.01, 1.85, gz);
      root.add(dial);
    }
    // Coiled Red Attack Booster Hose Reel in forward compartment
    const reel = new Mesh(new TorusGeometry(0.24, 0.065, 8, 16), redBodyMat);
    reel.rotation.y = Math.PI / 2;
    reel.position.set(sx * 0.94, 1.25, 0.42);
    root.add(reel);
  }

  // Reflective High-Visibility White & Amber Flank Striping
  for (const sx of [-1.21, 1.21]) {
    const band = new Mesh(new CylinderGeometry(0.06, 0.06, 7.2, 6), whiteStripeMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.15, 1.2, 1.0);
    band.position.set(sx, 1.06, -0.15);
    const chevron = new Mesh(new CylinderGeometry(0.07, 0.07, 1.15, 6), amberReflectMat);
    chevron.rotation.x = Math.PI / 2;
    chevron.scale.set(0.15, 1.2, 1.0);
    chevron.position.set(sx, 1.06, -3.28);
    root.add(band, chevron);
  }

  // 4. Multi-Rung Aluminum Extension Ladder on Roof Brackets
  const ladderGroup = new Group();
  ladderGroup.position.set(-0.55, 3.16, -1.65);
  for (const lx of [-0.26, 0.26]) {
    const rail = new Mesh(new CylinderGeometry(0.032, 0.032, 4.3, 8), metalMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.x = lx;
    rail.castShadow = true;
    ladderGroup.add(rail);
  }
  for (let rz = -1.95; rz <= 1.95; rz += 0.36) {
    const rung = new Mesh(new CylinderGeometry(0.018, 0.018, 0.52, 6), metalMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.z = rz;
    ladderGroup.add(rung);
  }
  root.add(ladderGroup);

  // Articulated Chrome Deck Water Monitor Turret
  const turretBase = new Mesh(new CylinderGeometry(0.14, 0.19, 0.42, 12), metalMat);
  turretBase.position.set(0.55, 3.22, -0.35);
  const turretJoint = new Mesh(new SphereGeometry(0.15, 10, 10), redBodyMat);
  turretJoint.position.set(0.55, 3.45, -0.35);
  const turretNozzle = new Mesh(new CylinderGeometry(0.06, 0.1, 0.65, 12), metalMat);
  turretNozzle.rotation.x = Math.PI / 3;
  turretNozzle.position.set(0.55, 3.58, -0.12);
  root.add(turretBase, turretJoint, turretNozzle);

  // Contoured Capsule Aerodynamic Emergency Lightbar (Zero rectangular bricks!)
  const barSpine = new Mesh(new CylinderGeometry(0.09, 0.09, 1.56, 10), darkChassisMat);
  barSpine.rotation.z = Math.PI / 2;
  barSpine.scale.set(0.65, 1.0, 1.25);
  barSpine.position.set(0, 2.98, 2.95);
  const domeL = new Mesh(new SphereGeometry(0.14, 12, 10), beaconRedMat);
  domeL.scale.set(2.2, 0.72, 1.15);
  domeL.position.set(-0.46, 3.04, 2.95);
  const domeR = new Mesh(new SphereGeometry(0.14, 12, 10), beaconBlueMat);
  domeR.scale.set(2.2, 0.72, 1.15);
  domeR.position.set(0.46, 3.04, 2.95);
  root.add(barSpine, domeL, domeR);

  // 5. Heavy 6-Wheel Drive GLB Tires Fitted Inside Sculpted Wheel Arches
  const wheelRadius = 0.52;
  const wheels: Group[] = [];
  const wheelLocs: Array<{ pos: [number, number, number]; side: -1 | 1 }> = [
    { pos: [1.06, wheelRadius, 2.45], side: 1 },
    { pos: [-1.06, wheelRadius, 2.45], side: -1 },
    { pos: [1.06, wheelRadius, -1.18], side: 1 },
    { pos: [-1.06, wheelRadius, -1.18], side: -1 },
    { pos: [1.06, wheelRadius, -2.65], side: 1 },
    { pos: [-1.06, wheelRadius, -2.65], side: -1 },
  ];
  for (const wl of wheelLocs) {
    const w = createMountedWheel(wheelGltf, wheelRadius, wl.side, rubberMat, metalMat);
    w.position.set(...wl.pos);
    root.add(w);
    wheels.push(w);
  }

  return {
    root,
    wheels,
    beaconRedMat,
    beaconBlueMat,
    hoseConnectorLocal: [1.18, 1.25, 0.42],
    wheelRadius,
  };
}

export function buildDetailedHelicopter(heliGltf: GLTF | null): HelicopterAssembly {
  const root = new Group();
  root.name = 'cinematic-rescue-helicopter';

  const mainRotorPivot = new Group();
  const tailRotorPivot = new Group();

  const podFairingMat = new MeshStandardMaterial({
    color: '#262b33',
    roughness: 0.38,
    metalness: 0.42,
  });
  const rescueRedMat = new MeshPhysicalMaterial({
    color: '#dc2626',
    roughness: 0.26,
    metalness: 0.45,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });
  const darkMetalMat = new MeshStandardMaterial({
    color: '#1e242c',
    roughness: 0.45,
    metalness: 0.75,
  });
  const bucketMat = new MeshStandardMaterial({
    color: '#f97316',
    roughness: 0.55,
    side: DoubleSide,
  });

  if (heliGltf) {
    const modelWrap = new Group();
    // Scale aerodynamic H125 rescue helicopter to ~10.8m full rotor span
    const scale = 2.05;
    const heliScene = cloneIsolatedGLTF(heliGltf, true);

    // Strip out military GatlingGun pod and upgrade emergency colors + tinted canopy glass
    let topFinObj: Object3D | null = null;
    let backMotorObj: Object3D | null = null;

    heliScene.traverse((obj) => {
      if (obj.name === 'GatlingGun') {
        obj.visible = false;
        return;
      }
      if (obj.name === 'TopFin') topFinObj = obj;
      if (obj.name === 'HelicopterBackWings' || obj.name === 'BackMotor') {
        if (obj.name === 'HelicopterBackWings') backMotorObj = obj;
      }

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
            opacity: 0.84,
          });
        }
        return mat;
      });
      m.material = mapped.length === 1 ? mapped[0] : mapped;
    });

    // Center hull offset so fuselage rotates symmetrically around local origin
    heliScene.position.set(-0.29, -1.08, 0.58);
    modelWrap.scale.setScalar(scale);
    modelWrap.add(heliScene);
    root.add(modelWrap);

    // Re-parent TopFin onto clean centered rotor mast pivot so blades spin without wobble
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

      // Subtle motion-blur swept rotor ring at blade tips
      const rotorBlurMat = new MeshStandardMaterial({
        color: '#334155',
        transparent: true,
        opacity: 0.18,
        side: DoubleSide,
        depthWrite: false,
      });
      const blurDisc = new Mesh(new RingGeometry(1.1, 5.2, 36), rotorBlurMat);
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

    // Twin sleek sculpted auxiliary firefighting foam/water belly pods
    for (const sx of [-1.22, 1.22]) {
      const podPts = [
        [0.0, -1.15],
        [0.18, -0.9],
        [0.24, 0.0],
        [0.2, 0.85],
        [0.0, 1.12],
      ].map(([r, y]) => new Vector2(r, y));
      const podGeo = new LatheGeometry(podPts, 12);
      podGeo.rotateX(Math.PI / 2);
      const pod = new Mesh(podGeo, podFairingMat);
      pod.position.set(sx, -0.58, 0.2);
      pod.castShadow = true;
      const stripeCollar = new Mesh(new CylinderGeometry(0.245, 0.245, 0.16, 14), rescueRedMat);
      stripeCollar.rotation.x = Math.PI / 2;
      stripeCollar.position.set(sx, -0.58, 0.42);
      root.add(pod, stripeCollar);
    }
  } else {
    // fallback hull
    const hull = new Mesh(new SphereGeometry(1.4, 14, 12), rescueRedMat);
    hull.scale.set(0.9, 0.9, 2.2);
    root.add(hull, mainRotorPivot, tailRotorPivot);
  }

  // Cable-Rigged Pendulum Firefighting Bambi Water Bucket beneath belly
  const bucketRigGroup = new Group();
  bucketRigGroup.position.set(0, -1.15, 0.15);

  // 4-point suspension sling cables + main hoist cable
  const hoistCable = new Mesh(new CylinderGeometry(0.025, 0.025, 4.1, 6), darkMetalMat);
  hoistCable.position.set(0, -2.05, 0);
  bucketRigGroup.add(hoistCable);

  const bucketPts = [
    [0.0, -5.05],
    [0.44, -5.0],
    [0.86, -4.35],
    [0.98, -3.72],
    [0.91, -3.72],
    [0.78, -4.35],
    [0.0, -4.92],
  ].map(([r, y]) => new Vector2(r, y));
  const bucketMesh = new Mesh(new LatheGeometry(bucketPts, 18), bucketMat);
  bucketMesh.castShadow = true;
  bucketRigGroup.add(bucketMesh);

  // Reinforcing black harness rim & bottom release dump valve cone
  const rim = new Mesh(new TorusGeometry(0.95, 0.045, 8, 22), darkMetalMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -3.74;
  const dumpValve = new Mesh(new CylinderGeometry(0.28, 0.18, 0.35, 12), darkMetalMat);
  dumpValve.position.y = -5.12;
  bucketRigGroup.add(rim, dumpValve);
  root.add(bucketRigGroup);

  return {
    root,
    mainRotorPivot,
    tailRotorPivot,
    bucketRigGroup,
    bellyDropOriginLocal: [0, -6.2, 0.15],
  };
}

export async function loadAllVehicleFleet(): Promise<LoadedVehicleFleet | null> {
  const [carGltf, wheelGltf, heliGltf] = await Promise.all([
    loadCinematicGLTF('/models/family_car.glb'),
    loadCinematicGLTF('/models/car_wheel.glb'),
    loadCinematicGLTF('/models/helicopter.gltf'),
  ]);

  if (!carGltf || !heliGltf) return null;

  return {
    suv: buildDetailedSUV(carGltf, wheelGltf),
    truck1: buildDetailedFireTruck(wheelGltf),
    truck2: buildDetailedFireTruck(wheelGltf),
    heli: buildDetailedHelicopter(heliGltf),
  };
}
