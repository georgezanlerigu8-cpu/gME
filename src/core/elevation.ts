import type { GridPoint } from './geo';

export const NO_DATA = -32768;

export interface ElevationMeta {
  /** Position of the first (south-west) height post, in BNG metres. */
  originE: number;
  originN: number;
  /** Distance between posts, in metres. */
  cellSize: number;
  cols: number;
  rows: number;
  noData: number;
  /** Values are stored in decimetres (tenths of a metre). */
  unit: 'dm';
  source?: string;
  attribution?: string;
}

export interface ElevationGrid {
  meta: ElevationMeta;
  /** Row-major, south row first. */
  data: Int16Array;
}

/** Build a grid from the raw file. The file is little-endian Int16. */
export function parseElevation(meta: ElevationMeta, buffer: ArrayBuffer): ElevationGrid {
  const expected = meta.cols * meta.rows * 2;
  if (buffer.byteLength !== expected) {
    throw new Error(`Elevation file is ${buffer.byteLength} bytes, expected ${expected}`);
  }
  const view = new DataView(buffer);
  const data = new Int16Array(meta.cols * meta.rows);
  for (let i = 0; i < data.length; i++) data[i] = view.getInt16(i * 2, true);
  return { meta, data };
}

function post(grid: ElevationGrid, col: number, row: number): number | null {
  const v = grid.data[row * grid.meta.cols + col];
  if (v === undefined || v === grid.meta.noData) return null;
  return v / 10;
}

/** Ground height in metres at a point, blending the four nearest posts. Null if unknown. */
export function heightAt(grid: ElevationGrid, p: GridPoint): number | null {
  const { originE, originN, cellSize, cols, rows } = grid.meta;
  const x = (p.e - originE) / cellSize;
  const y = (p.n - originN) / cellSize;
  if (x < 0 || y < 0 || x > cols - 1 || y > rows - 1) return null;

  const c0 = Math.min(Math.floor(x), cols - 2);
  const r0 = Math.min(Math.floor(y), rows - 2);
  const fx = x - c0;
  const fy = y - r0;

  const sw = post(grid, c0, r0);
  const se = post(grid, c0 + 1, r0);
  const nw = post(grid, c0, r0 + 1);
  const ne = post(grid, c0 + 1, r0 + 1);
  if (sw === null || se === null || nw === null || ne === null) return null;

  const south = sw + (se - sw) * fx;
  const north = nw + (ne - nw) * fx;
  return south + (north - south) * fy;
}
