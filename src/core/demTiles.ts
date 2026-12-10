import { type ElevationGrid, heightAt } from './elevation';
import { toBNG } from './geo';

/**
 * 3D hill tiles for the map, made on the phone from the OS height grid the app
 * already has, so the 3D view needs no extra download. Tiles use the standard
 * "terrain-RGB" encoding: height = -10000 + (R × 65536 + G × 256 + B) × 0.1 m.
 */
export const DEM_TILE_SIZE = 256;

/** Web-map tile coordinates (fractional) for a point. */
export function lonLatToTile(lon: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n };
}

export function tileToLonLat(x: number, y: number, z: number): { lon: number; lat: number } {
  const n = 2 ** z;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return { lon: (x / n) * 360 - 180, lat };
}

export function encodeTerrainRgb(h: number): [number, number, number] {
  const v = Math.max(0, Math.round((h + 10000) * 10));
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function decodeTerrainRgb(r: number, g: number, b: number): number {
  return -10000 + (r * 65536 + g * 256 + b) * 0.1;
}

/** Height at a grid point, holding the nearest edge value outside the grid. */
function clampedHeight(grid: ElevationGrid, e: number, n: number): number {
  const { originE, originN, cellSize, cols, rows } = grid.meta;
  const ce = Math.min(Math.max(e, originE), originE + (cols - 1) * cellSize);
  const cn = Math.min(Math.max(n, originN), originN + (rows - 1) * cellSize);
  return heightAt(grid, { e: ce, n: cn }) ?? 0;
}

/**
 * RGBA pixels for one tile. Grid positions are worked out exactly at the four
 * corners and blended across the tile: over a few kilometres the error from that
 * is far smaller than the 50 m height cells.
 */
export function demTile(grid: ElevationGrid, z: number, x: number, y: number): Uint8ClampedArray<ArrayBuffer> {
  const S = DEM_TILE_SIZE;
  const corner = (dx: number, dy: number) => {
    const ll = tileToLonLat(x + dx, y + dy, z);
    return toBNG(ll.lat, ll.lon);
  };
  const nw = corner(0, 0);
  const ne = corner(1, 0);
  const sw = corner(0, 1);
  const se = corner(1, 1);
  const out = new Uint8ClampedArray(S * S * 4);
  for (let j = 0; j < S; j++) {
    const v = (j + 0.5) / S;
    for (let i = 0; i < S; i++) {
      const u = (i + 0.5) / S;
      const e = (1 - v) * ((1 - u) * nw.e + u * ne.e) + v * ((1 - u) * sw.e + u * se.e);
      const n = (1 - v) * ((1 - u) * nw.n + u * ne.n) + v * ((1 - u) * sw.n + u * se.n);
      const [r, g, b] = encodeTerrainRgb(clampedHeight(grid, e, n));
      const k = (j * S + i) * 4;
      out[k] = r;
      out[k + 1] = g;
      out[k + 2] = b;
      out[k + 3] = 255;
    }
  }
  return out;
}
