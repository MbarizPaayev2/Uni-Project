// ============================================================
// Articulated Procedural Human Character Builder & Gait Animator
// Replaces blocky primitives with anatomically tapered LatheGeometry
// body shells, tailored outerwear, extruded boots, contoured cranium
// + nose/hair silhouettes, and multi-joint hierarchical animation.
// ============================================================

import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  Vector2,
} from 'three';

export type HumanRole = 'father' | 'mother' | 'son' | 'daughter' | 'firefighter';

export interface HumanRig {
  root: Group;
  pelvis: Group;
  spine: Group;
  headGroup: Group;
  leftShoulder: Group;
  leftElbow: Group;
  rightShoulder: Group;
  rightElbow: Group;
  leftHip: Group;
  leftKnee: Group;
  rightHip: Group;
  rightKnee: Group;
  propMountRight: Group;
  heightMeters: number;
}

interface RolePalette {
  height: number;
  shirtHex: string;
  jacketHex: string;
  pantsHex: string;
  skinHex: string;
  hairHex: string;
  bootHex: string;
  shoulderScale: number;
  hipScale: number;
  isLongHair?: boolean;
  isTwinBun?: boolean;
  isFirefighter?: boolean;
}

const ROLE_PALETTES: Record<HumanRole, RolePalette> = {
  father: {
    height: 1.8,
    shirtHex: '#8d4329',
    jacketHex: '#3f533a',
    pantsHex: '#2b3a4a',
    skinHex: '#e2b18d',
    hairHex: '#2c221c',
    bootHex: '#3a271a',
    shoulderScale: 1.08,
    hipScale: 0.96,
  },
  mother: {
    height: 1.66,
    shirtHex: '#e6dcc8',
    jacketHex: '#5a7360',
    pantsHex: '#314358',
    skinHex: '#e9bda0',
    hairHex: '#5c2d1b',
    bootHex: '#4b3325',
    shoulderScale: 0.9,
    hipScale: 1.04,
    isLongHair: true,
  },
  son: {
    height: 1.32,
    shirtHex: '#35608c',
    jacketHex: '#2c527a',
    pantsHex: '#4f4635',
    skinHex: '#eabfa1',
    hairHex: '#3b2b20',
    bootHex: '#2e2b27',
    shoulderScale: 0.88,
    hipScale: 0.88,
  },
  daughter: {
    height: 1.18,
    shirtHex: '#c95c38',
    jacketHex: '#d97648',
    pantsHex: '#2f3447',
    skinHex: '#ecc3a6',
    hairHex: '#4a291a',
    bootHex: '#513128',
    shoulderScale: 0.85,
    hipScale: 0.86,
    isTwinBun: true,
  },
  firefighter: {
    height: 1.82,
    shirtHex: '#1b2129',
    jacketHex: '#1e242c',
    pantsHex: '#1b2028',
    skinHex: '#dca682',
    hairHex: '#221d1a',
    bootHex: '#141517',
    shoulderScale: 1.14,
    hipScale: 1.0,
    isFirefighter: true,
  },
};

function createBootGeometry(scale = 1): ExtrudeGeometry {
  const shape = new Shape();
  shape.moveTo(-0.045, 0.0);
  shape.lineTo(0.115, 0.0);
  shape.quadraticCurveTo(0.145, 0.015, 0.138, 0.048);
  shape.lineTo(0.055, 0.068);
  shape.lineTo(0.032, 0.11);
  shape.lineTo(-0.042, 0.11);
  shape.lineTo(-0.052, 0.02);
  shape.closePath();

  const geom = new ExtrudeGeometry(shape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    steps: 1,
  });
  geom.translate(0, 0, -0.034);
  geom.rotateY(-Math.PI / 2); // Forward along +Z
  geom.scale(scale, scale, scale);
  geom.computeVertexNormals();
  return geom;
}

function createContouredLimbLathe(
  pointsXZ: Array<[number, number]>,
  segments = 12
): LatheGeometry {
  const pts = pointsXZ.map(([r, y]) => new Vector2(r, y));
  const geom = new LatheGeometry(pts, segments);
  geom.computeVertexNormals();
  return geom;
}

