// ============================================================
// Simulation Grid ↔ 3D World Coordinate Mapping
// Canonical Spec (Phase 1 Part 4, Section 15.4):
//   - Grid: 100 × 100 cells
//   - Cell size: 20 meters × 20 meters
//   - Total world simulation bounds: 2,000 × 2,000 meters
//
// Coordinate Convention (1 Three.js unit = 1 meter):
//   - Origin [0, 0, 0] is the center of the 2km × 2km world.
//   - X axis: -1000 (West, col 0) → +1000 (East, col 99)
//   - Z axis: -1000 (North, row 0) → +1000 (South, row 99)
//   - Y axis: elevation above valley baseline in meters
// ============================================================

export const GRID_SIZE = 100;
export const CELL_SIZE_METERS = 20;
export const WORLD_SIZE_METERS = GRID_SIZE * CELL_SIZE_METERS; // 2000 m
export const WORLD_HALF_SIZE = WORLD_SIZE_METERS / 2; // 1000 m
export const TERRAIN_SKIRT_SIZE = 2800; // outer margin fading seamlessly into fog

export interface GridCoordinate {
  col: number;
  row: number;
  cellIndex: number;
  inBounds: boolean;
}

export interface WorldPoint2D {
  x: number;
  z: number;
}

export function isInsideWorld(x: number, z: number): boolean {
  return (
    x >= -WORLD_HALF_SIZE &&
    x <= WORLD_HALF_SIZE &&
    z >= -WORLD_HALF_SIZE &&
    z <= WORLD_HALF_SIZE
  );
}

export function clampToWorld(x: number, z: number): WorldPoint2D {
  return {
    x: Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, x)),
    z: Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, z)),
  };
}

/**
 * Maps a simulation grid cell (col, row) to the world-space center (x, z) in meters.
 */
export function gridToWorldCenter(col: number, row: number): WorldPoint2D {
  return {
    x: -WORLD_HALF_SIZE + (col + 0.5) * CELL_SIZE_METERS,
    z: -WORLD_HALF_SIZE + (row + 0.5) * CELL_SIZE_METERS,
  };
}

/**
 * Returns the world-space AABB of a single 20m × 20m simulation cell.
 */
export function gridCellBounds(col: number, row: number) {
  const minX = -WORLD_HALF_SIZE + col * CELL_SIZE_METERS;
  const minZ = -WORLD_HALF_SIZE + row * CELL_SIZE_METERS;
  return {
    minX,
    maxX: minX + CELL_SIZE_METERS,
    minZ,
    maxZ: minZ + CELL_SIZE_METERS,
  };
}

/**
 * Maps a world-space coordinate (x, z) to simulation cell indices (col, row).
 * Clamps returned indices to [0..99] while reporting whether the point fell inside bounds.
 */
export function worldToGrid(x: number, z: number): GridCoordinate {
  const inBounds = isInsideWorld(x, z);
  const rawCol = Math.floor((x + WORLD_HALF_SIZE) / CELL_SIZE_METERS);
  const rawRow = Math.floor((z + WORLD_HALF_SIZE) / CELL_SIZE_METERS);
  const col = Math.max(0, Math.min(GRID_SIZE - 1, rawCol));
  const row = Math.max(0, Math.min(GRID_SIZE - 1, rawRow));
  return {
    col,
    row,
    cellIndex: row * GRID_SIZE + col,
    inBounds,
  };
}
