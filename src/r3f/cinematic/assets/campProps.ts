// ============================================================
// Grounded Realistic Campsite Assembly, Collectible Cleanup Props,
// Blender 5.3 GLB Picnic/BBQ Gear & Curved Dirt Forest Road
// Every GLTF prop is scaled accurately in meters via Box3 bounds.
// ============================================================

import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
  RepeatWrapping,
  Shape,
  Texture,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assetLoader';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';

import { PACK_ITEMS, type PackItemId } from '../familyChoreography';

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

interface TrackedCampDisposables {
  geometries: Set<BufferGeometry>;
  materials: Set<Material>;
  textures: Set<Texture>;
}

/**
 * Disposes overwritten per-instance cloned/procedural materials after replacing
 * `mesh.material`, provided they are no longer referenced anywhere inside `root`.
 * Safe with `loadCinematicGLTF` cache because `cloneIsolatedGLTF` clones materials
 * per mesh and `Material.dispose()` leaves shared GLTF textures intact.
 */
function disposeReplacedMeshMaterials(
  root: Object3D,
  prevMaterial: Material | Material[] | undefined,
  nextMaterial: Material
): void {
  if (!prevMaterial) return;
  const prevList = Array.isArray(prevMaterial) ? prevMaterial : [prevMaterial];

  const retained = new Set<Material>();
  root.traverse((obj) => {
    const m = obj as Mesh;
    if (!m.isMesh || !m.material) return;
    if (Array.isArray(m.material)) {
      for (const mat of m.material) retained.add(mat);
    } else {
      retained.add(m.material);
    }
  });

  const disposed = new Set<Material>();
  for (const prev of prevList) {
    if (
      prev !== nextMaterial &&
      !disposed.has(prev) &&
      !retained.has(prev) &&
      !prev.userData?.__sharedGltfMaterial
    ) {
      disposed.add(prev);
      prev.dispose();
    }
  }
}

