// ============================================================
// Grounded Realistic Campsite Assembly, Collectible Cleanup Props,
// Charcoal Grill + Stone Campfire & Curved Dirt Forest Road
// Every GLTF prop is scaled accurately in meters via Box3 bounds.
// ============================================================

import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';

function createCheckeredBlanketTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const size = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const darkRed = (x + y) % 2 === 0;
      const stripe = (x % 2 === 0) !== (y % 2 === 0);
      ctx.fillStyle = darkRed ? '#991b1b' : stripe ? '#dca58c' : '#f3ead8';
      ctx.fillRect(x * size, y * size, size, size);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function normalizePropToHeight(obj: Object3D, targetHeightMeters: number): void {
  obj.updateMatrixWorld(true);
  const b = new Box3().setFromObject(obj);
  const h = Math.max(0.01, b.max.y - b.min.y);
  const s = targetHeightMeters / h;
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  const b2 = new Box3().setFromObject(obj);
  const c = b2.getCenter(new Vector3());
  obj.position.set(-c.x, -b2.min.y, -c.z);
}

function normalizePropToWidth(obj: Object3D, targetWidthMeters: number): void {
  obj.updateMatrixWorld(true);
  const b = new Box3().setFromObject(obj);
  const w = Math.max(0.01, b.max.x - b.min.x);
  const s = targetWidthMeters / w;
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  const b2 = new Box3().setFromObject(obj);
  const c = b2.getCenter(new Vector3());
  obj.position.set(-c.x, -b2.min.y, -c.z);
}

