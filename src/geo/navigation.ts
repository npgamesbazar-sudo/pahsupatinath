import type { GeoLandmark } from '../types/explorer';
import { bearingDegrees, bearingToCardinal } from './geoCoordinates';
import { PASHUPATI_BOUNDS } from './pashupatiData';

export const EXPLORED_CELL_SIZE_M = 14;

export interface ExploredGrid {
  cols: number;
  rows: number;
  cellSize: number;
  minX: number;
  minZ: number;
  cells: Uint8Array;
}

export function createExploredGrid(): ExploredGrid {
  const width = PASHUPATI_BOUNDS.maxX - PASHUPATI_BOUNDS.minX;
  const height = PASHUPATI_BOUNDS.maxZ - PASHUPATI_BOUNDS.minZ;
  const cols = Math.ceil(width / EXPLORED_CELL_SIZE_M);
  const rows = Math.ceil(height / EXPLORED_CELL_SIZE_M);
  return {
    cols,
    rows,
    cellSize: EXPLORED_CELL_SIZE_M,
    minX: PASHUPATI_BOUNDS.minX,
    minZ: PASHUPATI_BOUNDS.minZ,
    cells: new Uint8Array(cols * rows),
  };
}

/**
 * Marks grid cells within `radiusM` around (x, z) as explored. Returns true if any new cell was revealed.
 */
export function revealExploredRadius(
  grid: ExploredGrid,
  x: number,
  z: number,
  radiusM = 34,
): boolean {
  const minCol = Math.max(0, Math.floor((x - radiusM - grid.minX) / grid.cellSize));
  const maxCol = Math.min(grid.cols - 1, Math.floor((x + radiusM - grid.minX) / grid.cellSize));
  const minRow = Math.max(0, Math.floor((z - radiusM - grid.minZ) / grid.cellSize));
  const maxRow = Math.min(grid.rows - 1, Math.floor((z + radiusM - grid.minZ) / grid.cellSize));
  const rSq = radiusM * radiusM;
  let changed = false;

  for (let r = minRow; r <= maxRow; r++) {
    const cz = grid.minZ + (r + 0.5) * grid.cellSize;
    for (let c = minCol; c <= maxCol; c++) {
      const idx = r * grid.cols + c;
      if (grid.cells[idx] === 1) continue;
      const cx = grid.minX + (c + 0.5) * grid.cellSize;
      const dx = cx - x;
      const dz = cz - z;
      if (dx * dx + dz * dz <= rSq) {
        grid.cells[idx] = 1;
        changed = true;
      }
    }
  }
  return changed;
}

export function getExploredPercent(grid: ExploredGrid): number {
  let count = 0;
  for (let i = 0; i < grid.cells.length; i++) {
    if (grid.cells[i] === 1) count++;
  }
  return Math.round((count / Math.max(1, grid.cells.length)) * 100);
}

export function getLandmarkDistanceAndBearing(
  fromX: number,
  fromZ: number,
  lm: GeoLandmark,
): { distanceM: number; bearingDeg: number; cardinal: string } {
  const distanceM = Math.round(Math.hypot(lm.localX - fromX, lm.localZ - fromZ));
  const bearingDeg = Math.round(bearingDegrees(fromX, fromZ, lm.localX, lm.localZ));
  return {
    distanceM,
    bearingDeg,
    cardinal: bearingToCardinal(bearingDeg),
  };
}
