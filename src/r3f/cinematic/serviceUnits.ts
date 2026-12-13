// ============================================================
// Forest guard, Red Crescent and the state water service: vehicles, people,
// the sampling kit and the dust behind the wheels. Where everything is comes
// from serviceRoute; this file only puts the models there.
// ============================================================

import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Camera,
} from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { cloneIsolatedGLTF, loadCinematicGLTF } from './assets/assetLoader';
import { bowHead, holdWithHands, palmOf, webOf, type HandHold } from './assets/handGrip';
import { animateHumanRig, loadWorkerRigs, reachWithHands, type HumanRig } from './assets/humanModels';
import { disposeVehicleAssembly } from './assets/vehicleModels';
import { CONVOY_CUT, CONVOY_END, RELIEF_CUT } from './filmClock';
import { PuffField } from './puffs';
import {
  RELIEF_L200,
  RELIEF_RENEWAL,
  RELIEF_RIVER,
  SAMPLER_SPOT,
  SAMPLE_WATER,
  WRITER_SPOT,
  evaluateServiceVehicle,
  type DrivePose,
  type ServiceVehicleId,
} from './serviceRoute';
import { SPROUT_SPOT } from './timeline';
import { placeVehicleOnGround, visibleGroundHeight } from './vehicleGround';

interface VehicleSpec {
  id: ServiceVehicleId;
  url: string;
  /** Measured tyre radius. */
  radius: number;
  /** Headlight centre: half spacing, height, distance ahead of the origin. */
  lamps: [number, number, number];
  /** Driver's seat: left of centre, feet height, ahead of the origin. */
  seat: [number, number, number];
}

const SPECS: VehicleSpec[] = [
  { id: 'uaz469', url: '/models/uaz_469.glb', radius: 0.41, lamps: [0.53, 0.98, 1.83], seat: [0.38, 0.28, 0.02] },
  { id: 'hunter', url: '/models/uaz_hunter.glb', radius: 0.37, lamps: [0.55, 0.93, 1.9], seat: [0.4, 0.28, 0.22] },
  { id: 'cruiser', url: '/models/land_cruiser_70.glb', radius: 0.43, lamps: [0.62, 0.98, 1.94], seat: [0.4, 0.3, 0.3] },
  { id: 'truck', url: '/models/relief_truck.glb', radius: 0.56, lamps: [0.88, 0.78, 3.74], seat: [0.6, 1.02, 2.75] },
  { id: 'l200', url: '/models/l200_water.glb', radius: 0.37, lamps: [0.66, 0.82, 2.2], seat: [0.4, 0.17, 0.22] },
];

interface ServiceVehicle extends VehicleSpec {
  root: Group;
  wheels: Object3D[];
  glow: Sprite[];
}

const step = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const rnd = (i: number, k: number): number => {
  const n = Math.sin(i * 91.7 + k * 233.1) * 43758.5453;
  return n - Math.floor(n);
};

function glowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,250,235,1)');
  r.addColorStop(0.18, 'rgba(255,240,205,0.62)');
  r.addColorStop(0.5, 'rgba(255,225,170,0.13)');
  r.addColorStop(1, 'rgba(255,215,150,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

const DUST = 84;

/** A young shoot: a stem that rises and leaves that fold open. */
interface Sprout {
  root: Group;
  leaves: Group[];
  height: number;
  /** Seconds after its neighbours. */
  delay: number;
}

/** A leaf along +Z with a keel and a drooping tip, one unit long. */
function leafGeometry(): BufferGeometry {
  const N = 9;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const w = 0.23 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8) + 0.006;
    const y = 0.34 * u - 0.36 * u * u;
    pos.push(-w, y + w * 0.35, u, 0, y, u, w, y + w * 0.35, u);
    if (i < N) {
      const a = i * 3;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const BOTTLE_RADIUS = 0.036;
const UP = new Vector3(0, 1, 0);

const hold = (curl: HandHold['curl']): HandHold & { thumb: Vector3 } => ({
  palm: new Vector3(),
  fingers: new Vector3(),
  facing: new Vector3(),
  thumb: new Vector3(),
  curl,
});

export class ServiceUnits {
  readonly root = new Group();
  readonly vehicles: ServiceVehicle[];
  readonly people: { guard: HumanRig; ranger: HumanRig; sampler: HumanRig; writer: HumanRig };
  private readonly bottle: Group;
  private readonly sample: Mesh;
  private readonly clipboard: Group;
  private readonly pen: Group;
  private readonly sprouts: Sprout[];
  private readonly dust: PuffField;
  private readonly glowMap: CanvasTexture;
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly ahead = new Vector3();
  private readonly aside = new Vector3();
  private readonly axis = new Vector3();
  private readonly aroundBottle = hold([[0.8, 0.75, 0.6], [0.85, 0.8, 0.6], [0.9, 0.8, 0.6], [0.95, 0.8, 0.6]]);
  private readonly onKnee = hold([[0.3, 0.3, 0.2], [0.34, 0.32, 0.2], [0.38, 0.32, 0.2], [0.42, 0.32, 0.2]]);
  private readonly aroundPen = hold([[0.5, 0.55, 0.3], [0.75, 0.75, 0.45], [0.95, 0.9, 0.5], [1.05, 0.95, 0.5]]);
  private readonly underBoard = hold([[0.04, 0.06, 0.04]]);

  private constructor(vehicles: ServiceVehicle[], rigs: HumanRig[], glowMap: CanvasTexture) {
    this.vehicles = vehicles;
    this.glowMap = glowMap;
    const [guard, ranger, sampler, writer] = rigs;
    this.people = { guard, ranger, sampler, writer };
    this.root.name = 'service-units';

    const mat = (p: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
      const m = new MeshStandardMaterial(p);
      this.own.push(m);
      return m;
    };
    const cyl = (rt: number, rb: number, h: number) => {
      const g = new CylinderGeometry(rt, rb, h, 18);
      this.own.push(g);
      return g;
    };
    const box = (x: number, y: number, z: number) => {
      const g = new BoxGeometry(x, y, z);
      this.own.push(g);
      return g;
    };

    // Sampling bottle: the origin is where the hand closes around it, the mouth is up
    this.bottle = new Group();
    const clear = mat({ color: '#dcecf0', transparent: true, opacity: 0.42, roughness: 0.08 });
    const glass = new Mesh(cyl(BOTTLE_RADIUS, BOTTLE_RADIUS, 0.15), clear);
    glass.position.y = -0.03;
    const shoulder = new Mesh(cyl(0.017, BOTTLE_RADIUS, 0.03), clear);
    shoulder.position.y = 0.06;
    const neck = new Mesh(cyl(0.017, 0.017, 0.03), clear);
    neck.position.y = 0.09;
    const ring = new Mesh(cyl(0.02, 0.02, 0.008), mat({ color: '#1667b7', roughness: 0.45 }));
    ring.position.y = 0.084;
    this.sample = new Mesh(cyl(BOTTLE_RADIUS - 0.003, BOTTLE_RADIUS - 0.003, 0.14), mat({ color: '#8fb7b4', transparent: true, opacity: 0.72, roughness: 0.1 }));
    const label = new Mesh(cyl(BOTTLE_RADIUS + 0.0006, BOTTLE_RADIUS + 0.0006, 0.035), mat({ color: '#f5f5f0', roughness: 0.8 }));
    label.position.y = -0.078;
    this.bottle.add(this.sample, glass, shoulder, neck, ring, label);

    this.sprouts = this.plantSprouts(mat({ color: '#86c83e', emissive: '#4f8f1c', emissiveIntensity: 0.28, roughness: 0.55, side: DoubleSide }));

    this.clipboard = new Group();
    const board = new Mesh(box(0.23, 0.012, 0.31), mat({ color: '#274a78', roughness: 0.6 }));
    const paper = new Mesh(box(0.205, 0.004, 0.275), mat({ color: '#fbfbf8', roughness: 0.9 }));
    paper.position.set(0, 0.009, -0.008);
    const clip = new Mesh(box(0.08, 0.016, 0.03), mat({ color: '#aab2bb', metalness: 0.8, roughness: 0.3 }));
    clip.position.set(0, 0.014, 0.138);
    const lines = mat({ color: '#9aa7b5', roughness: 0.9 });
    for (let i = 0; i < 7; i++) {
      const line = new Mesh(box(0.17, 0.0006, 0.0022), lines);
      line.position.set(0, 0.0113, 0.085 - i * 0.03);
      this.clipboard.add(line);
    }
    this.clipboard.add(board, paper, clip);

    // Ballpoint: the origin is the tip
    this.pen = new Group();
    const barrel = new Mesh(cyl(0.0045, 0.0045, 0.125), mat({ color: '#12305c', roughness: 0.35 }));
    barrel.position.y = 0.0765;
    const point = new Mesh(cyl(0.0045, 0.0008, 0.014), mat({ color: '#c9ced4', metalness: 0.8, roughness: 0.3 }));
    point.position.y = 0.007;
    this.pen.add(barrel, point);

    this.dust = new PuffField(DUST * 2, {
      sun: [1.15, 0.92, 0.66],
      sky: [0.42, 0.4, 0.38],
      ground: [0.2, 0.15, 0.1],
      relief: 0.4,
      detail: 0.9,
      edge: 0.7,
      nearFade: 3.2,
      scale: 5,
    });

    for (const v of vehicles) this.root.add(v.root);
    for (const r of rigs) this.root.add(r.root);
    for (const o of [this.bottle, this.clipboard, this.pen]) {
      o.traverse((m) => {
        m.castShadow = true;
      });
      this.root.add(o);
    }
    this.root.add(this.dust.mesh);
    this.hideAll();
  }

  static async load(): Promise<ServiceUnits | null> {
    const [rigs, ...gltfs] = await Promise.all([
      loadWorkerRigs([
        { shirt: '#4a5636', trousers: '#353d2a' }, // forest guard
        { shirt: '#59604f', trousers: '#2f3430' }, // second scout
        { shirt: '#e9edf0', trousers: '#1b2130' }, // water inspectors, as in the service's own photos
        { shirt: '#dfe7ee', trousers: '#20242c' },
      ]),
      ...SPECS.map((s) => loadCinematicGLTF(s.url)),
    ]);
    if (!rigs || gltfs.some((g) => !g)) return null;
    const glowMap = glowTexture();
    const vehicles = SPECS.map((spec, i): ServiceVehicle => {
      const root = new Group();
      root.name = `service-${spec.id}`;
      const model = cloneIsolatedGLTF(gltfs[i]!, true);
      root.add(model);
      const wheels: Object3D[] = [];
      model.traverse((o) => {
        if (/^Wheel_(F|M|R)(L|R)$/.test(o.name)) wheels.push(o);
        const m = o as Mesh;
        if (m.isMesh && /^Decals/.test(o.name)) m.castShadow = false;
      });
      const glow = [-1, 1].map((side) => {
        const s = new Sprite(
          new SpriteMaterial({ map: glowMap, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 })
        );
        s.position.set(side * spec.lamps[0], spec.lamps[1], spec.lamps[2] + 0.1);
        s.scale.setScalar(0.85);
        root.add(s);
        return s;
      });
      return { ...spec, root, wheels, glow };
    });
    return new ServiceUnits(vehicles, rigs, glowMap);
  }

  hideAll(): void {
    for (const v of this.vehicles) v.root.visible = false;
    for (const r of Object.values(this.people)) r.root.visible = false;
    this.bottle.visible = false;
    this.clipboard.visible = false;
    this.pen.visible = false;
    for (const s of this.sprouts) s.root.visible = false;
    this.dust.mesh.visible = false;
  }

  /** Returns the speed of the fastest vehicle in shot, for the engine sound. */
  update(film: number, camera: Camera, terrainSegs: number): number {
    if (film < CONVOY_CUT) {
      if (this.vehicles[0].root.visible) this.hideAll();
      return 0;
    }
    let speed = 0;
    this.dust.begin();
    for (const v of this.vehicles) {
      const p = evaluateServiceVehicle(v.id, film);
      v.root.visible = p.visible;
      if (!p.visible) continue;
      placeVehicleOnGround(v.root, v.wheels, p.x, p.z, p.dirX, p.dirZ, terrainSegs);
      if (p.speed > 0.2) {
        // the body works on its springs over the ruts
        v.root.position.y += Math.sin(p.travelled * 1.7 + v.radius * 40) * 0.012 * Math.min(1, p.speed / 6);
        v.root.rotateX(Math.sin(p.travelled * 0.9 + v.radius * 70) * 0.006 * Math.min(1, p.speed / 6));
      }
      for (const w of v.wheels) w.rotation.x = p.travelled / v.radius;
      const lights = p.speed > 0.05 || film < CONVOY_END + 12;
      for (const g of v.glow) g.visible = lights;
      speed = Math.max(speed, p.speed);
      if (p.speed > 1) this.raiseDust(v, p, film, terrainSegs);
    }
    this.dust.commit(camera, film);

    this.seatDrivers(film);
    this.sampling(film, terrainSegs);
    this.grow(film, terrainSegs);
    return speed;
  }

  /** Puffs are left where the rear wheels were a moment ago, then spread and settle. */
  private raiseDust(v: ServiceVehicle, now: DrivePose, film: number, segs: number): void {
    const n = v.id === 'truck' ? 34 : 26;
    const life = 2.1;
    const strength = Math.min(1, now.speed / 9);
    for (let i = 0; i < n; i++) {
      const born = film - (((film * n) / life + i) % n) * (life / n);
      const t = film - born;
      const was = evaluateServiceVehicle(v.id, born);
      if (!was.visible || was.speed < 0.6 || Math.hypot(was.x - now.x, was.z - now.z) > 40) continue;
      const key = Math.round((born * n) / life);
      const side = rnd(key, 1) < 0.5 ? -1 : 1;
      const x = was.x - was.dirX * 1.6 + was.dirZ * side * 0.75 + (rnd(key, 2) - 0.5) * 0.5 - t * 0.5;
      const z = was.z - was.dirZ * 1.6 - was.dirX * side * 0.75 + (rnd(key, 3) - 0.5) * 0.5 + t * 0.3;
      const k = t / life;
      const r = 0.28 + k * 1.15 + rnd(key, 4) * 0.25;
      this.dust.add(
        x, visibleGroundHeight(x, z, segs) + 0.12 + r * 0.45 + k * 0.35, z, r,
        0.5 + rnd(key, 5) * 0.14, 0, 0.2 * strength * step(0, 0.12, k) * (1 - k) * (1 - k),
        rnd(key, 6), rnd(key, 7) * 6.28
      );
    }
  }

  private plantSprouts(material: MeshStandardMaterial): Sprout[] {
    const leaf = leafGeometry();
    const stem = new CylinderGeometry(0.0022, 0.0038, 1, 7);
    stem.translate(0, 0.5, 0);
    this.own.push(leaf, stem);
    return Array.from({ length: 15 }, (_, i) => {
      const root = new Group();
      const height = i === 0 ? 0.17 : 0.05 + rnd(i, 21) * 0.09;
      const stalk = new Mesh(stem, material);
      stalk.scale.set(1, height, 1);
      root.add(stalk);
      const leaves: Group[] = [];
      const pairs = i === 0 ? 3 : 1 + Math.floor(rnd(i, 22) * 2);
      for (let p = 0; p < pairs; p++) {
        for (const side of [0, 1]) {
          const arm = new Group();
          arm.position.y = height * (pairs === 1 ? 1 : 0.5 + (0.5 * p) / (pairs - 1));
          arm.rotation.set(0, side * Math.PI + p * 1.5 + rnd(i, 23) * 2, 0);
          const blade = new Group();
          const m = new Mesh(leaf, material);
          m.scale.setScalar((i === 0 ? 0.105 : 0.065) * (1.1 - p * 0.2));
          blade.add(m);
          arm.add(blade);
          root.add(arm);
          leaves.push(blade);
        }
      }
      const a = rnd(i, 24) * 6.283;
      const r = i === 0 ? 0 : 0.16 + Math.sqrt(rnd(i, 25)) * 0.85;
      root.position.set(SPROUT_SPOT[0] + Math.cos(a) * r, 0, SPROUT_SPOT[1] + Math.sin(a) * r);
      root.rotation.y = rnd(i, 26) * 6.283;
      root.traverse((o) => {
        o.castShadow = true;
      });
      this.root.add(root);
      return { root, leaves, height, delay: i === 0 ? 0 : 0.3 + rnd(i, 27) * 2.6 };
    });
  }

  /** Weeks in a few seconds: the shoots push up through the ash and open. */
  private grow(film: number, segs: number): void {
    const s = film - RELIEF_CUT - RELIEF_RENEWAL + 0.5;
    for (const sprout of this.sprouts) {
      const k = step(0, 3.6, s - sprout.delay);
      sprout.root.visible = s > sprout.delay;
      if (!sprout.root.visible) continue;
      const { x, z } = sprout.root.position;
      sprout.root.position.y = visibleGroundHeight(x, z, segs) - (1 - k) * sprout.height * 0.7;
      sprout.root.scale.setScalar(0.3 + 0.7 * k);
      const breeze = Math.sin(film * 1.9 + x * 5) * 0.045;
      sprout.root.rotation.z = breeze;
      const open = step(0.25, 1, k);
      for (const leaf of sprout.leaves) leaf.rotation.x = -1.35 + open * 1.0 + breeze;
    }
  }

  private seat(rig: HumanRig, id: ServiceVehicleId, drives: boolean, film: number): void {
    const v = this.vehicles.find((x) => x.id === id)!;
    rig.root.visible = v.root.visible;
    if (!rig.root.visible) return;
    v.root.updateWorldMatrix(true, false);
    const [sx, sy, sz] = v.seat;
    rig.root.position.copy(v.root.localToWorld(this.a.set(drives ? sx : -sx, sy, sz)));
    v.root.getWorldQuaternion(rig.root.quaternion);
    animateHumanRig(rig, drives ? 'car_drive' : 'car_sit', film);
    if (drives) {
      const steer = Math.sin(film * 1.9) * 0.03;
      reachWithHands(
        rig,
        v.root.localToWorld(this.b.set(sx - 0.16, sy + 0.93 + steer, sz + 0.36)),
        v.root.localToWorld(this.c.set(sx + 0.16, sy + 0.93 - steer, sz + 0.36)),
        0.3
      );
    }
  }

  private seatDrivers(film: number): void {
    const { guard, ranger, sampler, writer } = this.people;
    if (film < CONVOY_END) {
      this.seat(guard, 'uaz469', true, film);
      this.seat(ranger, 'hunter', true, film);
      sampler.root.visible = writer.root.visible = false;
      return;
    }
    const s = film - RELIEF_CUT;
    // The scouts stand by their cars until the relief truck needs a driver
    if (s >= 0 && s < RELIEF_L200) this.seat(ranger, 'truck', true, film);
    else this.stand(ranger, -2.9, 112.6, 0.5, -1, film + 1.7);
    this.stand(guard, -4.1, 112.3, 0.35, -1, film);
    if (s >= RELIEF_L200 && s < RELIEF_RIVER) {
      this.seat(writer, 'l200', true, film);
      this.seat(sampler, 'l200', false, film);
    }
  }

  private stand(rig: HumanRig, x: number, z: number, dx: number, dz: number, phase: number): void {
    const y = sampleTerrainHeight(x, z);
    rig.root.visible = true;
    rig.root.position.set(x, y, z);
    rig.root.rotation.set(0, Math.atan2(dx, dz), 0);
    animateHumanRig(rig, 'inspect', phase);
  }

  private sampling(film: number, segs: number): void {
    const { sampler, writer } = this.people;
    const s = film - RELIEF_CUT - RELIEF_RIVER;
    const here = s >= 0;
    this.bottle.visible = this.clipboard.visible = this.pen.visible = here;
    if (!here) {
      if (film < RELIEF_CUT + RELIEF_L200) sampler.root.visible = writer.root.visible = false;
      return;
    }
    sampler.root.visible = writer.root.visible = true;

    // Kneels at the edge, fills the bottle against the current, holds it up to the light
    const { ahead, aside, axis } = this;
    const [kx, kz] = SAMPLER_SPOT;
    const kyaw = Math.atan2(SAMPLE_WATER[0] - kx, SAMPLE_WATER[2] - kz);
    ahead.set(Math.sin(kyaw), 0, Math.cos(kyaw));
    aside.set(ahead.z, 0, -ahead.x); // the body's left
    sampler.root.position.set(kx, visibleGroundHeight(kx, kz, segs) - 0.06, kz);
    sampler.root.rotation.set(0, kyaw, 0);
    animateHumanRig(sampler, 'kneel_low', film);
    const lift = step(5.2, 6.6, s) * (1 - step(8.8, 10.2, s));
    const dip = 1 - lift;

    const lean = 0.08 + 1.0 * dip; // how far the mouth of the bottle points away from the body
    axis.copy(UP).multiplyScalar(Math.cos(lean)).addScaledVector(ahead, Math.sin(lean));
    const grip = this.a.set(SAMPLE_WATER[0], SAMPLE_WATER[1] - 0.02 + Math.sin(film * 1.3) * 0.008, SAMPLE_WATER[2]);
    this.b.copy(sampler.root.position).addScaledVector(ahead, 0.5).addScaledVector(aside, -0.04);
    this.b.y += 0.68 + Math.sin(film * 1.1) * 0.006;
    grip.lerp(this.b, lift);
    const r = this.aroundBottle;
    // along the forearm, at right angles to the bottle
    this.c.copy(ahead).multiplyScalar(Math.cos(lean)).addScaledVector(UP, -Math.sin(lean));
    r.fingers.copy(this.c).multiplyScalar(0.88).addScaledVector(aside, 0.47);
    r.facing.copy(aside).multiplyScalar(0.88).addScaledVector(this.c, -0.47);
    r.palm.copy(grip).addScaledVector(r.facing, -BOTTLE_RADIUS);
    r.thumb.copy(grip).addScaledVector(axis, 0.045).addScaledVector(r.facing, BOTTLE_RADIUS).addScaledVector(r.fingers, -0.01);

    const l = this.onKnee;
    sampler.root.updateMatrixWorld(true);
    sampler.bones.LowerLegL?.bone.getWorldPosition(l.palm);
    l.palm.addScaledVector(ahead, -0.13).y += 0.1;
    l.fingers.copy(ahead).addScaledVector(aside, -0.25).addScaledVector(UP, -0.12);
    l.facing.copy(UP).negate();
    l.thumb.copy(l.palm).addScaledVector(aside, -0.07).addScaledVector(ahead, 0.02);
    holdWithHands(sampler, r, l, 1.0);
    bowHead(sampler, -0.12 - 0.12 * lift);
    sampler.root.updateMatrixWorld(true);
    palmOf(sampler, 'R', this.bottle.position, this.c);
    this.bottle.position.addScaledVector(this.c, BOTTLE_RADIUS);
    this.bottle.quaternion.setFromUnitVectors(UP, axis);
    const full = 0.12 + 0.82 * step(1.0, 4.2, s);
    this.sample.scale.y = full;
    this.sample.position.y = -0.101 + 0.07 * full;

    // The colleague writes the sampling record
    const [wx, wz] = WRITER_SPOT;
    const yaw = Math.atan2(kx - wx + 0.5, kz - wz);
    ahead.set(Math.sin(yaw), 0, Math.cos(yaw));
    aside.set(ahead.z, 0, -ahead.x);
    writer.root.position.set(wx, visibleGroundHeight(wx, wz, segs), wz);
    writer.root.rotation.set(0, yaw, 0);
    animateHumanRig(writer, 'idle_watch', film * 0.6);
    const tilt = 0.5;
    const top = this.a.copy(ahead).multiplyScalar(Math.cos(tilt)).addScaledVector(UP, Math.sin(tilt));
    const face = axis.copy(UP).multiplyScalar(Math.cos(tilt)).addScaledVector(ahead, -Math.sin(tilt));
    const board = this.clipboard.position.copy(writer.root.position).addScaledVector(ahead, 0.36).addScaledVector(aside, 0.02);
    board.y += 1.19 + Math.sin(film * 1.1) * 0.003;
    this.clipboard.rotation.set(0, yaw, 0);
    this.clipboard.rotateX(-tilt);

    // Left hand: the board lies on the open palm, the thumb comes over its edge
    const u = this.underBoard;
    u.palm.copy(board).addScaledVector(face, -0.007).addScaledVector(aside, 0.068).addScaledVector(top, -0.05);
    u.fingers.copy(top);
    u.facing.copy(face);
    u.thumb.copy(board).addScaledVector(aside, 0.1).addScaledVector(top, 0.0).addScaledVector(face, 0.022);

    // Right hand: the pen runs along a line, jumps back and starts the next one
    const run = (film * 0.4) % 1;
    const along = run < 0.86 ? run / 0.86 : 1 - step(0.86, 1, run);
    const stroke = run < 0.86 ? 1 : 0;
    const row = Math.floor(film * 0.4) % 3;
    const tip = this.pen.position
      .copy(board)
      .addScaledVector(aside, 0.045 - along * 0.1)
      .addScaledVector(top, 0.035 - row * 0.03 + Math.sin(film * 17) * 0.0025 * stroke)
      .addScaledVector(face, 0.012 + 0.006 * (1 - stroke));
    const w = this.aroundPen;
    w.fingers.copy(top).multiplyScalar(0.78).addScaledVector(aside, 0.55).addScaledVector(face, -0.18);
    w.facing.copy(face).multiplyScalar(-0.72).addScaledVector(aside, 0.6);
    w.palm.copy(tip).addScaledVector(aside, -0.052).addScaledVector(top, -0.062).addScaledVector(face, 0.05);
    w.thumb.copy(tip).addScaledVector(face, 0.03).addScaledVector(aside, -0.012).addScaledVector(top, -0.012);
    holdWithHands(writer, w, u, 0.1);
    bowHead(writer, 0.3);
    writer.root.updateMatrixWorld(true);
    webOf(writer, 'R', this.c);
    this.pen.quaternion.setFromUnitVectors(UP, this.c.sub(tip).normalize());
  }

  dispose(): void {
    for (const v of this.vehicles) {
      for (const g of v.glow) {
        v.root.remove(g);
        g.material.dispose();
      }
      disposeVehicleAssembly(v.root);
    }
    for (const r of Object.values(this.people)) disposeVehicleAssembly(r.root);
    this.glowMap.dispose();
    this.dust.dispose();
    for (const o of this.own) o.dispose();
  }
}