export function buildDirtRoadGeometry(): BufferGeometry {
  const spinePts = [
    new Vector3(-34, 0, 178),
    new Vector3(-24, 0, 146),
    new Vector3(-16, 0, 122),
    new Vector3(-13.5, 0, 106),
    new Vector3(-14.5, 0, 92),
  ];
  const curve = new CatmullRomCurve3(spinePts);
  const segments = 92;
  const halfW = 2.65;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const rutCol = new Color('#584836');
  const crownCol = new Color('#716049');
  const edgeCol = new Color('#626342');
  const tmp = new Color();

  const colsPerRow = 5;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const normalX = -tangent.z;
    const normalZ = tangent.x;

    for (let j = 0; j < colsPerRow; j++) {
      const u = (j / (colsPerRow - 1)) * 2 - 1;
      const wx = p.x + normalX * halfW * u;
      const wz = p.z + normalZ * halfW * u;
      const crownHeight = Math.abs(u) > 0.85 ? 0.02 : 0.34 - Math.abs(u) * 0.1;
      const wy = sampleTerrainHeight(wx, wz) + crownHeight;
      positions.push(wx, wy, wz);

      if (Math.abs(u) > 0.85) tmp.copy(edgeCol);
      else if (Math.abs(Math.abs(u) - 0.5) < 0.15) tmp.copy(rutCol);
      else tmp.copy(crownCol);

      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < colsPerRow - 1; j++) {
      const a = i * colsPerRow + j;
      const b = a + 1;
      const c = a + colsPerRow;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geom.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export interface CollectiblePropItem {
  group: Group;
  restPos: Vector3;
  collectStartT: number; // elapsed seconds when picked up & placed into pack/basket
  collectEndT: number;
  targetCarrier: 'basket' | 'cooler';
}

export interface CampSiteAssembly {
  root: Group;
  blanketMesh: Mesh;
  blanketTex: CanvasTexture;
  basketGroup: Group;
  coolerGroup: Group;
  backpackGroup: Group;
  backpackSmallGroup: Group;
  meatGroup: Group;
  bbqCoalMat: MeshStandardMaterial;
  collectibles: CollectiblePropItem[];
  dryGrassGroup: Group;
  dryGrassMat: MeshStandardMaterial;
  tablePos: [number, number, number];
  chairSeatPositions: Array<[number, number, number]>;
}

export async function buildCampSiteAssembly(
  picnicCenterX: number,
  picnicCenterZ: number,
  campfireX: number,
  campfireZ: number,
  emberLandX: number,
  emberLandZ: number
): Promise<CampSiteAssembly> {
  const root = new Group();
  root.name = 'cinematic-campsite-props';

  const [
    tableGltf,
    chairGltf,
    plateGltf,
    bottleGltf,
    panGltf,
    potGltf,
    backpackGltf,
    bonfireGltf,
  ]: Array<GLTF | null> = await Promise.all([
    loadCinematicGLTF('/models/table.glb'),
    loadCinematicGLTF('/models/chair.glb'),
    loadCinematicGLTF('/models/plate.glb'),
    loadCinematicGLTF('/models/bottle.glb'),
    loadCinematicGLTF('/models/pan.glb'),
    loadCinematicGLTF('/models/pot.glb'),
    loadCinematicGLTF('/models/backpack.glb'),
    loadCinematicGLTF('/models/bonfire.glb'),
  ]);

  const woodMat = new MeshStandardMaterial({ color: '#78502d', roughness: 0.85 });
  const aluminumMat = new MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.24,
    metalness: 0.86,
  });
  const enamelBlackMat = new MeshStandardMaterial({
    color: '#1e2024',
    roughness: 0.42,
    metalness: 0.65,
  });
  const meatMat = new MeshStandardMaterial({ color: '#8a3418', roughness: 0.62 });

  // ── 1. Grounded Rustic Folding Picnic Table + 2 Wooden Camp Chairs ─────
  const tableX = picnicCenterX - 1.35;
  const tableZ = picnicCenterZ - 0.15;
  const tableGroundY = sampleTerrainHeight(tableX, tableZ);

  const tableGroup = new Group();
  tableGroup.position.set(tableX, tableGroundY, tableZ);
  tableGroup.rotation.y = 0.22;
  if (tableGltf) {
    const tObj = cloneIsolatedGLTF(tableGltf, true);
    normalizePropToWidth(tObj, 1.32);
    tObj.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && m.material) {
        const std = m.material as MeshStandardMaterial;
        if (std.color) std.color.set('#7a5230');
      }
    });
    tableGroup.add(tObj);
  } else {
    const topGeo = new CylinderGeometry(0.68, 0.68, 0.06, 16);
    const topMesh = new Mesh(topGeo, woodMat);
    topMesh.position.y = 0.72;
    topMesh.castShadow = true;
    tableGroup.add(topMesh);
  }
  root.add(tableGroup);

  tableGroup.updateMatrixWorld(true);
  const tBox = new Box3().setFromObject(tableGroup);
  const tableTopY = tBox.max.y;

  const chairOffsets: Array<{ dx: number; dz: number; lookRot: number }> = [
    { dx: -0.95, dz: 0.18, lookRot: Math.PI / 2 + 0.1 },
    { dx: 0.15, dz: -0.95, lookRot: 0.15 },
  ];
  const chairSeatPositions: Array<[number, number, number]> = [];
  for (const ch of chairOffsets) {
    const cx = tableX + ch.dx;
    const cz = tableZ + ch.dz;
    const cy = sampleTerrainHeight(cx, cz);
    const cg = new Group();
    cg.position.set(cx, cy, cz);
    cg.rotation.y = ch.lookRot;
    if (chairGltf) {
      const cObj = cloneIsolatedGLTF(chairGltf, true);
      normalizePropToHeight(cObj, 0.82);
      cg.add(cObj);
    } else {
      const seat = new Mesh(new CylinderGeometry(0.24, 0.24, 0.44, 12), woodMat);
      seat.position.y = 0.22;
      cg.add(seat);
    }
    root.add(cg);
    chairSeatPositions.push([cx, cy, cz]);
  }

  // ── 2. Checkered Picnic Blanket draped on clearing grass (packed up cleanly!) ──
  const matX = picnicCenterX + 0.72;
  const matZ = picnicCenterZ + 0.95;
  const matY = sampleTerrainHeight(matX, matZ);
  const blanketTex = createCheckeredBlanketTexture();
  const blanketGeo = new PlaneGeometry(2.35, 1.85, 10, 8);
  blanketGeo.rotateX(-Math.PI / 2);
  const bPos = blanketGeo.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const lx = bPos.getX(i);
    const lz = bPos.getZ(i);
    const wy = sampleTerrainHeight(matX + lx, matZ + lz) - matY;
    bPos.setY(i, wy + 0.045 + Math.sin(lx * 2.5) * 0.01);
  }
  blanketGeo.computeVertexNormals();
  const blanketMat = new MeshStandardMaterial({
    map: blanketTex,
    roughness: 0.9,
    side: DoubleSide,
  });
  const blanketMesh = new Mesh(blanketGeo, blanketMat);
  blanketMesh.position.set(matX, matY, matZ);
  blanketMesh.receiveShadow = true;
  root.add(blanketMesh);

  // ── 3. Recognizable Kettle Barbecue Grill + Glowing Coal Bed + Skewers ───
  const grillX = campfireX - 1.38;
  const grillZ = campfireZ + 0.55;
  const grillY = sampleTerrainHeight(grillX, grillZ);
  const grillGroup = new Group();
  grillGroup.position.set(grillX, grillY, grillZ);

  // Kettle drum lower basin & upper dome lid hinged back
  const bowlPts = [
    [0, 0.48],
    [0.26, 0.52],
    [0.36, 0.66],
    [0.38, 0.82],
    [0.35, 0.82],
    [0.33, 0.67],
    [0, 0.52],
  ].map(([r, y]) => new Vector2(r, y));
  const kettleBowl = new Mesh(new LatheGeometry(bowlPts, 18), enamelBlackMat);
  kettleBowl.castShadow = true;
  grillGroup.add(kettleBowl);

  // Open side lid leaning back
  const lidPts = [
    [0.37, 0.0],
    [0.34, 0.14],
    [0.18, 0.24],
    [0.0, 0.26],
  ].map(([r, y]) => new Vector2(r, y));
  const lidMesh = new Mesh(new LatheGeometry(lidPts, 16), enamelBlackMat);
  lidMesh.position.set(0, 0.86, -0.32);
  lidMesh.rotation.x = -1.1;
  grillGroup.add(lidMesh);

  // Rear steel lid-hinge strap + pivot pin joining kettle rim to opened lid
  const hingeBracket = new Mesh(new CylinderGeometry(0.016, 0.016, 0.14, 8), aluminumMat);
  hingeBracket.position.set(0, 0.83, -0.35);
  hingeBracket.rotation.x = -0.38;
  const hingePin = new Mesh(new CylinderGeometry(0.014, 0.014, 0.12, 8), aluminumMat);
  hingePin.rotation.z = Math.PI / 2;
  hingePin.position.set(0, 0.8, -0.36);
  grillGroup.add(hingeBracket, hingePin);

  // 3 steel legs & brace
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new Mesh(new CylinderGeometry(0.016, 0.014, 0.62, 8), aluminumMat);
    leg.position.set(Math.cos(a) * 0.22, 0.28, Math.sin(a) * 0.22);
    leg.rotation.z = Math.cos(a) * 0.14;
    leg.rotation.x = -Math.sin(a) * 0.14;
    grillGroup.add(leg);
  }

  // Hot glowing charcoal briquettes + chrome grate bars
  const bbqCoalMat = new MeshStandardMaterial({
    color: '#451205',
    emissive: '#ff5500',
    emissiveIntensity: 1.4,
    roughness: 0.9,
  });
  const coalBed = new Mesh(new CylinderGeometry(0.32, 0.24, 0.07, 14), bbqCoalMat);
  coalBed.position.y = 0.69;
  grillGroup.add(coalBed);

  for (let gi = -0.26; gi <= 0.26; gi += 0.075) {
    const len = Math.sqrt(Math.max(0.02, 0.34 * 0.34 - gi * gi)) * 2;
    const bar = new Mesh(new CylinderGeometry(0.008, 0.008, len, 6), aluminumMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.81, gi);
    grillGroup.add(bar);
  }

  // Cooking skewers with meat cuts resting cleanly on grate
  const meatGroup = new Group();
  meatGroup.position.set(0, 0.835, 0);
  for (const sz of [-0.1, 0.08]) {
    const skewer = new Mesh(new CylinderGeometry(0.008, 0.008, 0.62, 6), aluminumMat);
    skewer.rotation.z = Math.PI / 2;
    skewer.position.z = sz;
    meatGroup.add(skewer);
    for (const mx of [-0.12, 0, 0.12]) {
      const cut = new Mesh(new SphereGeometry(0.042, 8, 6), meatMat);
      cut.scale.set(1.0, 0.72, 1.15);
      cut.position.set(mx, 0, sz);
      meatGroup.add(cut);
    }
  }
  grillGroup.add(meatGroup);
  root.add(grillGroup);

  // ── 4. Stone-Ringed Campfire Pit (The critical mistake left burning!) ──
  const cfY = sampleTerrainHeight(campfireX, campfireZ);
  const stoneMat = new MeshStandardMaterial({ color: '#6b706a', roughness: 0.92 });
  const ashMat = new MeshStandardMaterial({ color: '#29221d', roughness: 0.96 });

  const ashPan = new Mesh(new CylinderGeometry(0.56, 0.62, 0.06, 14), ashMat);
  ashPan.position.set(campfireX, cfY + 0.03, campfireZ);
  root.add(ashPan);

  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + 0.2;
    const sx = campfireX + Math.cos(ang) * 0.68;
    const sz = campfireZ + Math.sin(ang) * 0.68;
    const sy = sampleTerrainHeight(sx, sz);
    const stone = new Mesh(new DodecahedronGeometry(0.14 + (i % 3) * 0.025, 0), stoneMat);
    stone.scale.set(1.25, 0.7, 0.95);
    stone.rotation.set(i * 0.7, ang, i * 0.4);
    stone.position.set(sx, sy + 0.06, sz);
    stone.castShadow = true;
    root.add(stone);
  }

  if (bonfireGltf) {
    const logs = cloneIsolatedGLTF(bonfireGltf, true);
    normalizePropToWidth(logs, 0.92);
    logs.position.set(campfireX, cfY + 0.04, campfireZ);
    root.add(logs);
  } else {
    for (let i = 0; i < 4; i++) {
      const log = new Mesh(new CylinderGeometry(0.06, 0.075, 0.85, 8), woodMat);
      log.rotation.z = Math.PI / 2 - 0.18;
      log.rotation.y = (i / 4) * Math.PI + 0.3;
      log.position.set(campfireX, cfY + 0.1, campfireZ);
      root.add(log);
    }
  }

  // ── 5. Sculpted Insulated Cooler Box & Wicker Picnic Basket ────────────
  const coolerGroup = new Group();
  const cShape = new Shape();
  cShape.moveTo(-0.24, 0);
  cShape.lineTo(0.24, 0);
  cShape.quadraticCurveTo(0.28, 0, 0.28, 0.04);
  cShape.lineTo(0.28, 0.28);
  cShape.quadraticCurveTo(0.28, 0.33, 0.24, 0.33);
  cShape.lineTo(-0.24, 0.33);
  cShape.quadraticCurveTo(-0.28, 0.33, -0.28, 0.28);
  cShape.lineTo(-0.28, 0.04);
  cShape.quadraticCurveTo(-0.28, 0, -0.24, 0);
  cShape.closePath();
  const cGeo = new ExtrudeGeometry(cShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  cGeo.translate(0, 0, -0.17);
  const coolerBody = new Mesh(
    cGeo,
    new MeshStandardMaterial({ color: '#0e7490', roughness: 0.38 })
  );
  coolerBody.castShadow = true;
  const coolerLid = new Mesh(
    new CylinderGeometry(0.18, 0.18, 0.58, 12),
    new MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
  );
  coolerLid.rotation.z = Math.PI / 2;
  coolerLid.scale.set(0.32, 1.0, 1.08);
  coolerLid.position.y = 0.34;
  coolerGroup.add(coolerBody, coolerLid);
  const coolerStartX = tableX + 0.72;
  const coolerStartZ = tableZ + 0.45;
  coolerGroup.position.set(
    coolerStartX,
    sampleTerrainHeight(coolerStartX, coolerStartZ),
    coolerStartZ
  );
  root.add(coolerGroup);

  const basketGroup = new Group();
  const wickerMat = new MeshStandardMaterial({ color: '#a16c37', roughness: 0.86 });
  const clothMat = new MeshStandardMaterial({ color: '#dc2626', roughness: 0.85 });
  const bPts = [
    [0.0, 0.0],
    [0.18, 0.0],
    [0.23, 0.2],
    [0.21, 0.23],
    [0.18, 0.2],
    [0.0, 0.2],
  ].map(([r, y]) => new Vector2(r, y));
  const bGeo = new LatheGeometry(bPts, 16);
  bGeo.scale(1.22, 1.0, 0.85);
  const bBody = new Mesh(bGeo, wickerMat);
  bBody.castShadow = true;
  const bTrim = new Mesh(new CylinderGeometry(0.22, 0.21, 0.035, 16), clothMat);
  bTrim.scale.set(1.22, 1.0, 0.85);
  bTrim.position.y = 0.2;
  const bHandle = new Mesh(new TorusGeometry(0.18, 0.018, 8, 16, Math.PI), wickerMat);
  bHandle.position.y = 0.22;
  basketGroup.add(bBody, bTrim, bHandle);
  basketGroup.position.set(matX - 0.55, sampleTerrainHeight(matX - 0.55, matZ - 0.25), matZ - 0.25);
  root.add(basketGroup);

  // Backpacks collected by Son & Family
  const backpackGroup = new Group();
  const backpackSmallGroup = new Group();
  if (backpackGltf) {
    const bp1 = cloneIsolatedGLTF(backpackGltf, true);
    normalizePropToHeight(bp1, 0.48);
    backpackGroup.add(bp1);

    const bp2 = cloneIsolatedGLTF(backpackGltf, true);
    normalizePropToHeight(bp2, 0.4);
    bp2.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && m.material) {
        const std = m.material as MeshStandardMaterial;
        if (std.name === 'Green' && std.color) std.color.set('#365378');
      }
    });
    backpackSmallGroup.add(bp2);
  }
  backpackGroup.position.set(matX + 0.82, sampleTerrainHeight(matX + 0.82, matZ + 0.4), matZ + 0.4);
  backpackGroup.rotation.y = -0.65;
  backpackSmallGroup.position.set(tableX - 0.52, sampleTerrainHeight(tableX - 0.52, tableZ + 0.62), tableZ + 0.62);
  backpackSmallGroup.rotation.y = 0.45;
  root.add(backpackGroup, backpackSmallGroup);

  // ── 6. Collectible Plates, Bottles, Pans, Pots & Food Items ────────────
  // Each vanishes into basket / cooler cleanly between t=11.4..14.8s so Scene 03/04 leaves ZERO litter!
  const collectibles: CollectiblePropItem[] = [];
  const registerItem = (
    obj: Object3D,
    wx: number,
    wy: number,
    wz: number,
    collectStartT: number,
    collectEndT: number,
    targetCarrier: 'basket' | 'cooler'
  ) => {
    const g = new Group();
    g.add(obj);
    g.position.set(wx, wy, wz);
    root.add(g);
    collectibles.push({
      group: g,
      restPos: new Vector3(wx, wy, wz),
      collectStartT,
      collectEndT,
      targetCarrier,
    });
  };

  // Plates & drinks on picnic table
  if (plateGltf) {
    for (const [idx, ox, oz] of [
      [0, -0.32, 0.18],
      [1, 0.28, -0.22],
      [2, 0.25, 0.26],
    ] as Array<[number, number, number]>) {
      const p = cloneIsolatedGLTF(plateGltf, true);
      normalizePropToWidth(p, 0.24);
      registerItem(p, tableX + ox, tableTopY + 0.005, tableZ + oz, 11.4 + idx * 0.45, 12.1 + idx * 0.45, 'basket');
    }
    const pMat = cloneIsolatedGLTF(plateGltf, true);
    normalizePropToWidth(pMat, 0.22);
    registerItem(pMat, matX + 0.18, sampleTerrainHeight(matX + 0.18, matZ + 0.08) + 0.05, matZ + 0.08, 12.6, 13.4, 'basket');
  }

  if (bottleGltf) {
    const b1 = cloneIsolatedGLTF(bottleGltf, true);
    normalizePropToHeight(b1, 0.25);
    registerItem(b1, tableX - 0.05, tableTopY + 0.005, tableZ - 0.12, 12.3, 13.0, 'cooler');

    const b2 = cloneIsolatedGLTF(bottleGltf, true);
    normalizePropToHeight(b2, 0.24);
    registerItem(b2, matX - 0.15, sampleTerrainHeight(matX - 0.15, matZ + 0.25) + 0.05, matZ + 0.25, 13.1, 13.8, 'basket');
  }

  if (panGltf) {
    const pan = cloneIsolatedGLTF(panGltf, true);
    normalizePropToWidth(pan, 0.36);
    registerItem(pan, tableX + 0.05, tableTopY + 0.005, tableZ + 0.05, 12.9, 13.7, 'cooler');
  }

  if (potGltf) {
    const pot = cloneIsolatedGLTF(potGltf, true);
    normalizePropToWidth(pot, 0.28);
    registerItem(pot, tableX - 0.35, tableTopY + 0.005, tableZ - 0.24, 13.3, 14.1, 'cooler');
  }

  // ── 7. Dry Golden Meadow Grass Tussocks & Tinder Twigs [EMBER_LANDING_POS] ──
  const dryGrassGroup = new Group();
  const dryGrassMat = new MeshStandardMaterial({
    color: '#8a783d',
    roughness: 0.94,
    side: DoubleSide,
  });
  const twigMat = new MeshStandardMaterial({
    color: '#5c4630',
    roughness: 0.96,
  });

  // Natural gently arcing tapered grass blade (~0.24m length, bends organically outward)
  const bladeShape = new Shape();
  bladeShape.moveTo(-0.022, 0);
  bladeShape.lineTo(0.022, 0);
  bladeShape.quadraticCurveTo(0.026, 0.12, 0.055, 0.24);
  bladeShape.quadraticCurveTo(0.015, 0.15, -0.008, 0.08);
  bladeShape.closePath();
  const bladeGeo = new ExtrudeGeometry(bladeShape, { depth: 0.005, bevelEnabled: false });
  const twigGeo = new CylinderGeometry(0.009, 0.005, 0.36, 5);

  for (let i = 0; i < 42; i++) {
    const a = i * 2.3999;
    const rad = Math.sqrt(i / 42) * 3.2;
    const gx = emberLandX + Math.cos(a) * rad;
    const gz = emberLandZ + Math.sin(a) * rad;
    const gy = sampleTerrainHeight(gx, gz);
    const tuft = new Group();
    tuft.position.set(gx, gy - 0.025, gz);
    for (let k = 0; k < 7; k++) {
      const bMesh = new Mesh(bladeGeo, dryGrassMat);
      const yaw = (k / 7) * Math.PI * 2 + a * 0.7;
      bMesh.rotation.order = 'YXZ';
      bMesh.rotation.y = yaw;
      bMesh.rotation.x = 0.42 + (k % 3) * 0.22;
      bMesh.scale.setScalar(0.72 + (i % 4) * 0.14);
      tuft.add(bMesh);
    }
    if (i % 3 === 0 && rad < 2.2) {
      const twig = new Mesh(twigGeo, twigMat);
      twig.rotation.order = 'YXZ';
      twig.rotation.y = a * 1.7;
      twig.rotation.z = Math.PI / 2 - 0.08;
      twig.position.set(0.05, 0.03, 0);
      tuft.add(twig);
    }
    dryGrassGroup.add(tuft);
  }
  root.add(dryGrassGroup);

  return {
    root,
    blanketMesh,
    blanketTex,
    basketGroup,
    coolerGroup,
    backpackGroup,
    backpackSmallGroup,
    meatGroup,
    bbqCoalMat,
    collectibles,
    dryGrassGroup,
    dryGrassMat,
    tablePos: [tableX, tableGroundY, tableZ],
    chairSeatPositions,
  };
}
