import { describe, it, expect } from 'vitest';
import { parseAsc, mosaic, nearestHeight, toLittleEndian, NO_DATA } from './elevationLib';

const asc = (xll: number, yll: number, rowsNorthFirst: string[]) =>
  `ncols 2\nnrows 2\nxllcorner ${xll}\nyllcorner ${yll}\ncellsize 50\n${rowsNorthFirst.join('\n')}\n`;

describe('parseAsc', () => {
  it('reads the header and values', () => {
    const t = parseAsc(asc(1000, 2000, ['3 4', '1 2']));
    expect(t).toMatchObject({ ncols: 2, nrows: 2, xll: 1000, yll: 2000, cellSize: 50 });
    expect(Array.from(t.values)).toEqual([3, 4, 1, 2]);
  });

  it('rejects a file with the wrong number of values', () => {
    expect(() => parseAsc(asc(0, 0, ['1 2', '3']))).toThrow();
  });
});

describe('mosaic', () => {
  it('flips rows so the south row comes first and stores decimetres', () => {
    const t = parseAsc(asc(1000, 2000, ['3 4', '1.25 2']));
    const g = mosaic([t], 1000, 2000, 50, 2, 2);
    expect(Array.from(g.data)).toEqual([13, 20, 30, 40]);
  });

  it('places two tiles side by side and marks gaps as missing', () => {
    const west = parseAsc(asc(1000, 2000, ['3 4', '1 2']));
    const east = parseAsc(asc(1100, 2000, ['7 8', '5 6']));
    const g = mosaic([west, east], 1000, 2000, 50, 4, 3);
    expect(Array.from(g.data.slice(0, 4))).toEqual([10, 20, 50, 60]);
    expect(Array.from(g.data.slice(8, 12))).toEqual([NO_DATA, NO_DATA, NO_DATA, NO_DATA]);
  });

  it('crops away points outside the output area', () => {
    const t = parseAsc(asc(950, 2000, ['3 4', '1 2']));
    const g = mosaic([t], 1000, 2000, 50, 1, 1);
    expect(Array.from(g.data)).toEqual([20]);
  });
});

describe('nearestHeight', () => {
  it('finds the closest post', () => {
    const g = mosaic([parseAsc(asc(1000, 2000, ['3 4', '1 2']))], 1000, 2000, 50, 2, 2);
    expect(nearestHeight(g, 1060, 2040)).toBe(4);
    expect(nearestHeight(g, 5000, 2000)).toBeNull();
  });
});

describe('toLittleEndian', () => {
  it('writes Int16 values little-endian', () => {
    expect(Array.from(toLittleEndian(Int16Array.from([1, -2])))).toEqual([1, 0, 0xfe, 0xff]);
  });
});
