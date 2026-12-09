// ============================================================
// Transferable Payload Contracts for Off-Main-Thread Forest Prep
// All heavy fields are flat TypedArrays whose underlying ArrayBuffers
// are transferred with zero-copy semantics from forestPrep.worker.ts.
// ============================================================

export interface TerrainWorkerBuffers {
  segments: number;
  heights: Float32Array;
  colors: Float32Array;
}

export interface TexturePixelWorkerBuffers {
  groundSize: number;
  groundAlbedoRGBA: Uint8ClampedArray;
  groundRoughRGBA: Uint8ClampedArray;
  groundNormalRGBA: Uint8ClampedArray;
  barkSize: number;
  barkAlbedoRGBA: Uint8ClampedArray;
  barkNormalRGBA: Uint8ClampedArray;
  smokeSize: number;
  smokeSpriteRGBA: Uint8Array;
}

export interface ForestLayoutWorkerBuffers {
  treeCount: number;
  treeMatrices: Float32Array; // 16 floats per tree (column-major Matrix4)
  treeTints: Float32Array; // 3 floats per tree (RGB)
  treePositions: Float32Array; // 3 floats per tree (x, y, z)
  treeScalesXZ: Float32Array;
  treeScalesY: Float32Array;
  treeArchetypeIdx: Uint8Array; // index into TREE_ARCHETYPES (0..4)
  treeCellIndex: Uint16Array;
  rockCount: number;
  rockMatrices: Float32Array;
  rockTints: Float32Array;
  logCount: number;
  logMatrices: Float32Array;
  logTints: Float32Array;
}

export interface UnderstoryWorkerBuffers {
  fernCount: number;
  fernMatrices: Float32Array;
  fernTints: Float32Array;
  fernCellIndex: Uint16Array;
  stoneCount: number;
  stoneMatrices: Float32Array;
  stoneTints: Float32Array;
}

export interface ForestPreparedPayload {
  terrain: TerrainWorkerBuffers;
  textures: TexturePixelWorkerBuffers;
  forest: ForestLayoutWorkerBuffers;
  understory: UnderstoryWorkerBuffers;
  workerDurationMs: number;
}

export type ForestPrepWorkerIn = {
  type: 'PREPARE_FOREST';
  generationId: number;
  terrainSegments: number;
};

export type ForestPrepWorkerOut =
  | {
      type: 'PROGRESS';
      generationId: number;
      progressPct: number;
      stageLabelAz: string;
    }
  | {
      type: 'FOREST_READY';
      generationId: number;
      payload: ForestPreparedPayload;
    }
  | {
      type: 'FOREST_ERROR';
      generationId: number;
      message: string;
    };
