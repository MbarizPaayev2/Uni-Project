'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import {
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { CELL_SIZE_METERS, GRID_SIZE, gridToWorldCenter } from '@/lib/worldGrid';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { getSmokeSpriteTexture } from '@/r3f/fire/fireTextures';
import { computeFirebreakLineCells } from '@/scenarios/engine';
import type { ScenarioZone, ZoneTelemetrySnapshot } from '@/scenarios/types';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useScenarioStore } from '@/store/scenarioStore';
import { useSimulationStore } from '@/store/simulationStore';
import { ScenarioHelicopter3D } from './ScenarioHelicopter3D';

const ZONE_BORDER_Y_OFFSET = 0.65;
const CURSOR_RING_SEGMENTS = 48;

function sampleCirclePerimeterPoints(
  centerCol: number,
  centerRow: number,
  radiusCells: number,
  segments = 56
): Array<[number, number, number]> {
  const { x: cx, z: cz } = gridToWorldCenter(centerCol, centerRow);
  const rMeters = radiusCells * CELL_SIZE_METERS;
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const wx = cx + Math.cos(a) * rMeters;
    const wz = cz + Math.sin(a) * rMeters;
    const wy = sampleTerrainHeight(wx, wz) + ZONE_BORDER_Y_OFFSET;
    pts.push([wx, wy, wz]);
  }
  return pts;
}

function sampleCorridorOutlinePoints(
  zone: ScenarioZone
): Array<[number, number, number]> {
  const start = zone.corridorStart ?? { col: zone.centerCol - 3, row: zone.centerRow };
  const end = zone.corridorEnd ?? { col: zone.centerCol + 3, row: zone.centerRow };
  const pA = gridToWorldCenter(start.col, start.row);
  const pB = gridToWorldCenter(end.col, end.row);
  const dx = pB.x - pA.x;
  const dz = pB.z - pA.z;
  const len = Math.hypot(dx, dz) || 1;
  const halfWidth = ((zone.corridorWidthCells ?? 2) * CELL_SIZE_METERS) * 0.55;
  const nx = (-dz / len) * halfWidth;
  const nz = (dx / len) * halfWidth;
  const tx = (dx / len) * 10;
  const tz = (dz / len) * 10;

  const corners: Array<[number, number]> = [
    [pA.x - tx + nx, pA.z - tz + nz],
    [pB.x + tx + nx, pB.z + tz + nz],
    [pB.x + tx - nx, pB.z + tz - nz],
    [pA.x - tx - nx, pA.z - tz - nz],
  ];

  // Subdivide edges smoothly so the containment box hugs terrain elevation cleanly
  const out: Array<[number, number, number]> = [];
  for (let e = 0; e < 4; e++) {
    const [ax, az] = corners[e];
    const [bx, bz] = corners[(e + 1) % 4];
    const subSteps = 14;
    for (let s = 0; s < subSteps; s++) {
      const t = s / subSteps;
      const wx = ax + (bx - ax) * t;
      const wz = az + (bz - az) * t;
      out.push([wx, sampleTerrainHeight(wx, wz) + ZONE_BORDER_Y_OFFSET + 0.15, wz]);
    }
  }
  if (out.length > 0) out.push(out[0]);
  return out;
}

interface ZoneOverlayItemProps {
  zone: ScenarioZone;
  telemetry?: ZoneTelemetrySnapshot;
}

