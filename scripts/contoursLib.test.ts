import { describe, it, expect } from 'vitest';
import { contourSegments, chainSegments, pathData } from './contoursLib';

// A 3×3 grid with a 10 m hill in the middle and 0 m all round.
const hill = [0, 0, 0, 0, 10, 0, 0, 0, 0];
const at = (g: number[], cols: number) => (c: number, r: number) => g[r * cols + c]!;

describe('contourSegments', () => {
  it('draws a ring of four segments round a single hill', () => {
    const segs = contourSegments(at(hill, 3), 3, 3, 5);
    expect(segs).toHaveLength(4);
    // Every crossing sits halfway between the 0 m edge and the 10 m middle.
    for (const s of segs)
      for (const [x, y] of s) {
        expect([0.5, 1, 1.5]).toContain(x);
        expect([0.5, 1, 1.5]).toContain(y);
      }
  });

  it('draws nothing when the level is above every height', () => {
    expect(contourSegments(at(hill, 3), 3, 3, 20)).toEqual([]);
  });

  it('places the crossing in proportion to the heights', () => {
    // One square: 0 on the left, 8 on the right. The 2 m line is a quarter of the way across.
    const segs = contourSegments(at([0, 8, 0, 8], 2), 2, 2, 2);
    expect(segs).toHaveLength(1);
    for (const [x] of segs[0]!) expect(x).toBeCloseTo(0.25);
  });
});

describe('chainSegments', () => {
  it('joins the ring round a hill into one closed line', () => {
    const lines = chainSegments(contourSegments(at(hill, 3), 3, 3, 5));
    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    expect(line).toHaveLength(5);
    expect(line[0]).toEqual(line[4]);
  });

  it('keeps separate lines apart', () => {
    const lines = chainSegments([
      [[0, 0], [1, 0]],
      [[5, 5], [6, 5]],
      [[1, 0], [2, 0]],
    ]);
    expect(lines.map((l) => l.length).sort()).toEqual([2, 3]);
  });
});

describe('pathData', () => {
  it('writes each line as one move and then line-tos, rounded to whole pixels', () => {
    expect(pathData([[[0.4, 1.6], [2.2, 3.5], [4, 4]]], (p) => p)).toBe('M0 2L2 4L4 4');
  });

  it('drops points that round onto the previous one', () => {
    expect(pathData([[[0, 0], [0.2, 0.1], [3, 0]]], (p) => p)).toBe('M0 0L3 0');
  });
});