export function disposeCampSiteAssembly(camp: CampSiteAssembly): void {
  camp.root.traverse((obj) => {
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

  const tracker = camp.root.userData.__trackedDisposables as TrackedCampDisposables | undefined;
  if (tracker) {
    for (const geo of tracker.geometries) {
      if (!geo.userData?.__sharedGltfGeometry) geo.dispose();
    }
    for (const mat of tracker.materials) {
      if (!mat.userData?.__sharedGltfMaterial) mat.dispose();
    }
    for (const tex of tracker.textures) {
      tex.dispose();
    }
    tracker.geometries.clear();
    tracker.materials.clear();
    tracker.textures.clear();
  }

  camp.blanketTex.dispose();
  camp.bbqCoalMat.dispose();
  camp.dryGrassMat.dispose();
}

export interface PicnicItem {
  group: Group;
  restPos: Vector3;
  /** Set when a family member packs this item by hand on camera. */
  packId: PackItemId | null;
}

export interface CampSiteAssembly {
  root: Group;
  blanketMesh: Mesh;
  blanketTex: CanvasTexture;
  tentGroup: Group;
  basketGroup: Group;
  coolerGroup: Group;
  coolerLidPivot: Object3D | null;
  backpackGroup: Group;
  backpackSmallGroup: Group;
  grillGroup: Group;
  meatGroup: Group;
  bbqLidPivot: Object3D | null;
  bbqCoalMat: MeshStandardMaterial;
  items: PicnicItem[];
  chairs: Group[];
  tentPoles: Group;
  tentFabric: Group;
  tentBagGroup: Group;
  blanketRollGroup: Group;
  trashGroup: Group;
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

  const tracker: TrackedCampDisposables = {
    geometries: new Set<BufferGeometry>(),
    materials: new Set<Material>(),
    textures: new Set<Texture>(),
  };
  root.userData.__trackedDisposables = tracker;
  const trackGeo = <T extends BufferGeometry>(geo: T): T => {
    tracker.geometries.add(geo);
    return geo;
  };
  const trackMat = <T extends Material>(mat: T): T => {
    tracker.materials.add(mat);
    return mat;
  };
  const trackTex = <T extends Texture>(tex: T): T => {
    tracker.textures.add(tex);
    return tex;
  };

  const [
    tableGltf,
    chairGltf,
    tentGltf,
    bbqGltf,
    coolerGltf,
    basketGltf,
    trashBagGltf,
    firstAidGltf,
    lanternGltf,
    thermosGltf,
    stumpGltf,
    fallenLogGltf,
    plateGltf,
    bottleGltf,
    panGltf,
    potGltf,
    backpackGltf,
    bonfireGltf,
  ]: Array<GLTF | null> = await Promise.all([
    loadCinematicGLTF('/models/picnic_table.glb'),
    loadCinematicGLTF('/models/camping_chair.glb'),
    loadCinematicGLTF('/models/camping_tent.glb'),
    loadCinematicGLTF('/models/bbq_grill.glb'),
    loadCinematicGLTF('/models/cooler_box.glb'),
    loadCinematicGLTF('/models/picnic_basket.glb'),
    loadCinematicGLTF('/models/trash_bag.glb'),
    loadCinematicGLTF('/models/first_aid_kit.glb'),
    loadCinematicGLTF('/models/camping_lantern.glb'),
    loadCinematicGLTF('/models/thermos_bottle.glb'),
    loadCinematicGLTF('/models/tree_stump.glb'),
    loadCinematicGLTF('/models/fallen_log.glb'),
    loadCinematicGLTF('/models/plate.glb'),
    loadCinematicGLTF('/models/bottle.glb'),
    loadCinematicGLTF('/models/pan.glb'),
    loadCinematicGLTF('/models/pot.glb'),
    loadCinematicGLTF('/models/backpack.glb'),
    loadCinematicGLTF('/models/bonfire.glb'),
  ]);

  // Lazy fallback wood material — only allocated if GLTF table or chair fails to load
  let woodMat: MeshStandardMaterial | null = null;
  const getWoodMat = (): MeshStandardMaterial => {
    if (!woodMat) {
      woodMat = trackMat(new MeshStandardMaterial({ color: '#78502d', roughness: 0.85 }));
    }
    return woodMat;
  };

  // ── 1. A-Frame Timber Picnic Table + 2 Navy Folding Camping Chairs ──────
  const tableX = picnicCenterX - 1.35;
  const tableZ = picnicCenterZ - 0.15;
  const tableGroundY = sampleTerrainHeight(tableX, tableZ);

  const tableGroup = new Group();
  tableGroup.position.set(tableX, tableGroundY, tableZ);
  tableGroup.rotation.y = 0.22;
  if (tableGltf) {
    const tObj = cloneIsolatedGLTF(tableGltf, true);
    normalizePropToWidth(tObj, 1.85);
    tableGroup.add(tObj);
  } else {
    const topGeo = trackGeo(new CylinderGeometry(0.68, 0.68, 0.06, 16));
    const topMesh = new Mesh(topGeo, getWoodMat());
    topMesh.position.y = 0.72;
    topMesh.castShadow = true;
    tableGroup.add(topMesh);
  }
  root.add(tableGroup);

  tableGroup.updateMatrixWorld(true);
  const tBox = new Box3().setFromObject(tableGroup);
  const tableTopY = tBox.max.y;

  const chairOffsets: Array<{ dx: number; dz: number; lookRot: number }> = [
    { dx: -1.18, dz: 0.35, lookRot: Math.PI / 2 + 0.12 },
    { dx: 0.28, dz: -1.15, lookRot: 0.18 },
  ];
  const chairSeatPositions: Array<[number, number, number]> = [];
  const chairs: Group[] = [];
  for (const ch of chairOffsets) {
    const cx = tableX + ch.dx;
    const cz = tableZ + ch.dz;
    const cy = sampleTerrainHeight(cx, cz);
    const cg = new Group();
    cg.position.set(cx, cy, cz);
    cg.rotation.y = ch.lookRot;
    if (chairGltf) {
      const cObj = cloneIsolatedGLTF(chairGltf, true);
      normalizePropToHeight(cObj, 0.88);
      cg.add(cObj);
    } else {
      const seatGeo = trackGeo(new CylinderGeometry(0.24, 0.24, 0.44, 12));
      const seat = new Mesh(seatGeo, getWoodMat());
      seat.position.y = 0.22;
      cg.add(seat);
    }
    root.add(cg);
    chairs.push(cg);
    chairSeatPositions.push([cx, cy, cz]);
  }

  // ── 2. Checkered Picnic Blanket + Olive Dome Tent ───────────────────────
  const matX = picnicCenterX + 0.72;
  const matZ = picnicCenterZ + 0.95;
  const matY = sampleTerrainHeight(matX, matZ);
  const blanketTex = trackTex(createCheckeredBlanketTexture());
  const blanketGeo = trackGeo(new PlaneGeometry(2.35, 1.85, 18, 24));
  blanketGeo.rotateX(-Math.PI / 2);
  const bPos = blanketGeo.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const lx = bPos.getX(i);
    const lz = bPos.getZ(i);
    const wy = sampleTerrainHeight(matX + lx, matZ + lz) - matY;
    bPos.setY(i, wy + 0.045 + Math.sin(lx * 2.5) * 0.01);
  }
  blanketGeo.computeVertexNormals();
  const blanketMat = trackMat(
    new MeshStandardMaterial({
      map: blanketTex,
      roughness: 0.9,
      side: DoubleSide,
    })
  );
  const blanketMesh = new Mesh(blanketGeo, blanketMat);
  blanketMesh.position.set(matX, matY, matZ);
  blanketMesh.receiveShadow = true;
  blanketMesh.castShadow = true;
  blanketMesh.frustumCulled = false;
  root.add(blanketMesh);

  const tentGroup = new Group();
  const tentPoles = new Group();
  const tentFabric = new Group();
  const tentX = picnicCenterX - 3.6;
  const tentZ = picnicCenterZ + 2.4;
  tentGroup.position.set(tentX, sampleTerrainHeight(tentX, tentZ), tentZ);
  tentGroup.rotation.y = 0.65;
  if (tentGltf) {
    const tMesh = cloneIsolatedGLTF(tentGltf, true);
    normalizePropToWidth(tMesh, 2.55);
    // Poles and fabric move separately while the tent is being pitched
    const tentRoot = tMesh.getObjectByName('TentRoot') ?? tMesh;
    for (const child of [...tentRoot.children]) {
      if (child.name.startsWith('Torus')) tentPoles.add(child);
      else if (child.name !== 'TentFloor') tentFabric.add(child);
    }
    tentRoot.add(tentPoles, tentFabric);
    tentGroup.add(tMesh);
  }
  root.add(tentGroup);

  // Packed tent bag & rolled picnic cloth, as they travel in the trunk
  const buildRoll = (radius: number, length: number, mat: MeshStandardMaterial, strap: MeshStandardMaterial): Group => {
    const g = new Group();
    const body = new Mesh(trackGeo(new CylinderGeometry(radius, radius, length, 18, 1)), mat);
    body.rotation.z = Math.PI / 2;
    body.position.y = radius;
    body.castShadow = true;
    g.add(body);
    const bandGeo = trackGeo(new CylinderGeometry(radius * 1.04, radius * 1.04, 0.035, 18, 1, true));
    for (const side of [-1, 1]) {
      const band = new Mesh(bandGeo, strap);
      band.rotation.z = Math.PI / 2;
      band.position.set(side * length * 0.26, radius, 0);
      g.add(band);
    }
    const handle = new Mesh(trackGeo(new TorusGeometry(length * 0.2, 0.011, 6, 18, Math.PI)), strap);
    handle.scale.y = 0.42;
    handle.position.y = radius * 1.95;
    g.add(handle);
    return g;
  };
  const strapMat = trackMat(new MeshStandardMaterial({ color: '#23211d', roughness: 0.85 }));
  const tentBagGroup = buildRoll(
    0.1, 0.62, trackMat(new MeshStandardMaterial({ color: '#4c5636', roughness: 0.92 })), strapMat
  );
  const blanketRollGroup = buildRoll(
    0.105, 0.54, trackMat(new MeshStandardMaterial({ map: blanketTex, roughness: 0.92 })), strapMat
  );
  root.add(tentBagGroup, blanketRollGroup);

  // ── 3. Kettle Barbecue Grill (Blender GLB) + Glowing Coal Bed + Skewers ──
  const grillX = campfireX - 1.38;
  const grillZ = campfireZ + 0.55;
  const grillY = sampleTerrainHeight(grillX, grillZ);
  const grillGroup = new Group();
  grillGroup.position.set(grillX, grillY, grillZ);

  const bbqCoalMat = trackMat(
    new MeshStandardMaterial({
      color: '#451205',
      emissive: '#ff5500',
      emissiveIntensity: 1.4,
      roughness: 0.9,
    })
  );

  let bbqLidPivot: Object3D | null = null;
  let meatGroup = new Group();

  if (bbqGltf) {
    const gObj = cloneIsolatedGLTF(bbqGltf, true);
    normalizePropToHeight(gObj, 0.96);
    bbqLidPivot = gObj.getObjectByName('BBQ_Lid') ?? null;
    if (bbqLidPivot) {
      bbqLidPivot.rotation.x = -0.95; // hinged open during cooking & left unsealed
    }
    const foundMeat = gObj.getObjectByName('MeatSkewers');
    if (foundMeat) {
      meatGroup = foundMeat as Group;
    }
    const foundCoal = gObj.getObjectByName('BBQ_Coal') as Mesh | undefined;
    if (foundCoal && foundCoal.isMesh) {
      const prevCoalMat = foundCoal.material;
      foundCoal.material = bbqCoalMat;
      disposeReplacedMeshMaterials(gObj, prevCoalMat, bbqCoalMat);
    }
    grillGroup.add(gObj);
  } else {
    const coalBedGeo = trackGeo(new CylinderGeometry(0.32, 0.24, 0.07, 14));
    const coalBed = new Mesh(coalBedGeo, bbqCoalMat);
    coalBed.position.y = 0.69;
    grillGroup.add(coalBed);
    grillGroup.add(meatGroup);
  }
  root.add(grillGroup);

  // ── 4. Stone-Ringed Campfire Pit (Dark fire-blackened stones + flush charcoal ash bed) ─
  const cfY = sampleTerrainHeight(campfireX, campfireZ);
  const stoneMat = trackMat(new MeshStandardMaterial({ color: '#484c48', roughness: 0.94, metalness: 0.05 }));
  const ashMat = trackMat(new MeshStandardMaterial({ color: '#1c1815', roughness: 0.98 }));

  const ashPanGeo = trackGeo(new CylinderGeometry(0.56, 0.64, 0.04, 16));
  const ashPan = new Mesh(ashPanGeo, ashMat);
  ashPan.position.set(campfireX, cfY + 0.015, campfireZ);
  root.add(ashPan);

  const fireStoneGeo = trackGeo(new DodecahedronGeometry(0.15, 1));
  const fsPos = fireStoneGeo.attributes.position;
  for (let vi = 0; vi < fsPos.count; vi++) {
    const vx = fsPos.getX(vi);
    const vy = fsPos.getY(vi);
    const vz = fsPos.getZ(vi);
    const chip = 1.0 + Math.sin(vx * 9.1 + vy * 6.3) * 0.14 + Math.cos(vz * 8.2) * 0.1;
    fsPos.setXYZ(vi, vx * chip, vy * chip * (vy < 0 ? 0.65 : 1.0), vz * chip);
  }
  fireStoneGeo.computeVertexNormals();

  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2 + Math.sin(i * 1.9) * 0.12;
    const rad = 0.64 + (i % 3) * 0.045;
    const sx = campfireX + Math.cos(ang) * rad;
    const sz = campfireZ + Math.sin(ang) * rad;
    const sy = sampleTerrainHeight(sx, sz);
    const stone = new Mesh(fireStoneGeo, stoneMat);
    stone.scale.set(1.18 + (i % 3) * 0.16, 0.62 + (i % 2) * 0.18, 0.92 + (i % 4) * 0.12);
    stone.rotation.set(i * 0.55, ang + i * 0.4, i * 0.35);
    stone.position.set(sx, sy + 0.035, sz);
    stone.castShadow = true;
    root.add(stone);
  }

  if (bonfireGltf) {
    const logs = cloneIsolatedGLTF(bonfireGltf, true);
    normalizePropToWidth(logs, 0.92);
    logs.position.set(campfireX, cfY + 0.03, campfireZ);
    root.add(logs);
  }

  // Natural tree stump & fallen log framing back-left glade cleanly outside all character paths
  if (stumpGltf) {
    const stump = cloneIsolatedGLTF(stumpGltf, true);
    normalizePropToHeight(stump, 0.72);
    const sx = picnicCenterX + 4.3;
    const sz = picnicCenterZ - 1.9;
    stump.position.set(sx, sampleTerrainHeight(sx, sz) - 0.03, sz);
    root.add(stump);
  }
  if (fallenLogGltf) {
    const flog = cloneIsolatedGLTF(fallenLogGltf, true);
    normalizePropToWidth(flog, 2.8);
    const lx = 10.8;
    const lz = 95.8;
    flog.position.set(lx, sampleTerrainHeight(lx, lz) - 0.04, lz);
    flog.rotation.y = 0.65;
    root.add(flog);
  }

  // ── 5. Red Cooler Box (Blender GLB) & Wicker Picnic Basket ─────────────
  const coolerGroup = new Group();
  let coolerLidPivot: Object3D | null = null;
  if (coolerGltf) {
    const cObj = cloneIsolatedGLTF(coolerGltf, true);
    normalizePropToWidth(cObj, 0.62);
    coolerLidPivot = cObj.getObjectByName('Cooler_Lid') ?? null;
    coolerGroup.add(cObj);
  }
  const coolerStartX = tableX + 0.95;
  const coolerStartZ = tableZ + 0.52;
  coolerGroup.position.set(
    coolerStartX,
    sampleTerrainHeight(coolerStartX, coolerStartZ),
    coolerStartZ
  );
  root.add(coolerGroup);

  const basketGroup = new Group();
  if (basketGltf) {
    const bObj = cloneIsolatedGLTF(basketGltf, true);
    normalizePropToWidth(bObj, 0.52);
    basketGroup.add(bObj);
  }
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

  // ── 6. Collectible Plates, Bottles, Trash Bag, Lantern, First Aid, Thermos ─
  // Laid out for the picnic shot, packed by hand in Act 3 so no litter remains
  const items: PicnicItem[] = [];
  const registerItem = (
    obj: Object3D,
    wx: number,
    wy: number,
    wz: number,
    packId: PackItemId | null = null
  ) => {
    const g = new Group();
    g.add(obj);
    g.position.set(wx, wy, wz);
    root.add(g);
    items.push({ group: g, restPos: new Vector3(wx, wy, wz), packId });
  };
  const registerOnCloth = (obj: Object3D, id: PackItemId) => {
    const { x, z } = PACK_ITEMS[id];
    registerItem(obj, x, sampleTerrainHeight(x, z) + 0.06, z, id);
  };

  if (plateGltf) {
    for (const [ox, oz] of [
      [-0.32, 0.18],
      [0.28, -0.22],
    ]) {
      const p = cloneIsolatedGLTF(plateGltf, true);
      normalizePropToWidth(p, 0.24);
      registerItem(p, tableX + ox, tableTopY + 0.005, tableZ + oz);
    }
    for (const id of ['plateA', 'plateB', 'plateC'] as const) {
      const p = cloneIsolatedGLTF(plateGltf, true);
      normalizePropToWidth(p, 0.22);
      registerOnCloth(p, id);
    }
  }

  if (bottleGltf) {
    const b1 = cloneIsolatedGLTF(bottleGltf, true);
    normalizePropToHeight(b1, 0.25);
    registerItem(b1, tableX - 0.02, tableTopY + 0.005, tableZ - 0.3);

    const b2 = cloneIsolatedGLTF(bottleGltf, true);
    normalizePropToHeight(b2, 0.24);
    registerOnCloth(b2, 'bottle');
  }

  if (thermosGltf) {
    const th = cloneIsolatedGLTF(thermosGltf, true);
    normalizePropToHeight(th, 0.28);
    registerOnCloth(th, 'thermos');
  }

  if (lanternGltf) {
    const ln = cloneIsolatedGLTF(lanternGltf, true);
    normalizePropToHeight(ln, 0.34);
    registerItem(ln, tableX + 0.44, tableTopY + 0.005, tableZ + 0.04);
  }

  if (firstAidGltf) {
    const fa = cloneIsolatedGLTF(firstAidGltf, true);
    normalizePropToWidth(fa, 0.3);
    registerItem(fa, tableX - 0.06, tableTopY + 0.005, tableZ + 0.3);
  }

  const trashGroup = new Group();
  if (trashBagGltf) {
    const tb = cloneIsolatedGLTF(trashBagGltf, true);
    normalizePropToHeight(tb, 0.42);
    trashGroup.add(tb);
  }
  root.add(trashGroup);

  if (panGltf) {
    const pan = cloneIsolatedGLTF(panGltf, true);
    normalizePropToWidth(pan, 0.34);
    registerItem(pan, tableX + 0.16, tableTopY + 0.005, tableZ + 0.2);
  }

  if (potGltf) {
    const pot = cloneIsolatedGLTF(potGltf, true);
    normalizePropToWidth(pot, 0.26);
    registerItem(pot, tableX - 0.36, tableTopY + 0.005, tableZ - 0.16);
  }

  // ── 7. Dry Golden Meadow Grass, Tinder Twigs & Wildflowers [EMBER_LANDING_POS] ─
  const dryGrassGroup = new Group();
  const dryGrassMat = trackMat(
    new MeshStandardMaterial({
      color: '#8a783d',
      roughness: 0.94,
      side: DoubleSide,
    })
  );
  const twigMat = trackMat(
    new MeshStandardMaterial({
      color: '#5c4630',
      roughness: 0.96,
    })
  );

  const bladeShape = new Shape();
  bladeShape.moveTo(-0.022, 0);
  bladeShape.lineTo(0.022, 0);
  bladeShape.quadraticCurveTo(0.026, 0.12, 0.055, 0.24);
  bladeShape.quadraticCurveTo(0.015, 0.15, -0.008, 0.08);
  bladeShape.closePath();
  const bladeGeo = trackGeo(new ExtrudeGeometry(bladeShape, { depth: 0.005, bevelEnabled: false }));
  const twigGeo = trackGeo(new CylinderGeometry(0.009, 0.005, 0.36, 5));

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

  // Multi-blossom wildflower tufts around the sunlit glade & river bank (no single lollipop spheres)
  const flowerStemMat = trackMat(new MeshStandardMaterial({ color: '#3b6b33', roughness: 0.88 }));
  const petalColors = ['#c084fc', '#fde047', '#f9a8d4', '#e0f2fe'].map((c) =>
    trackMat(new MeshStandardMaterial({ color: c, roughness: 0.72 }))
  );
  const stemGeo = trackGeo(new CylinderGeometry(0.006, 0.008, 0.22, 5));
  const petalGeo = trackGeo(new CylinderGeometry(0.022, 0.008, 0.012, 5));
  const leafGeo = trackGeo(new ConeGeometry(0.024, 0.09, 4));
  for (let i = 0; i < 22; i++) {
    const ang = i * 1.9 + 0.4;
    const dist = 5.4 + (i % 5) * 1.15;
    const fx = picnicCenterX + Math.cos(ang) * dist;
    const fz = picnicCenterZ + Math.sin(ang) * dist;
    const fy = sampleTerrainHeight(fx, fz);
    const fl = new Group();
    fl.position.set(fx, fy, fz);
    const pMat = petalColors[i % petalColors.length];
    for (let b = 0; b < 3; b++) {
      const subAng = (b / 3) * Math.PI * 2 + i * 0.5;
      const tilt = 0.14 + (b % 2) * 0.08;
      const stem = new Mesh(stemGeo, flowerStemMat);
      stem.position.set(Math.cos(subAng) * 0.03, 0.1, Math.sin(subAng) * 0.03);
      stem.rotation.set(Math.sin(subAng) * tilt, subAng, Math.cos(subAng) * tilt);
      const blossom = new Mesh(petalGeo, pMat);
      blossom.position.set(
        Math.cos(subAng) * (0.03 + tilt * 0.11),
        0.21 - b * 0.018,
        Math.sin(subAng) * (0.03 + tilt * 0.11)
      );
      blossom.rotation.set(Math.sin(subAng) * 0.25, subAng, Math.cos(subAng) * 0.25);
      const leaf = new Mesh(leafGeo, flowerStemMat);
      leaf.position.set(Math.cos(subAng + 0.8) * 0.035, 0.04, Math.sin(subAng + 0.8) * 0.035);
      leaf.rotation.set(0.55, subAng + 0.8, 0.35);
      fl.add(stem, blossom, leaf);
    }
    root.add(fl);
  }

  return {
    root,
    blanketMesh,
    blanketTex,
    tentGroup,
    basketGroup,
    coolerGroup,
    coolerLidPivot,
    backpackGroup,
    backpackSmallGroup,
    grillGroup,
    meatGroup,
    bbqLidPivot,
    bbqCoalMat,
    items,
    chairs,
    tentPoles,
    tentFabric,
    tentBagGroup,
    blanketRollGroup,
    trashGroup,
    dryGrassGroup,
    dryGrassMat,
    tablePos: [tableX, tableGroundY, tableZ],
    chairSeatPositions,
  };
}