const ZoneOverlayItem: React.FC<ZoneOverlayItemProps> = ({ zone, telemetry }) => {
  const { points, warningPoints, labelPos, beaconBaseY } = useMemo(() => {
    const perimeter =
      zone.shape === 'corridor'
        ? sampleCorridorOutlinePoints(zone)
        : sampleCirclePerimeterPoints(zone.centerCol, zone.centerRow, zone.radiusCells);
    const warn =
      zone.type === 'PROTECTED' || zone.type === 'CRITICAL'
        ? sampleCirclePerimeterPoints(zone.centerCol, zone.centerRow, zone.radiusCells + 2.4)
        : null;
    const center = gridToWorldCenter(zone.centerCol, zone.centerRow);
    const cy = sampleTerrainHeight(center.x, center.z);
    return {
      points: perimeter,
      warningPoints: warn,
      labelPos: [center.x, cy + 19, center.z] as [number, number, number],
      beaconBaseY: cy,
    };
  }, [zone]);

  const statusTag = useMemo(() => {
    if (zone.type === 'CONTAINMENT') {
      return `Zolaq ${telemetry?.containmentPct ?? 0}%`;
    }
    if (zone.type === 'PROTECTED' || zone.type === 'CRITICAL') {
      const pct = telemetry?.integrityPct ?? 100;
      return telemetry?.breached ? `ZƏDƏLİ ${pct}%` : `${pct}%`;
    }
    if (zone.type === 'EXCLUSION') return 'QADAĞAN';
    if (zone.type === 'SAFE') return 'TƏHLÜKƏSİZ';
    return 'OCAQ';
  }, [zone.type, telemetry]);

  const strokeColor = telemetry?.breached ? '#ef4444' : zone.colorHex;
  const centerXZ = useMemo(
    () => gridToWorldCenter(zone.centerCol, zone.centerRow),
    [zone.centerCol, zone.centerRow]
  );

  return (
    <group>
      <Line
        points={points}
        color={strokeColor}
        lineWidth={zone.type === 'PROTECTED' || zone.type === 'CRITICAL' ? 2.6 : 1.9}
        dashed={zone.type === 'CONTAINMENT' || zone.type === 'EXCLUSION'}
        dashSize={zone.type === 'CONTAINMENT' ? 8 : 5}
        gapSize={zone.type === 'CONTAINMENT' ? 5 : 4}
        transparent
        opacity={0.92}
      />

      {warningPoints && (
        <Line
          points={warningPoints}
          color="#ef4444"
          lineWidth={telemetry?.breached || (telemetry?.integrityPct ?? 100) < 98 ? 3.2 : 1.6}
          dashed
          dashSize={6}
          gapSize={4}
          transparent
          opacity={telemetry?.breached || (telemetry?.integrityPct ?? 100) < 98 ? 0.95 : 0.45}
        />
      )}

      {/* Thin vertical telemetry marker post on Protected / Critical / Safe / Containment */}
      {(zone.type === 'PROTECTED' ||
        zone.type === 'CRITICAL' ||
        zone.type === 'SAFE') && (
        <mesh position={[centerXZ.x, beaconBaseY + 7.5, centerXZ.z]}>
          <cylinderGeometry args={[0.25, 0.35, 15, 8]} />
          <meshBasicMaterial color={strokeColor} transparent opacity={0.55} />
        </mesh>
      )}

      {/* Non-blocking world-anchored tactical label */}
      <Html
        position={labelPos}
        center
        distanceFactor={195}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div
          className="px-2 py-0.5 rounded border text-[10px] font-mono whitespace-nowrap shadow-md"
          style={{
            backgroundColor: 'rgba(10, 26, 13, 0.85)',
            borderColor: strokeColor,
            color: '#f0f7f1',
          }}
        >
          <span className="font-semibold">{zone.nameAz}</span>
          <span className="ml-1.5 opacity-85" style={{ color: strokeColor }}>
            {statusTag}
          </span>
        </div>
      </Html>
    </group>
  );
};

