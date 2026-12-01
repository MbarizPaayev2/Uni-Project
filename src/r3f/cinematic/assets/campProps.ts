// ============================================================
// Grounded Picnic Camp Props & Forest Dirt Access Road Builder
// All elements conform cleanly to sampleTerrainHeight(x, z).
// ============================================================

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';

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

  const colsPerRow = 5; // [-halfW, -0.5*halfW, 0, +0.5*halfW, +halfW]
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const normalX = -tangent.z;
    const normalZ = tangent.x;

    for (let j = 0; j < colsPerRow; j++) {
      const u = (j / (colsPerRow - 1)) * 2 - 1; // [-1..1]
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

export interface CampSiteAssembly {
  root: Group;
  basketGroup: Group;
  blanketTex: CanvasTexture;
  meatGroup: Group;
}

export function buildCampSiteAssembly(
  picnicCenterX: number,
  picnicCenterZ: number,
  campfireX: number,
  campfireZ: number
): CampSiteAssembly {
  const root = new Group();
  root.name = 'cinematic-campsite-props';

  const blanketTex = createCheckeredBlanketTexture();

  // 1. Checkered Picnic Blanket draped onto clearing grass slope
  const blanketGeo = new PlaneGeometry(3.2, 2.5, 10, 8);
  blanketGeo.rotateX(-Math.PI / 2);
  const bPos = blanketGeo.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const lx = bPos.getX(i);
    const lz = bPos.getZ(i);
    const wy = sampleTerrainHeight(picnicCenterX + lx, picnicCenterZ + lz);
    bPos.setY(i, wy + 0.055 + Math.sin(lx * 2.2) * 0.012);
  }
  blanketGeo.computeVertexNormals();
  const blanketMat = new MeshStandardMaterial({
    map: blanketTex,
    roughness: 0.9,
    side: DoubleSide,
  });
  const blanketMesh = new Mesh(blanketGeo, blanketMat);
  blanketMesh.position.set(picnicCenterX, 0, picnicCenterZ);
  blanketMesh.receiveShadow = true;
  root.add(blanketMesh);

  // Ceramic Plates + Food + Thermos resting on blanket
  const bY = (dx: number, dz: number) =>
    sampleTerrainHeight(picnicCenterX + dx, picnicCenterZ + dz) + 0.075;
  const plateMat = new MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
  const appleMat = new MeshStandardMaterial({ color: '#b91c1c', roughness: 0.4 });
  const steelMat = new MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.22,
    metalness: 0.85,
  });

  for (const [ox, oz] of [
    [-0.55, 0.38],
    [0.52, -0.35],
    [-0.45, -0.45],
  ]) {
    const plate = new Mesh(new CylinderGeometry(0.18, 0.14, 0.025, 12), plateMat);
    plate.position.set(picnicCenterX + ox, bY(ox, oz), picnicCenterZ + oz);
    root.add(plate);
  }

  const apple = new Mesh(new SphereGeometry(0.065, 8, 8), appleMat);
  apple.position.set(picnicCenterX + 0.5, bY(0.5, -0.35) + 0.06, picnicCenterZ - 0.35);
  root.add(apple);

  const thermosPts = [
    [0.0, 0.0],
    [0.055, 0.0],
    [0.055, 0.25],
    [0.038, 0.31],
    [0.036, 0.36],
    [0.0, 0.36],
  ].map(([r, y]) => new Vector2(r, y));
  const thermos = new Mesh(new LatheGeometry(thermosPts, 10), steelMat);
  thermos.position.set(picnicCenterX + 0.18, bY(0.18, 0.12), picnicCenterZ + 0.12);
  thermos.castShadow = true;
  root.add(thermos);

  // 2. Wicker Picnic Basket (moves cleanly when mother packs up at 12.2s)
  const basketGroup = new Group();
  const wickerMat = new MeshStandardMaterial({ color: '#9c6e3b', roughness: 0.88 });
  const clothMat = new MeshStandardMaterial({ color: '#dc2626', roughness: 0.85 });

  const basketPts = [
    [0.0, 0.0],
    [0.19, 0.0],
    [0.24, 0.22],
    [0.22, 0.25],
    [0.19, 0.22],
    [0.0, 0.22],
  ].map(([r, y]) => new Vector2(r, y));
  const basketBodyGeo = new LatheGeometry(basketPts, 14);
  basketBodyGeo.scale(1.25, 1.0, 0.85);
  const basketBody = new Mesh(basketBodyGeo, wickerMat);
  basketBody.castShadow = true;
  const basketTrim = new Mesh(new CylinderGeometry(0.24, 0.23, 0.04, 14), clothMat);
  basketTrim.scale.set(1.25, 1.0, 0.85);
  basketTrim.position.y = 0.22;
  const handle = new Mesh(new TorusGeometry(0.19, 0.018, 6, 14, Math.PI), wickerMat);
  handle.position.y = 0.24;
  basketGroup.add(basketBody, basketTrim, handle);
  basketGroup.position.set(
    picnicCenterX - 0.72,
    bY(-0.72, 0.15) - 0.02,
    picnicCenterZ + 0.15
  );
  root.add(basketGroup);

  // 3. Stone-Ringed Campfire Pit + Charred Oak Logs + Iron Cooking Tripod & Skewers
  const cfY = sampleTerrainHeight(campfireX, campfireZ);
  const stoneMat = new MeshStandardMaterial({ color: '#6b706a', roughness: 0.92 });
  const logMat = new MeshStandardMaterial({ color: '#3b2416', roughness: 0.95 });
  const ashMat = new MeshStandardMaterial({ color: '#29221d', roughness: 0.96 });
  const ironMat = new MeshStandardMaterial({
    color: '#202226',
    roughness: 0.52,
    metalness: 0.82,
  });
  const meatMat = new MeshStandardMaterial({ color: '#7c2d12', roughness: 0.65 });

  // Scorched ash pit pan
  const ashPan = new Mesh(new CylinderGeometry(0.56, 0.6, 0.06, 14), ashMat);
  ashPan.position.set(campfireX, cfY + 0.03, campfireZ);
  root.add(ashPan);

  // 9 Natural uneven river stones bordering pit
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + 0.2;
    const sx = campfireX + Math.cos(ang) * 0.66;
    const sz = campfireZ + Math.sin(ang) * 0.66;
    const sy = sampleTerrainHeight(sx, sz);
    const stone = new Mesh(new DodecahedronGeometry(0.14 + (i % 3) * 0.03, 0), stoneMat);
    stone.scale.set(1.25, 0.7, 0.95);
    stone.rotation.set(i * 0.7, ang, i * 0.4);
    stone.position.set(sx, sy + 0.07, sz);
    stone.castShadow = true;
    root.add(stone);
  }

  // 4 Crossed Campfire Logs
  for (let i = 0; i < 4; i++) {
    const log = new Mesh(new CylinderGeometry(0.065, 0.078, 0.88, 8), logMat);
    const ang = (i / 4) * Math.PI + 0.25;
    log.rotation.z = Math.PI / 2 - 0.16;
    log.rotation.y = ang;
    log.position.set(campfireX, cfY + 0.11, campfireZ);
    log.castShadow = true;
    root.add(log);
  }

  // Iron tripod cooking stand + suspended skewer grate with roasting meat
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new Mesh(new CylinderGeometry(0.016, 0.02, 1.38, 6), ironMat);
    leg.position.set(
      campfireX + Math.cos(a) * 0.34,
      cfY + 0.58,
      campfireZ + Math.sin(a) * 0.34
    );
    leg.rotation.z = Math.cos(a) * 0.32;
    leg.rotation.x = -Math.sin(a) * 0.32;
    root.add(leg);
  }

  const meatGroup = new Group();
  meatGroup.position.set(campfireX, cfY + 0.48, campfireZ);
  const skewer = new Mesh(new CylinderGeometry(0.012, 0.012, 0.72, 6), ironMat);
  skewer.rotation.z = Math.PI / 2;
  meatGroup.add(skewer);
  for (const mx of [-0.14, 0, 0.14]) {
    const cut = new Mesh(new SphereGeometry(0.062, 8, 6), meatMat);
    cut.scale.set(0.95, 0.75, 1.15);
    cut.position.set(mx, 0, 0);
    meatGroup.add(cut);
  }
  root.add(meatGroup);

  return { root, basketGroup, blanketTex, meatGroup };
}
