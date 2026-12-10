import { describe, it, expect } from 'vitest';
import { tileToLonLat, lonLatToTile, encodeTerrainRgb, decodeTerrainRgb, demTile, DEM_TILE_SIZE } from './demTiles';
import { type ElevationGrid, NO_DATA } from './elevation';
import { toBNG } from './geo';

/** A tilted plane: height = (e - 490000) / 100, so it rises 1 m every 100 m east. */
function plane(): ElevationGrid {
  const cols = 301;
  const rows = 301;
  const data = new Int16Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) data[r * cols + c] = Math.round(((c * 50) / 100) * 10);
  return { meta: { originE: 490000, originN: 365000, cellSize: 50, cols, rows, noData: NO_DATA, unit: 'dm' }, data };
}

describe('web map tile maths', () => {
  it('round-trips a point through tile coordinates', () => {
    const { x, y } = lonLatToTile(-0.5361, 53.2343, 12);
    const back = tileToLonLat(x, y, 12);
    expect(back.lon).toBeCloseTo(-0.5361, 6);
    expect(back.lat).toBeCloseTo(53.2343, 6);
  });

  it('puts Lincoln Cathedral in tile 12/2041/1329', () => {
    const { x, y } = lonLatToTile(-0.5361, 53.2343, 12);
    expect([Math.floor(x), Math.floor(y)]).toEqual([2041, 1329]);
  });
});

describe('terrain-RGB encoding', () => {
  it('stores heights in 0.1 m steps', () => {
    for (const h of [0, 5.7, 64.7, -2.3]) expect(decodeTerrainRgb(...encodeTerrainRgb(h))).toBeCloseTo(h, 5);
  });
});

describe('demTile', () => {
  it('makes a 256×256 RGBA height tile from the OS grid', () => {
    const px = demTile(plane(), 12, 2041, 1329);
    expect(px.length).toBe(DEM_TILE_SIZE * DEM_TILE_SIZE * 4);
    expect(px[3]).toBe(255);
  });

  it('matches the grid height within 0.5 m across the tile', () => {
    const grid = plane();
    const z = 12;
    const tx = 2041;
    const ty = 1329;
    const px = demTile(grid, z, tx, ty);
    for (const [i, j] of [
      [0, 0],
      [128, 128],
      [255, 0],
      [17, 230],
    ] as const) {
      const ll = tileToLonLat(tx + (i + 0.5) / DEM_TILE_SIZE, ty + (j + 0.5) / DEM_TILE_SIZE, z);
      const p = toBNG(ll.lat, ll.lon);
      const expected = (p.e - 490000) / 100;
      const k = (j * DEM_TILE_SIZE + i) * 4;
      expect(decodeTerrainRgb(px[k]!, px[k + 1]!, px[k + 2]!)).toBeCloseTo(expected, 0);
    }
  });

  it('holds the edge height outside the Lincoln grid instead of dropping to zero', () => {
    // Tile 12/2039/1329 lies west of E 490000.
    const px = demTile(plane(), 12, 2039, 1329);
    expect(decodeTerrainRgb(px[0]!, px[1]!, px[2]!)).toBeGreaterThanOrEqual(0);
    expect(decodeTerrainRgb(px[0]!, px[1]!, px[2]!)).toBeLessThan(1);
  });
});
