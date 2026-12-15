import { describe, it, expect } from 'vitest';
import { hillStrip } from './hillStrip';
import { BAND_COLOURS } from './mapFeatures';
import type { ProfileSample } from './lookahead';

const sample = (d: number, h: number, slopePct: number): ProfileSample => ({ d, h, slopePct, p: { e: 497000, n: 371000 + d } });

describe('hillStrip', () => {
  it('draws one shape per stretch, coloured by how steep it is', () => {
    const s = hillStrip([sample(0, 10, 0), sample(125, 10, 8), sample(250, 20, 8)], 250, 64);
    expect(s.shapes).toHaveLength(2);
    expect(s.shapes[0]!.colour).toBe(BAND_COLOURS.flat);
    expect(s.shapes[1]!.colour).toBe(BAND_COLOURS.steep);
  });

  it('spreads 250 m across the full width', () => {
    const s = hillStrip([sample(0, 10, 0), sample(250, 10, 0)], 500, 64);
    expect(s.shapes[0]!.d).toMatch(/^M0 64L0 [\d.]+L500 [\d.]+L500 64Z$/);
  });

  it("doesn't make a flat road look like a hill", () => {
    // A 1 m rise over 250 m should stay near the bottom of the strip.
    const s = hillStrip([sample(0, 10, 0.4), sample(250, 11, 0.4)], 250, 64);
    const ys = s.shapes[0]!.d.match(/L[\d.]+ ([\d.]+)/g)!.map((m) => Number(m.split(' ')[1]));
    expect(Math.abs(ys[0]! - ys[1]!)).toBeLessThan(8);
  });

  it('puts the rider dot on the ground at the start', () => {
    const s = hillStrip([sample(0, 10, 10), sample(250, 35, 10)], 250, 64);
    expect(s.riderY).toBeGreaterThan(50);
    expect(hillStrip([sample(0, 35, -10), sample(250, 10, -10)], 250, 64).riderY).toBeLessThan(14);
  });

  it('is empty without a profile', () => {
    expect(hillStrip([], 250, 64)).toEqual({ shapes: [], riderY: 61 });
  });
});