export function buildDetailedHumanRig(role: HumanRole): HumanRig {
  const pal = ROLE_PALETTES[role];
  const scale = pal.height / 1.75;

  const root = new Group();
  root.name = `human-${role}`;

  const skinMat = new MeshStandardMaterial({
    color: pal.skinHex,
    roughness: 0.68,
    metalness: 0.02,
  });
  const jacketMat = new MeshStandardMaterial({
    color: pal.jacketHex,
    roughness: 0.85,
    metalness: 0.04,
  });
  const shirtMat = new MeshStandardMaterial({
    color: pal.shirtHex,
    roughness: 0.88,
  });
  const pantsMat = new MeshStandardMaterial({
    color: pal.pantsHex,
    roughness: 0.88,
  });
  const bootMat = new MeshStandardMaterial({
    color: pal.bootHex,
    roughness: 0.72,
    metalness: 0.1,
  });
  const hairMat = new MeshStandardMaterial({
    color: pal.hairHex,
    roughness: 0.82,
  });

  // 1. Pelvis / Waist Anchor (~0.92m at s=1)
  const pelvis = new Group();
  pelvis.position.set(0, 0.91 * scale, 0);
  root.add(pelvis);

  const hipGeo = createContouredLimbLathe(
    [
      [0.01, -0.05],
      [0.145 * pal.hipScale, -0.01],
      [0.158 * pal.hipScale, 0.07],
      [0.132, 0.14],
    ],
    14
  );
  hipGeo.scale(scale, scale, scale * 0.72);
  const hipMesh = new Mesh(hipGeo, pantsMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // 2. Spine -> Contoured Torso & Jacket Collar
  const spine = new Group();
  spine.position.set(0, 0.09 * scale, 0);
  pelvis.add(spine);

  const torsoGeo = createContouredLimbLathe(
    [
      [0.128, 0.0],
      [0.136, 0.14],
      [0.168 * pal.shoulderScale, 0.34],
      [0.155 * pal.shoulderScale, 0.44],
      [0.072, 0.49],
      [0.052, 0.52],
    ],
    16
  );
  torsoGeo.scale(scale, scale, scale * 0.68);
  const torsoMesh = new Mesh(torsoGeo, jacketMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spine.add(torsoMesh);

  // Shirt chest V-insert / Firefighter reflective stripes
  if (pal.isFirefighter) {
    const stripeMat = new MeshStandardMaterial({
      color: '#d9f942',
      emissive: '#a3be1d',
      emissiveIntensity: 0.22,
      roughness: 0.42,
    });
    const chestBandGeo = new CylinderGeometry(
      0.16 * pal.shoulderScale * scale,
      0.145 * scale,
      0.05 * scale,
      14
    );
    chestBandGeo.scale(1, 1, 0.7);
    const chestBand = new Mesh(chestBandGeo, stripeMat);
    chestBand.position.set(0, 0.24 * scale, 0);
    spine.add(chestBand);

    const lowerBand = chestBand.clone();
    lowerBand.scale.set(0.92, 0.9, 0.92);
    lowerBand.position.set(0, 0.08 * scale, 0);
    spine.add(lowerBand);
  } else {
    const collarGeo = new CylinderGeometry(
      0.068 * scale,
      0.078 * scale,
      0.08 * scale,
      10
    );
    collarGeo.scale(1, 1, 0.8);
    const collarMesh = new Mesh(collarGeo, shirtMat);
    collarMesh.position.set(0, 0.46 * scale, 0.015 * scale);
    spine.add(collarMesh);
  }

  // 3. Neck, Sculpted Head, Facial Jaw/Nose Silhouette & Hair / Helmet
  const headGroup = new Group();
  headGroup.position.set(0, 0.5 * scale, 0);
  spine.add(headGroup);

  const neckGeo = createContouredLimbLathe(
    [
      [0.052, 0.0],
      [0.046, 0.055],
      [0.052, 0.095],
    ],
    10
  );
  neckGeo.scale(scale, scale, scale);
  const neckMesh = new Mesh(neckGeo, skinMat);
  headGroup.add(neckMesh);

  const craniumGeo = createContouredLimbLathe(
    [
      [0.005, 0.06],
      [0.068, 0.085],
      [0.094, 0.14],
      [0.098, 0.21],
      [0.082, 0.265],
      [0.04, 0.292],
      [0.0, 0.3],
    ],
    16
  );
  craniumGeo.scale(scale * 0.9, scale, scale * 1.02);
  const headMesh = new Mesh(craniumGeo, skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle anatomical nose bridge profile so silhouette reads clearly in close-up
  const noseGeo = new SphereGeometry(0.018 * scale, 8, 8);
  noseGeo.scale(0.85, 1.35, 1.3);
  const noseMesh = new Mesh(noseGeo, skinMat);
  noseMesh.position.set(0, 0.17 * scale, 0.096 * scale);
  headGroup.add(noseMesh);

  if (pal.isFirefighter) {
    const helmetMat = new MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.32,
      metalness: 0.18,
    });
    const helmetShell = createContouredLimbLathe(
      [
        [0.135, 0.21],
        [0.118, 0.23],
        [0.114, 0.285],
        [0.082, 0.325],
        [0.0, 0.342],
      ],
      16
    );
    helmetShell.scale(scale * 0.96, scale, scale * 1.12);
    const helmet = new Mesh(helmetShell, helmetMat);
    helmet.castShadow = true;
    headGroup.add(helmet);

    const visorMat = new MeshStandardMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.55,
      roughness: 0.15,
      metalness: 0.4,
    });
    const visorGeo = new CylinderGeometry(
      0.106 * scale,
      0.106 * scale,
      0.065 * scale,
      14,
      1,
      true,
      -Math.PI * 0.35,
      Math.PI * 0.7
    );
    const visor = new Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.18 * scale, 0.008 * scale);
    headGroup.add(visor);
  } else {
    const hairCapGeo = createContouredLimbLathe(
      [
        [0.072, 0.13],
        [0.103, 0.19],
        [0.106, 0.245],
        [0.088, 0.288],
        [0.0, 0.312],
      ],
      14
    );
    hairCapGeo.scale(scale * 0.92, scale, scale * 1.04);
    const hairCap = new Mesh(hairCapGeo, hairMat);
    hairCap.position.set(0, 0.005 * scale, -0.015 * scale);
    hairCap.castShadow = true;
    headGroup.add(hairCap);

    if (pal.isLongHair) {
      const bunGeo = new SphereGeometry(0.055 * scale, 10, 10);
      bunGeo.scale(1.15, 1.35, 1.0);
      const hairBack = new Mesh(bunGeo, hairMat);
      hairBack.position.set(0, 0.145 * scale, -0.09 * scale);
      headGroup.add(hairBack);
    }
    if (pal.isTwinBun) {
      const bunGeo = new SphereGeometry(0.038 * scale, 8, 8);
      const bL = new Mesh(bunGeo, hairMat);
      bL.position.set(-0.085 * scale, 0.21 * scale, -0.04 * scale);
      const bR = bL.clone();
      bR.position.x = 0.085 * scale;
      headGroup.add(bL, bR);
    }
  }

  // 4. Articulated Arms (Shoulder -> Joint Cap -> Upper Arm -> Elbow -> Forearm -> Hand)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new Group();
    shoulder.position.set(
      side * 0.185 * pal.shoulderScale * scale,
      0.43 * scale,
      0
    );
    spine.add(shoulder);

    const shoulderCap = new Mesh(new SphereGeometry(0.056 * scale, 10, 8), jacketMat);
    shoulderCap.castShadow = true;
    shoulder.add(shoulderCap);

    const upperArmGeo = createContouredLimbLathe(
      [
        [0.036, -0.25],
        [0.048, -0.14],
        [0.056, -0.03],
        [0.042, 0.02],
        [0.0, 0.03],
      ],
      10
    );
    upperArmGeo.scale(scale, scale, scale);
    const upperMesh = new Mesh(upperArmGeo, jacketMat);
    upperMesh.castShadow = true;
    shoulder.add(upperMesh);

    const elbow = new Group();
    elbow.position.set(0, -0.25 * scale, 0);
    shoulder.add(elbow);

    const elbowCap = new Mesh(
      new SphereGeometry(0.042 * scale, 8, 8),
      pal.isFirefighter ? jacketMat : shirtMat
    );
    elbow.add(elbowCap);

    const forearmGeo = createContouredLimbLathe(
      [
        [0.028, -0.22],
        [0.038, -0.1],
        [0.042, 0.0],
      ],
      10
    );
    forearmGeo.scale(scale, scale, scale);
    const forearmMesh = new Mesh(
      forearmGeo,
      pal.isFirefighter ? jacketMat : shirtMat
    );
    forearmMesh.castShadow = true;
    elbow.add(forearmMesh);

    const handGeo = new SphereGeometry(0.032 * scale, 8, 8);
    handGeo.scale(0.85, 1.25, 0.65);
    const handMat = pal.isFirefighter ? bootMat : skinMat;
    const handMesh = new Mesh(handGeo, handMat);
    handMesh.position.set(0, -0.245 * scale, 0);
    elbow.add(handMesh);

    const propMount = new Group();
    propMount.position.set(0, -0.25 * scale, 0.02 * scale);
    elbow.add(propMount);

    return { shoulder, elbow, propMount };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 5. Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Boot)
  const buildLeg = (side: -1 | 1) => {
    const hip = new Group();
    hip.position.set(side * 0.092 * pal.hipScale * scale, -0.02 * scale, 0);
    pelvis.add(hip);

    const thighGeo = createContouredLimbLathe(
      [
        [0.056, -0.43],
        [0.072, -0.22],
        [0.084, -0.05],
        [0.068, 0.02],
      ],
      12
    );
    thighGeo.scale(scale, scale, scale);
    const thighMesh = new Mesh(thighGeo, pantsMat);
    thighMesh.castShadow = true;
    hip.add(thighMesh);

    const knee = new Group();
    knee.position.set(0, -0.43 * scale, 0);
    hip.add(knee);

    const shinGeo = createContouredLimbLathe(
      [
        [0.043, -0.39],
        [0.055, -0.18],
        [0.056, 0.0],
      ],
      10
    );
    shinGeo.scale(scale, scale, scale);
    const shinMesh = new Mesh(shinGeo, pantsMat);
    shinMesh.castShadow = true;
    knee.add(shinMesh);

    const bootGeo = createBootGeometry(scale);
    const bootMesh = new Mesh(bootGeo, bootMat);
    bootMesh.position.set(0, -0.46 * scale, 0);
    bootMesh.castShadow = true;
    knee.add(bootMesh);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    pelvis,
    spine,
    headGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    propMountRight: rightArm.propMount,
    heightMeters: pal.height,
  };
}

