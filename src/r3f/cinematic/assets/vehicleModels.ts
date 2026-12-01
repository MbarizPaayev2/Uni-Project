// ============================================================
// Detailed Procedural Vehicles for Cinematic Intro:
//   - Family Estate SUV (extruded silhouette, inset glazing, roof pack)
//   - Emergency Fire Engine (multi-bay pump cab, ladder, water turret, LED bar)
//   - Firefighting Rescue Helicopter (lofted fuselage, canopy, tail rotor, skids,
//     airfoil main rotor + blur disc, cable-rigged Bambi Water Bucket)
// ============================================================

import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  RingGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';

function createTireWithRim(
  radius: number,
  width: number,
  wheelRimMat: MeshStandardMaterial,
  rubberMat: MeshStandardMaterial
): Group {
  const wheel = new Group();
  const tireGeo = new TorusGeometry(radius * 0.68, radius * 0.31, 10, 20);
  tireGeo.rotateY(Math.PI / 2);
  tireGeo.scale(width / (radius * 0.62), 1, 1);
  const tire = new Mesh(tireGeo, rubberMat);
  tire.castShadow = true;
  wheel.add(tire);

  const hubGeo = new CylinderGeometry(radius * 0.44, radius * 0.44, width * 0.72, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new Mesh(hubGeo, wheelRimMat);
  wheel.add(hub);

  return wheel;
}

export interface SUVAssembly {
  root: Group;
  wheels: Group[];
  tailLightMat: MeshStandardMaterial;
  headLightMat: MeshStandardMaterial;
}

export function buildDetailedSUV(): SUVAssembly {
  const root = new Group();
  root.name = 'cinematic-family-suv';

  const paintMat = new MeshStandardMaterial({
    color: '#344955',
    roughness: 0.32,
    metalness: 0.55,
  });
  const trimMat = new MeshStandardMaterial({
    color: '#1b1f23',
    roughness: 0.78,
    metalness: 0.15,
  });
  const glassMat = new MeshStandardMaterial({
    color: '#182830',
    roughness: 0.1,
    metalness: 0.85,
  });
  const rubberMat = new MeshStandardMaterial({ color: '#17191a', roughness: 0.9 });
  const alloyMat = new MeshStandardMaterial({
    color: '#b8c4c9',
    roughness: 0.25,
    metalness: 0.85,
  });
  const headLightMat = new MeshStandardMaterial({
    color: '#fff4d4',
    emissive: '#ffe9aa',
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const tailLightMat = new MeshStandardMaterial({
    color: '#991b1b',
    emissive: '#ef4444',
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });

  // 1. Extruded SUV body profile centered along Z length [-2.35..+2.35]
  const side = new Shape();
  side.moveTo(-2.25, 0.36);
  side.lineTo(2.22, 0.36);
  side.quadraticCurveTo(2.38, 0.42, 2.34, 0.88);
  side.lineTo(2.16, 1.05);
  side.lineTo(1.22, 1.15);
  side.lineTo(0.65, 1.66); // A-pillar windshield slope
  side.lineTo(-1.42, 1.66); // Roofline
  side.lineTo(-2.08, 1.12); // D-pillar hatchback
  side.lineTo(-2.32, 0.84);
  side.closePath();

  const bodyGeo = new ExtrudeGeometry(side, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -0.88);
  bodyGeo.rotateY(-Math.PI / 2); // +Z is vehicle forward hood
  bodyGeo.computeVertexNormals();
  const body = new Mesh(bodyGeo, paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // Dark glass cabin inset wrapping windshield, side & rear windows
  const cabinSide = new Shape();
  cabinSide.moveTo(-1.86, 1.12);
  cabinSide.lineTo(1.06, 1.14);
  cabinSide.lineTo(0.56, 1.59);
  cabinSide.lineTo(-1.35, 1.59);
  cabinSide.closePath();
  const glassGeo = new ExtrudeGeometry(cabinSide, {
    depth: 1.82,
    bevelEnabled: false,
  });
  glassGeo.translate(0, 0, -0.91);
  glassGeo.rotateY(-Math.PI / 2);
  const glass = new Mesh(glassGeo, glassMat);
  root.add(glass);

  // Lower rocker bumpers
  const bumperGeo = new BoxGeometry(1.88, 0.24, 4.78);
  const bumper = new Mesh(bumperGeo, trimMat);
  bumper.position.set(0, 0.34, 0);
  root.add(bumper);

  // Roof rails & strapped expedition pack
  const bagGeo = new BoxGeometry(1.1, 0.26, 1.45);
  const bagMat = new MeshStandardMaterial({ color: '#8f4722', roughness: 0.82 });
  const bag = new Mesh(bagGeo, bagMat);
  bag.position.set(0, 1.86, -0.35);
  bag.castShadow = true;
  root.add(bag);

  // Lights
  const hlGeo = new BoxGeometry(0.32, 0.14, 0.08);
  const hlL = new Mesh(hlGeo, headLightMat);
  hlL.position.set(-0.66, 0.82, 2.38);
  const hlR = hlL.clone();
  hlR.position.x = 0.66;
  const tlL = new Mesh(hlGeo, tailLightMat);
  tlL.position.set(-0.66, 0.88, -2.36);
  const tlR = tlL.clone();
  tlR.position.x = 0.66;
  root.add(hlL, hlR, tlL, tlR);

  // 4 Articulated Wheels
  const wheelCoords: Array<[number, number, number]> = [
    [-0.92, 0.37, 1.42],
    [0.92, 0.37, 1.42],
    [-0.92, 0.37, -1.38],
    [0.92, 0.37, -1.38],
  ];
  const wheels = wheelCoords.map(([x, y, z]) => {
    const w = createTireWithRim(0.37, 0.24, alloyMat, rubberMat);
    w.position.set(x, y, z);
    root.add(w);
    return w;
  });

  return { root, wheels, tailLightMat, headLightMat };
}

export interface FireTruckAssembly {
  root: Group;
  wheels: Group[];
  beaconRedMat: MeshStandardMaterial;
  beaconBlueMat: MeshStandardMaterial;
  hoseConnectorLocal: [number, number, number];
}

export function buildDetailedFireTruck(): FireTruckAssembly {
  const root = new Group();
  root.name = 'cinematic-fire-engine';

  const redBodyMat = new MeshStandardMaterial({
    color: '#b91c1c',
    roughness: 0.28,
    metalness: 0.38,
  });
  const whiteStripeMat = new MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.45,
  });
  const metalMat = new MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.35,
    metalness: 0.78,
  });
  const darkTrimMat = new MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.82,
    metalness: 0.18,
  });
  const glassMat = new MeshStandardMaterial({
    color: '#0f1d24',
    roughness: 0.1,
    metalness: 0.85,
  });
  const rubberMat = new MeshStandardMaterial({ color: '#141517', roughness: 0.92 });
  const headLightMat = new MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const beaconRedMat = new MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const beaconBlueMat = new MeshStandardMaterial({
    color: '#3b82f6',
    emissive: '#3b82f6',
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  // 1. Heavy Chassis Rail
  const chassis = new Mesh(new BoxGeometry(2.26, 0.32, 7.6), darkTrimMat);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;
  root.add(chassis);

  // 2. Sculpted Forward Crew Cab (+Z forward)
  const cabShape = new Shape();
  cabShape.moveTo(1.25, 0.52);
  cabShape.lineTo(3.65, 0.52);
  cabShape.quadraticCurveTo(3.84, 0.62, 3.82, 1.48);
  cabShape.lineTo(3.55, 2.75);
  cabShape.lineTo(1.25, 2.78);
  cabShape.closePath();

  const cabGeo = new ExtrudeGeometry(cabShape, {
    depth: 2.24,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  cabGeo.translate(0, 0, -1.12);
  cabGeo.rotateY(-Math.PI / 2);
  cabGeo.computeVertexNormals();
  const cab = new Mesh(cabGeo, redBodyMat);
  cab.castShadow = true;
  cab.receiveShadow = true;
  root.add(cab);

  // Wrap-around dark windshield & cab side glass
  const windShield = new Mesh(new BoxGeometry(2.14, 0.85, 0.14), glassMat);
  windShield.position.set(0, 2.15, 3.71);
  windShield.rotation.x = -0.14;
  root.add(windShield);

  const sideWinL = new Mesh(new BoxGeometry(2.38, 0.72, 1.78), glassMat);
  sideWinL.position.set(0, 2.12, 2.48);
  root.add(sideWinL);

  // Chrome radiator grille + headlamps
  const grille = new Mesh(new BoxGeometry(1.56, 0.52, 0.1), metalMat);
  grille.position.set(0, 1.12, 3.86);
  root.add(grille);

  const hlL = new Mesh(new BoxGeometry(0.32, 0.18, 0.1), headLightMat);
  hlL.position.set(-0.85, 0.88, 3.86);
  const hlR = hlL.clone();
  hlR.position.x = 0.85;
  root.add(hlL, hlR);

  // 3. Rear Pump & Tank Superstructure
  const bodyGeo = new BoxGeometry(2.36, 2.12, 4.95);
  const rearBody = new Mesh(bodyGeo, redBodyMat);
  rearBody.position.set(0, 1.76, -1.35);
  rearBody.castShadow = true;
  rearBody.receiveShadow = true;
  root.add(rearBody);

  // Aluminum roller shutters along side pump compartments
  const shutterGeo = new BoxGeometry(2.4, 1.25, 1.28);
  for (const zOff of [-2.85, -1.35, 0.15]) {
    const sh = new Mesh(shutterGeo, metalMat);
    sh.position.set(0, 1.62, zOff);
    root.add(sh);
  }

  // White high-vis striping band
  const stripe = new Mesh(new BoxGeometry(2.41, 0.16, 7.62), whiteStripeMat);
  stripe.position.set(0, 1.18, 0.02);
  root.add(stripe);

  // Rooftop aluminum extension ladder
  const railGeo = new BoxGeometry(0.06, 0.14, 4.8);
  const ladderL = new Mesh(railGeo, metalMat);
  ladderL.position.set(-0.48, 2.94, -1.25);
  const ladderR = ladderL.clone();
  ladderR.position.x = 0.08;
  root.add(ladderL, ladderR);

  // Top Deck Water Monitor Turret
  const turretBase = new Mesh(new CylinderGeometry(0.12, 0.16, 0.45, 10), metalMat);
  turretBase.position.set(0.55, 3.04, -0.5);
  const turretBarrel = new Mesh(new CylinderGeometry(0.06, 0.09, 0.62, 10), redBodyMat);
  turretBarrel.rotation.x = Math.PI / 3;
  turretBarrel.position.set(0.55, 3.24, -0.28);
  root.add(turretBase, turretBarrel);

  // Alternating Red/Blue Emergency Roof Lightbar
  const lightBarBase = new Mesh(new BoxGeometry(1.5, 0.1, 0.28), darkTrimMat);
  lightBarBase.position.set(0, 2.89, 2.95);
  const beaconL = new Mesh(new BoxGeometry(0.56, 0.16, 0.26), beaconRedMat);
  beaconL.position.set(-0.42, 2.98, 2.95);
  const beaconR = new Mesh(new BoxGeometry(0.56, 0.16, 0.26), beaconBlueMat);
  beaconR.position.set(0.42, 2.98, 2.95);
  root.add(lightBarBase, beaconL, beaconR);

  // Heavy 6-Wheel Drive Tires
  const wheels: Group[] = [];
  const wheelLocs: Array<[number, number, number]> = [
    [-1.08, 0.52, 2.45],
    [1.08, 0.52, 2.45],
    [-1.06, 0.52, -1.25],
    [1.06, 0.52, -1.25],
    [-1.06, 0.52, -2.55],
    [1.06, 0.52, -2.55],
  ];
  for (const [wx, wy, wz] of wheelLocs) {
    const w = createTireWithRim(0.52, 0.34, metalMat, rubberMat);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  return {
    root,
    wheels,
    beaconRedMat,
    beaconBlueMat,
    hoseConnectorLocal: [1.18, 1.15, -1.35],
  };
}

export interface HelicopterAssembly {
  root: Group;
  mainRotorGroup: Group;
  tailRotorGroup: Group;
  bucketRigGroup: Group;
  bellyDropOriginLocal: [number, number, number];
}

export function buildDetailedHelicopter(): HelicopterAssembly {
  const root = new Group();
  root.name = 'cinematic-fire-helicopter';

  const redFuselageMat = new MeshStandardMaterial({
    color: '#c81e1e',
    roughness: 0.32,
    metalness: 0.42,
  });
  const yellowAccentMat = new MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.38,
    metalness: 0.25,
  });
  const darkMetalMat = new MeshStandardMaterial({
    color: '#27272a',
    roughness: 0.45,
    metalness: 0.72,
  });
  const glassCanopyMat = new MeshStandardMaterial({
    color: '#10242e',
    roughness: 0.08,
    metalness: 0.88,
  });
  const rotorDiscMat = new MeshStandardMaterial({
    color: '#1e293b',
    transparent: true,
    opacity: 0.16,
    side: DoubleSide,
    depthWrite: false,
  });
  const bucketMat = new MeshStandardMaterial({
    color: '#ea580c',
    roughness: 0.55,
    side: DoubleSide,
  });

  // 1. Lofted Aerodynamic Helicopter Fuselage oriented with Nose -> +Z
  const hullPts = [
    [0.0, 3.8],
    [0.62, 3.45],
    [1.08, 2.7],
    [1.32, 1.5],
    [1.36, 0.1],
    [1.22, -1.2],
    [0.82, -2.35],
    [0.36, -3.1],
    [0.0, -3.2],
  ].map(([r, y]) => new Vector2(r, y));
  const hullGeo = new LatheGeometry(hullPts, 18);
  hullGeo.rotateX(Math.PI / 2); // Orient axis along Z (+Z nose)
  hullGeo.scale(0.92, 1.04, 1.0);
  hullGeo.computeVertexNormals();
  const hull = new Mesh(hullGeo, redFuselageMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Twin Top Turbine Housing + Exhaust Stacks
  const cowlingPts = [
    [0.0, 1.2],
    [0.48, 1.0],
    [0.58, 0.35],
    [0.56, -0.9],
    [0.42, -1.55],
    [0.0, -1.75],
  ].map(([r, y]) => new Vector2(r, y));
  const cowlingGeo = new LatheGeometry(cowlingPts, 14);
  cowlingGeo.rotateX(Math.PI / 2);
  cowlingGeo.scale(1.2, 0.72, 1.0);
  const cowling = new Mesh(cowlingGeo, redFuselageMat);
  cowling.position.set(0, 1.44, -0.1);
  cowling.castShadow = true;
  root.add(cowling);

  // Exhaust Ports
  for (const sx of [-0.36, 0.36]) {
    const ex = new Mesh(new CylinderGeometry(0.14, 0.18, 0.45, 10), darkMetalMat);
    ex.rotation.x = Math.PI / 2 + 0.15;
    ex.position.set(sx, 1.55, -1.72);
    root.add(ex);
  }

  // Wrap-Around Smoked Cockpit Canopy Bubble
  const canopyGeo = new SphereGeometry(1.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  canopyGeo.scale(0.88, 0.92, 1.45);
  const canopy = new Mesh(canopyGeo, glassCanopyMat);
  canopy.position.set(0, 0.16, 2.05);
  canopy.rotation.x = 0.28;
  root.add(canopy);

  // High-visibility emergency yellow rescue stripe & door trim
  const rescueBand = new Mesh(new BoxGeometry(2.54, 0.24, 3.0), yellowAccentMat);
  rescueBand.position.set(0, -0.12, 0.25);
  root.add(rescueBand);

  // 2. Tapered Structural Tail Boom + Stabilizer Wings + Vertical Fin
  const boomGeo = new CylinderGeometry(0.19, 0.42, 6.2, 12);
  boomGeo.rotateX(Math.PI / 2);
  const boom = new Mesh(boomGeo, redFuselageMat);
  boom.position.set(0, 0.58, -5.6);
  boom.castShadow = true;
  root.add(boom);

  const finShape = new Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-1.1, 0);
  finShape.lineTo(-1.75, 1.75);
  finShape.lineTo(-0.85, 1.82);
  finShape.lineTo(-0.1, 0.35);
  finShape.closePath();
  const finGeo = new ExtrudeGeometry(finShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
  });
  finGeo.translate(0, 0, -0.06);
  finGeo.rotateY(Math.PI / 2);
  const vFin = new Mesh(finGeo, yellowAccentMat);
  vFin.position.set(0, 0.64, -7.8);
  vFin.castShadow = true;
  root.add(vFin);

  const hStab = new Mesh(new BoxGeometry(2.4, 0.08, 0.55), redFuselageMat);
  hStab.position.set(0, 0.58, -7.2);
  root.add(hStab);

  // Spinning Tail Rotor Assembly
  const tailRotorGroup = new Group();
  tailRotorGroup.position.set(0.22, 1.98, -9.05);
  for (let i = 0; i < 4; i++) {
    const blade = new Mesh(new BoxGeometry(0.03, 0.92, 0.11), darkMetalMat);
    blade.rotation.x = (i / 4) * Math.PI * 2;
    tailRotorGroup.add(blade);
  }
  root.add(tailRotorGroup);

  // 3. Tubular Landing Skids
  for (const sx of [-1.1, 1.1]) {
    const skid = new Mesh(new CylinderGeometry(0.06, 0.06, 5.2, 8), darkMetalMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -1.62, 0.35);
    const strutF = new Mesh(new CylinderGeometry(0.05, 0.05, 0.85, 8), darkMetalMat);
    strutF.position.set(sx * 0.86, -1.25, 1.45);
    strutF.rotation.z = sx > 0 ? 0.35 : -0.35;
    const strutR = strutF.clone();
    strutR.position.z = -0.9;
    root.add(skid, strutF, strutR);
  }

  // 4. Main Rotor Hub + 4 Tapered Airfoil Blades (13.6m span) + Motion Blur Disc
  const mainRotorGroup = new Group();
  mainRotorGroup.position.set(0, 1.98, 0.15);

  const mast = new Mesh(new CylinderGeometry(0.18, 0.24, 0.65, 12), darkMetalMat);
  mast.position.set(0, -0.22, 0);
  mainRotorGroup.add(mast);

  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.y = (i / 4) * Math.PI * 2;
    const blade = new Mesh(new BoxGeometry(6.8, 0.045, 0.36), darkMetalMat);
    blade.position.set(3.45, 0.04, 0);
    blade.castShadow = true;
    const tip = new Mesh(new BoxGeometry(0.55, 0.05, 0.37), yellowAccentMat);
    tip.position.set(6.55, 0.04, 0);
    arm.add(blade, tip);
    mainRotorGroup.add(arm);
  }

  const blurDisc = new Mesh(new RingGeometry(1.1, 6.8, 36), rotorDiscMat);
  blurDisc.rotation.x = -Math.PI / 2;
  blurDisc.position.y = 0.03;
  mainRotorGroup.add(blurDisc);
  root.add(mainRotorGroup);

  // 5. Cable-Rigged Bambi Water Drop Bucket under belly
  const bucketRigGroup = new Group();
  bucketRigGroup.position.set(0, -1.0, 0.2);

  const cable = new Mesh(new CylinderGeometry(0.025, 0.025, 4.4, 6), darkMetalMat);
  cable.position.set(0, -2.2, 0);
  bucketRigGroup.add(cable);

  const bucketPts = [
    [0.0, -4.95],
    [0.42, -4.9],
    [0.82, -4.3],
    [0.92, -3.72],
    [0.86, -3.72],
    [0.74, -4.3],
    [0.0, -4.85],
  ].map(([r, y]) => new Vector2(r, y));
  const bucketGeo = new LatheGeometry(bucketPts, 16);
  const bucket = new Mesh(bucketGeo, bucketMat);
  bucket.castShadow = true;
  bucketRigGroup.add(bucket);
  root.add(bucketRigGroup);

  return {
    root,
    mainRotorGroup,
    tailRotorGroup,
    bucketRigGroup,
    bellyDropOriginLocal: [0, -5.8, 0.2],
  };
}