export const ScenarioVisuals3D: React.FC = () => {
  const phase = useScenarioStore((s) => s.phase);
  const activeScenario = useScenarioStore((s) => s.activeScenario);
  const zoneTelemetry = useScenarioStore((s) => s.zoneTelemetry);
  const activeTool = useScenarioStore((s) => s.activeTool);
  const firebreakHasAnchor = useScenarioStore((s) => s.firebreakHasAnchor);
  const effectSeq = useSimulationStore((s) => s.lastEffectSummary.seq);
  const windDirection = useSimulationStore((s) => s.params.windDirection);
  const { camera } = useThree();

  const cursorGroupRef = useRef<Group | null>(null);
  const cursorRingRef = useRef<Mesh | null>(null);
  const cursorInnerRef = useRef<Mesh | null>(null);
  const anchorMarkerRef = useRef<Mesh | null>(null);
  const waterMistRef = useRef<InstancedMesh | null>(null);
  const firebreakTrenchRef = useRef<InstancedMesh | null>(null);
  const [previewPts, setPreviewPts] = React.useState<Array<[number, number, number]>>([]);

  const isScenarioVisible = phase !== 'IDLE' && Boolean(activeScenario);
  const isToolInteractive =
    (phase === 'ACTIVE' || phase === 'OBJECTIVE_COMPLETED') && activeTool !== 'NONE';

  const smokeTexture = useMemo(() => getSmokeSpriteTexture(), []);
  const mistBillboardGeo = useMemo(() => new PlaneGeometry(1, 1), []);
  // Sculpted organic bulldozed earth berm (replaces boxy cube geometry)
  const trenchGeo = useMemo(() => {
    const geo = new CylinderGeometry(
      CELL_SIZE_METERS * 0.36,
      CELL_SIZE_METERS * 0.56,
      1.15,
      14,
      3
    );
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const ripple = 1 + Math.sin(ang * 3 + y * 2.1) * 0.1 + Math.cos(ang * 5) * 0.06;
      pos.setX(i, x * ripple);
      pos.setZ(i, z * ripple);
      if (y > 0) {
        pos.setY(i, y + Math.sin(ang * 4) * 0.16);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }, []);
  const trenchMat = useMemo(
    () =>
      new MeshStandardMaterial({
        color: '#6e5032',
        roughness: 0.95,
        metalness: 0.02,
      }),
    []
  );
  const mistMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: smokeTexture,
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        alphaTest: 0.01,
      }),
    [smokeTexture]
  );

  const cursorRingGeo = useMemo(
    () => new RingGeometry(0.972, 1.0, CURSOR_RING_SEGMENTS),
    []
  );
  const dummyMat = useMemo(() => new Matrix4(), []);
  const dummyPos = useMemo(() => new Vector3(), []);
  const dummyQuat = useMemo(() => new Quaternion(), []);
  const dummyScale = useMemo(() => new Vector3(), []);
  const lastPreviewSignatureRef = useRef('');

  useEffect(() => {
    return () => {
      mistBillboardGeo.dispose();
      mistMat.dispose();
      cursorRingGeo.dispose();
    };
  }, [mistBillboardGeo, mistMat, cursorRingGeo]);

  useFrame(({ clock }) => {
    const ringMesh = cursorRingRef.current;
    const innerMesh = cursorInnerRef.current;
    const cursorGroup = cursorGroupRef.current;
    const anchorMesh = anchorMarkerRef.current;

    // 1. Hover tool reticle aligned flush onto hillside elevation
    const hover = fireRuntimeState.hoverGrid;
    if (cursorGroup && ringMesh && innerMesh && isToolInteractive && hover?.inBounds) {
      cursorGroup.visible = true;
      const radiusMeters =
        activeTool === 'WATER'
          ? (activeScenario?.resources.waterRadiusCells ?? 2.2) * CELL_SIZE_METERS
          : 13;
      const elev = sampleTerrainHeight(hover.x, hover.z) + 0.55;
      cursorGroup.position.set(hover.x, elev, hover.z);
      const pulse = 1 + Math.sin(clock.elapsedTime * 5.2) * 0.04;
      ringMesh.scale.set(radiusMeters * pulse, radiusMeters * pulse, 1);
      innerMesh.scale.set(radiusMeters * 0.18, radiusMeters * 0.18, 1);
    } else if (cursorGroup) {
      cursorGroup.visible = false;
    }

    // 2. Anchor marker & terrain-hugging dashed preview strip for Firebreak Line
    const anchor = fireRuntimeState.firebreakAnchor;
    if (anchorMesh) {
      if (isToolInteractive && activeTool === 'FIREBREAK' && anchor) {
        anchorMesh.visible = true;
        anchorMesh.position.set(anchor.x, sampleTerrainHeight(anchor.x, anchor.z) + 2.5, anchor.z);
      } else {
        anchorMesh.visible = false;
      }
    }

    if (
      isToolInteractive &&
      activeTool === 'FIREBREAK' &&
      anchor &&
      hover?.inBounds
    ) {
      const sig = `${anchor.col},${anchor.row}->${hover.col},${hover.row}`;
      if (sig !== lastPreviewSignatureRef.current) {
        lastPreviewSignatureRef.current = sig;
        const cells = computeFirebreakLineCells(
          anchor.col,
          anchor.row,
          hover.col,
          hover.row,
          windDirection,
          activeScenario?.resources.firebreakWidthCells ?? 1
        );
        const pts: Array<[number, number, number]> = [];
        for (let i = 0; i < Math.min(100, cells.length); i++) {
          const w = gridToWorldCenter(cells[i].col, cells[i].row);
          pts.push([w.x, sampleTerrainHeight(w.x, w.z) + 1.0, w.z]);
        }
        setPreviewPts(pts);
      }
    } else if (lastPreviewSignatureRef.current !== '') {
      lastPreviewSignatureRef.current = '';
      setPreviewPts([]);
    }

    // 3. Soft camera-facing Water Spray & Steam Cloud Plumes (zero terrain polygon clipping)
    const mistInst = waterMistRef.current;
    if (mistInst) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const bursts = fireRuntimeState.waterBursts;
      let activeCount = 0;
      const puffsPerBurst = 9;
      dummyQuat.copy(camera.quaternion);

      for (let b = bursts.length - 1; b >= 0; b--) {
        const burst = bursts[b];
        const ageSec = (nowMs - burst.createdAt) / 1000;
        if (ageSec > 1.8) {
          bursts.splice(b, 1);
          continue;
        }
        const t = ageSec / 1.8;
        const fade = Math.sin(t * Math.PI);
        for (let k = 0; k < puffsPerBurst && activeCount < 96; k++) {
          const ang = (k / puffsPerBurst) * Math.PI * 2 + burst.id;
          const r = burst.radiusMeters * (0.15 + t * 0.6) * (k === 0 ? 0.1 : 0.72);
          const wx = burst.x + Math.cos(ang) * r;
          const wz = burst.z + Math.sin(ang) * r;
          const wy = sampleTerrainHeight(wx, wz) + 5.0 + t * (12 + (k % 3) * 3.5);
          const sc = (11 + t * 18) * Math.max(0.2, fade);
          dummyPos.set(wx, wy, wz);
          dummyScale.set(sc, sc * 0.85, 1);
          dummyMat.compose(dummyPos, dummyQuat, dummyScale);
          mistInst.setMatrixAt(activeCount, dummyMat);
          activeCount++;
        }
      }
      mistInst.count = activeCount;
      mistInst.visible = activeCount > 0;
      if (activeCount > 0) {
        mistInst.instanceMatrix.needsUpdate = true;
      }
    }
  });

  useEffect(() => {
    const inst = firebreakTrenchRef.current;
    if (!inst || !isScenarioVisible) return;
    let count = 0;
    const mat = new Matrix4();
    const pos = new Vector3();
    const quat = new Quaternion();
    const scl = new Vector3(1, 1, 1);

    for (let row = 0; row < GRID_SIZE && count < 1200; row++) {
      for (let col = 0; col < GRID_SIZE && count < 1200; col++) {
        const idx = row * GRID_SIZE + col;
        if (fireRuntimeState.cellFirebreak[idx] !== 1) continue;
        const w = gridToWorldCenter(col, row);
        const wy = sampleTerrainHeight(w.x, w.z);
        pos.set(w.x, wy + 0.35, w.z);
        mat.compose(pos, quat, scl);
        inst.setMatrixAt(count++, mat);
      }
    }
    inst.count = count;
    inst.visible = count > 0;
    if (count > 0) inst.instanceMatrix.needsUpdate = true;
  }, [isScenarioVisible, effectSeq, phase]);

  useEffect(() => {
    return () => {
      trenchGeo.dispose();
      trenchMat.dispose();
    };
  }, [trenchGeo, trenchMat]);

  if (!isScenarioVisible || !activeScenario) return null;

  const cursorColor = activeTool === 'WATER' ? '#38bdf8' : '#f59e0b';

  return (
    <group name="phase6-scenario-overlays">
      {/* Zone boundaries & markers */}
      {activeScenario.zones.map((zone) => (
        <ZoneOverlayItem
          key={`${activeScenario.id}-${zone.id}`}
          zone={zone}
          telemetry={zoneTelemetry[zone.id]}
        />
      ))}

      {/* Interactive hover placement reticle on terrain */}
      <group ref={cursorGroupRef} visible={false}>
        <mesh
          ref={cursorRingRef}
          geometry={cursorRingGeo}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <meshBasicMaterial
            color={cursorColor}
            transparent
            opacity={0.9}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <mesh
          ref={cursorInnerRef}
          geometry={cursorRingGeo}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.75}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* First-click anchor stake when drawing a Firebreak line */}
      <mesh ref={anchorMarkerRef} visible={firebreakHasAnchor}>
        <cylinderGeometry args={[0.45, 0.7, 5.2, 8]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.9} />
      </mesh>

      {/* Crisp Terrain-hugging dashed preview ribbon connecting Firebreak anchor -> cursor */}
      {previewPts.length >= 2 && (
        <Line
          points={previewPts}
          color="#fbbf24"
          lineWidth={3.5}
          dashed
          dashSize={7}
          gapSize={4}
        />
      )}

      {/* Soft billboarded water spray & steam mist plumes */}
      <instancedMesh
        ref={waterMistRef}
        args={[mistBillboardGeo, mistMat, 96]}
        visible={false}
        frustumCulled={false}
      />

      {/* Raised 3D excavated earth firebreak trenches along carved defense lines */}
      <instancedMesh
        ref={firebreakTrenchRef}
        args={[trenchGeo, trenchMat, 1200]}
        visible={false}
        frustumCulled={false}
        receiveShadow
      />

      {/* 3D Rescue 112 Firefighting Helicopter (MS-04 Aerial Water Support) */}
      <ScenarioHelicopter3D />
    </group>
  );
};
