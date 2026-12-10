/**
 * Pure helpers for turning OS Terrain 50 ASCII grid tiles into the app's
 * compact elevation file. No file or network access here, so it can be tested.
 */

export const NO_DATA = -32768;

export interface AscTile {
  ncols: number;
  nrows: number;
  /** South-west point of the tile (OS Terrain 50 values are points, not cells). */
  xll: number;
  yll: number;
  cellSize: number;
  /** Heights in metres, row-major, NORTH row first (as in the file). */
  values: Float64Array;
  noData: number | null;
}

export function parseAsc(text: string): AscTile {
  const lines = text.split(/\r?\n/);
  const header: Record<string, number> = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const m = /^\s*([a-zA-Z_]+)\s+(-?[\d.]+)\s*$/.exec(lines[i] ?? '');
    if (!m) break;
    header[m[1]!.toLowerCase()] = Number(m[2]);
  }
  const ncols = header.ncols;
  const nrows = header.nrows;
  const xll = header.xllcorner ?? header.xllcenter;
  const yll = header.yllcorner ?? header.yllcenter;
  const cellSize = header.cellsize;
  if (!ncols || !nrows || xll === undefined || yll === undefined || !cellSize) {
    throw new Error('ASCII grid header is missing a required field');
  }
  const nums = lines
    .slice(i)
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter((s) => s.length > 0)
    .map(Number);
  if (nums.length !== ncols * nrows) {
    throw new Error(`ASCII grid has ${nums.length} values, expected ${ncols * nrows}`);
  }
  return {
    ncols,
    nrows,
    xll,
    yll,
    cellSize,
    values: Float64Array.from(nums),
    noData: header.nodata_value ?? null,
  };
}

export interface OutputGrid {
  originE: number;
  originN: number;
  cellSize: number;
  cols: number;
  rows: number;
  /** Decimetres, SOUTH row first. */
  data: Int16Array;
}

/** Copy every tile's points into one grid starting at (originE, originN), south row first. */
export function mosaic(
  tiles: AscTile[],
  originE: number,
  originN: number,
  cellSize: number,
  cols: number,
  rows: number,
): OutputGrid {
  const data = new Int16Array(cols * rows).fill(NO_DATA);
  for (const t of tiles) {
    if (t.cellSize !== cellSize) throw new Error('Tiles have a different cell size');
    for (let fileRow = 0; fileRow < t.nrows; fileRow++) {
      const n = t.yll + (t.nrows - 1 - fileRow) * cellSize; // file is north row first
      const outRow = (n - originN) / cellSize;
      if (outRow < 0 || outRow >= rows) continue;
      for (let c = 0; c < t.ncols; c++) {
        const e = t.xll + c * cellSize;
        const outCol = (e - originE) / cellSize;
        if (outCol < 0 || outCol >= cols) continue;
        const v = t.values[fileRow * t.ncols + c]!;
        if (t.noData !== null && v === t.noData) continue;
        data[outRow * cols + outCol] = Math.round(v * 10);
      }
    }
  }
  return { originE, originN, cellSize, cols, rows, data };
}

/** Height (m) of the nearest post, or null. Used for the CI sanity checks. */
export function nearestHeight(g: OutputGrid, e: number, n: number): number | null {
  const c = Math.round((e - g.originE) / g.cellSize);
  const r = Math.round((n - g.originN) / g.cellSize);
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return null;
  const v = g.data[r * g.cols + c]!;
  return v === NO_DATA ? null : v / 10;
}

export function toLittleEndian(data: Int16Array): Uint8Array {
  const out = new Uint8Array(data.length * 2);
  const view = new DataView(out.buffer);
  data.forEach((v, i) => view.setInt16(i * 2, v, true));
  return out;
}