export type HumanPoseMode =
  | 'cook_grill'
  | 'sit_blanket'
  | 'play_run'
  | 'walk'
  | 'pack_basket'
  | 'firefighter_hose';

export function animateHumanRig(
  rig: HumanRig,
  pose: HumanPoseMode,
  phaseSec: number
): void {
  const s = rig.heightMeters / 1.75;

  // Reset defaults smoothly before applying pose
  rig.pelvis.position.y = 0.91 * s;
  rig.pelvis.rotation.set(0, 0, 0);
  rig.spine.rotation.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftHip.rotation.set(0, 0, 0);
  rig.rightHip.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  rig.leftShoulder.rotation.set(0, 0, 0.08);
  rig.rightShoulder.rotation.set(0, 0, -0.08);
  rig.leftElbow.rotation.set(-0.15, 0, 0);
  rig.rightElbow.rotation.set(-0.15, 0, 0);

  if (pose === 'cook_grill') {
    const breath = Math.sin(phaseSec * 1.9);
    const tend = Math.sin(phaseSec * 2.5);
    rig.spine.rotation.x = 0.14 + breath * 0.025;
    rig.headGroup.rotation.x = 0.16;
    rig.headGroup.rotation.y = Math.sin(phaseSec * 0.85) * 0.14;
    rig.rightShoulder.rotation.x = -0.58 + tend * 0.12;
    rig.rightElbow.rotation.x = -0.68 + Math.cos(phaseSec * 2.5) * 0.1;
    rig.leftShoulder.rotation.x = -0.24;
    rig.leftElbow.rotation.x = -0.55;
    return;
  }

  if (pose === 'sit_blanket') {
    rig.pelvis.position.y = 0.17 * s;
    rig.spine.rotation.x = 0.06 + Math.sin(phaseSec * 1.5) * 0.025;
    rig.headGroup.rotation.y = Math.sin(phaseSec * 0.9) * 0.18;
    rig.headGroup.rotation.x = 0.1;
    // Cross-kneeled seated posture on blanket
    rig.leftHip.rotation.set(-1.35, 0.25, 0);
    rig.rightHip.rotation.set(-1.35, -0.25, 0);
    rig.leftKnee.rotation.x = 1.65;
    rig.rightKnee.rotation.x = 1.65;
    rig.rightShoulder.rotation.x = -0.45 + Math.sin(phaseSec * 2.1) * 0.08;
    rig.rightElbow.rotation.x = -0.55;
    rig.leftShoulder.rotation.x = -0.35;
    rig.leftElbow.rotation.x = -0.4;
    return;
  }

  if (pose === 'pack_basket') {
    const bend = 0.45 + Math.sin(phaseSec * 3.1) * 0.15;
    rig.pelvis.position.y = 0.78 * s;
    rig.spine.rotation.x = bend;
    rig.leftHip.rotation.x = -0.32;
    rig.rightHip.rotation.x = -0.25;
    rig.leftKnee.rotation.x = 0.42;
    rig.rightKnee.rotation.x = 0.36;
    rig.leftShoulder.rotation.x = -0.75;
    rig.rightShoulder.rotation.x = -0.82 + Math.cos(phaseSec * 3.1) * 0.14;
    rig.leftElbow.rotation.x = -0.45;
    rig.rightElbow.rotation.x = -0.45;
    return;
  }

  if (pose === 'firefighter_hose') {
    const brace = Math.sin(phaseSec * 4.5) * 0.03;
    rig.pelvis.position.y = 0.84 * s;
    rig.spine.rotation.x = 0.18 + brace;
    rig.leftHip.rotation.x = -0.34;
    rig.rightHip.rotation.x = 0.28;
    rig.leftKnee.rotation.x = 0.42;
    rig.rightKnee.rotation.x = 0.18;
    rig.leftShoulder.rotation.x = -0.82;
    rig.rightShoulder.rotation.x = -0.76 + brace;
    rig.leftShoulder.rotation.y = 0.22;
    rig.rightShoulder.rotation.y = -0.24;
    rig.leftElbow.rotation.x = -0.62;
    rig.rightElbow.rotation.x = -0.58;
    return;
  }

  // Natural bipedal walk or child play jog
  const freq = pose === 'play_run' ? 6.8 : 4.6;
  const amp = pose === 'play_run' ? 0.62 : 0.44;
  const swing = Math.sin(phaseSec * freq);
  const swingOpp = Math.sin(phaseSec * freq + Math.PI);
  rig.pelvis.position.y = (0.9 + Math.abs(Math.cos(phaseSec * freq)) * 0.035) * s;
  rig.spine.rotation.x = pose === 'play_run' ? 0.14 : 0.06;
  rig.spine.rotation.y = swing * 0.06;

  rig.leftHip.rotation.x = swing * amp;
  rig.rightHip.rotation.x = swingOpp * amp;
  rig.leftKnee.rotation.x = Math.max(0.05, -swing * amp * 1.1 + 0.15);
  rig.rightKnee.rotation.x = Math.max(0.05, -swingOpp * amp * 1.1 + 0.15);

  rig.leftShoulder.rotation.x = swingOpp * amp * 0.85;
  rig.rightShoulder.rotation.x = swing * amp * 0.85;
  rig.leftElbow.rotation.x = pose === 'play_run' ? -0.95 : -0.35;
  rig.rightElbow.rotation.x = pose === 'play_run' ? -0.95 : -0.35;
}
