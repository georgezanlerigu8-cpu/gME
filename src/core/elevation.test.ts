import { describe, it, expect } from 'vitest';
import { type ElevationGrid, NO_DATA, heightAt, parseElevation } from './elevation';

// 3×3 posts, 50 m apart, first post at (1000, 2000). South row first, decimetres.
function makeGrid(values: number[]): ElevationGrid {
  return {
    meta: { originE: 1000, originN: 2000, cellSize: 50, cols: 3, rows: 3, noData: NO_DATA, unit: 'dm' },
    data: Int16Array.from(values),
  };
}

const grid = makeGrid([
  // south row (n = 2000)
  100, 200, 300,
  // middle row (n = 2050)
  100, 200, 300,
  // north row (n = 2100)
  500, 600, 700,
]);

describe('heightAt', () => {
  it('returns the exact value on a post, in metres', () => {
    expect(heightAt(grid, { e: 1000, n: 2000 })).toBeCloseTo(10);
    expect(heightAt(grid, { e: 1100, n: 2100 })).toBeCloseTo(70);
  });

  it('interpolates between posts east-west', () => {
    expect(heightAt(grid, { e: 1025, n: 2000 })).toBeCloseTo(15);
  });

  it('interpolates north-south (south row first)', () => {
    expect(heightAt(grid, { e: 1000, n: 2075 })).toBeCloseTo(30);
  });

  it('interpolates in both directions (bilinear)', () => {
    // between 200,300 (south, n=2050) and 600,700 (north): centre of that square
    expect(heightAt(grid, { e: 1075, n: 2075 })).toBeCloseTo(45);
  });

  it('returns null outside the grid', () => {
    expect(heightAt(grid, { e: 999, n: 2000 })).toBeNull();
    expect(heightAt(grid, { e: 1000, n: 2101 })).toBeNull();
  });

  it('returns null when a neighbouring post is missing', () => {
    const holey = makeGrid([100, NO_DATA, 300, 100, 200, 300, 500, 600, 700]);
    expect(heightAt(holey, { e: 1025, n: 2025 })).toBeNull();
    expect(heightAt(holey, { e: 1075, n: 2075 })).toBeCloseTo(45);
  });
});

describe('parseElevation', () => {
  it('reads a little-endian Int16 buffer with its metadata', () => {
    const buf = new ArrayBuffer(18);
    const view = new DataView(buf);
    for (let i = 0; i < 9; i++) view.setInt16(i * 2, i * 10, true);
    const g = parseElevation(grid.meta, buf);
    expect(g.data[4]).toBe(40);
  });

  it('rejects a buffer of the wrong size', () => {
    expect(() => parseElevation(grid.meta, new ArrayBuffer(10))).toThrow();
  });
});
