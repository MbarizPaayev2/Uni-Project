'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { gridToWorldCenter } from '@/lib/worldGrid';
import { loadCinematicGLTF } from '@/r3f/cinematic/assets/assetLoader';
import {
  buildDetailedHelicopter,
  type HelicopterAssembly,
} from '@/r3f/cinematic/assets/vehicleModels';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { compileObjectAsync } from '@/r3f/environment/asyncShaderCompile';
import { useScenarioStore } from '@/store/scenarioStore';

const FLIGHT_DURATION_SEC = 6.8;
const DROP_COUNT = 54;

function disposeObjectTree(root: Group) {
  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      if (obj.geometry && !obj.geometry.userData.__sharedGltfGeometry) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && m instanceof Material) m.dispose();
      }
    }
  });
}

export const ScenarioHelicopter3D: React.FC = () => {
  const phase = useScenarioStore((s) => s.phase);
  const activeScenario = useScenarioStore((s) => s.activeScenario);
  const helicopterFlight = useScenarioStore((s) => s.helicopterFlight);

  const { gl, camera, scene } = useThree();
  const mountRef = useRef<Group>(null);
  const heliRef = useRef<HelicopterAssembly | null>(null);
  const delugeRef = useRef<InstancedMesh>(null);

  const activeFlightSeqRef = useRef<number>(0);
  const flightElapsedRef = useRef<number>(-1);
  const waypointsRef = useRef<Vector3[]>([]);
  const prevPosRef = useRef<Vector3>(new Vector3());

  const dummyMatrix = useMemo(() => new Matrix4(), []);
  const dummyPos = useMemo(() => new Vector3(), []);
  const dummyQuat = useMemo(() => new Quaternion(), []);
  const dummyScale = useMemo(() => new Vector3(), []);

  const dropGeo = useMemo(() => new SphereGeometry(0.65, 6, 6), []);
  const dropMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    []
  );

  // Locate helipad from scenario SAFE zone or a clear edge near the sector
  const helipadPos = useMemo(() => {
    const safeZone = activeScenario?.zones.find((z) => z.type === 'SAFE');
    const incZone = activeScenario?.zones.find((z) => z.type === 'INCIDENT');
    const col = safeZone?.centerCol ?? Math.min(92, (incZone?.centerCol ?? 48) + 14);
    const row = safeZone?.centerRow ?? Math.min(92, (incZone?.centerRow ?? 45) + 10);
    const xz = gridToWorldCenter(col, row);
    const y = sampleTerrainHeight(xz.x, xz.z);
    return new Vector3(xz.x, y + 1.4, xz.z);
  }, [activeScenario]);

  const isHeliScenario = phase !== 'IDLE' && activeScenario !== null;

  // Load real 3D Rescue 112 Helicopter + Bambi Bucket once when needed
  useEffect(() => {
    const mountEl = mountRef.current;
    if (!isHeliScenario || !mountEl) return;
    let cancelled = false;

    async function load() {
      const [heliGltf, bucketGltf] = await Promise.all([
        loadCinematicGLTF('/models/helicopter.gltf'),
        loadCinematicGLTF('/models/bambi_bucket.glb'),
      ]);
      if (cancelled || !mountEl) return;

      const assembly = buildDetailedHelicopter(heliGltf, bucketGltf);
      assembly.root.scale.setScalar(2.35);
      assembly.root.position.copy(helipadPos);
      // Compile shaders + upload textures before it joins the scene, so the
      // mission's first frames do not freeze on synchronous GPU work.
      await compileObjectAsync(gl, assembly.root, camera, scene);
      if (cancelled || !mountEl) {
        disposeObjectTree(assembly.root);
        return;
      }
      heliRef.current = assembly;
      mountEl.add(assembly.root);
      prevPosRef.current.copy(helipadPos);
    }

    load();

    return () => {
      cancelled = true;
      if (heliRef.current) {
        mountEl.remove(heliRef.current.root);
        disposeObjectTree(heliRef.current.root);
        heliRef.current = null;
      }
    };
  }, [isHeliScenario, helipadPos, gl, camera, scene]);

  useEffect(() => {
    return () => {
      dropGeo.dispose();
      dropMat.dispose();
    };
  }, [dropGeo, dropMat]);

  // Trigger flyover path whenever deployHelicopterDrop() updates helicopterFlight
  useEffect(() => {
    if (!helicopterFlight || helicopterFlight.seq === activeFlightSeqRef.current) {
      return;
    }
    activeFlightSeqRef.current = helicopterFlight.seq;
    flightElapsedRef.current = 0;

    const pts: Vector3[] = [
      helipadPos.clone(),
      new Vector3(helipadPos.x, helipadPos.y + 28, helipadPos.z),
    ];
    for (const t of helicopterFlight.targets) {
      pts.push(new Vector3(t.x, t.y + 30, t.z));
    }
    pts.push(new Vector3(helipadPos.x, helipadPos.y + 26, helipadPos.z));
    pts.push(helipadPos.clone());
    waypointsRef.current = pts;
  }, [helicopterFlight, helipadPos]);

  useFrame((_, delta) => {
    const heli = heliRef.current;
    if (!heli || !isHeliScenario) return;

    const dt = Math.min(0.05, delta);

    // Idle standby on the helipad with slow rotor spin
    if (flightElapsedRef.current < 0 || waypointsRef.current.length < 2) {
      heli.root.position.copy(helipadPos);
      heli.root.rotation.set(0, -Math.PI * 0.35, 0);
      heli.mainRotorPivot.rotation.y += dt * 7.5;
      heli.tailRotorPivot.rotation.x += dt * 16;
      heli.bucketRigGroup.rotation.set(0, 0, 0);
      if (delugeRef.current) delugeRef.current.visible = false;
      return;
    }

    flightElapsedRef.current += dt;
    const u = Math.min(1, flightElapsedRef.current / FLIGHT_DURATION_SEC);

    const pts = waypointsRef.current;
    const segCount = pts.length - 1;
    const scaled = u * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - idx;
    // Smoothstep easing per leg
    const smoothT = localT * localT * (3 - 2 * localT);

    const p0 = pts[idx];
    const p1 = pts[idx + 1];
    const nx = p0.x + (p1.x - p0.x) * smoothT;
    const ny = p0.y + (p1.y - p0.y) * smoothT;
    const nz = p0.z + (p1.z - p0.z) * smoothT;

    const dx = nx - prevPosRef.current.x;
    const dz = nz - prevPosRef.current.z;
    const horizSpeed = Math.hypot(dx, dz) / Math.max(0.001, dt);

    if (horizSpeed > 0.8) {
      const targetYaw = Math.atan2(dx, dz);
      // Smooth yaw blend
      let diff = targetYaw - heli.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      heli.root.rotation.y += diff * Math.min(1, dt * 6);
    }

    const pitch = Math.min(0.24, horizSpeed * 0.006);
    const roll = Math.sin(u * Math.PI * 4) * 0.09;
    heli.root.position.set(nx, ny, nz);
    heli.root.rotation.x = pitch;
    heli.root.rotation.z = roll;
    prevPosRef.current.set(nx, ny, nz);

    // High-RPM flight rotors + Bambi bucket pendulum
    heli.mainRotorPivot.rotation.y += dt * 30;
    heli.tailRotorPivot.rotation.x += dt * 56;
    heli.bucketRigGroup.rotation.x = -pitch * 0.85 - Math.min(0.25, horizSpeed * 0.005);
    heli.bucketRigGroup.rotation.z = -roll * 0.6;

    // Render falling water deluge curtain from Bambi bucket while over fire zone (u in 0.16..0.78)
    const mesh = delugeRef.current;
    if (mesh) {
      const dropping = u >= 0.16 && u <= 0.78;
      mesh.visible = dropping;
      if (dropping) {
        for (let i = 0; i < DROP_COUNT; i++) {
          const frac = ((u * 7.5 + i / DROP_COUNT) % 1);
          const angle = i * 2.399;
          const spread = 0.8 + frac * 6.5;
          const wx = nx + Math.cos(angle) * spread;
          const wz = nz + Math.sin(angle) * spread;
          const wy = ny - 4.5 - frac * 26;
          dummyPos.set(wx, wy, wz);
          const s = (1 - frac * 0.45) * 1.15;
          dummyScale.set(s, s * 1.8, s);
          dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
          mesh.setMatrixAt(i, dummyMatrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (u >= 1) {
      flightElapsedRef.current = -1;
      if (mesh) mesh.visible = false;
    }
  });

  if (!isHeliScenario) return null;

  return (
    <group>
      <group ref={mountRef} />
      <instancedMesh
        ref={delugeRef}
        args={[dropGeo, dropMat, DROP_COUNT]}
        visible={false}
        frustumCulled={false}
      />
    </group>
  );
};
