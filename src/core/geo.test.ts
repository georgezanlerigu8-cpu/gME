import { describe, it, expect } from 'vitest';
import { toBNG, fromBNG, inLincoln, LINCOLN_BOX, gridBearing, stepAlong } from './geo';

describe('toBNG', () => {
  it('converts Lincoln Cathedral to roughly E 497800, N 371800', () => {
    const p = toBNG(53.2343, -0.5361);
    expect(Math.abs(p.e - 497800)).toBeLessThan(60);
    expect(Math.abs(p.n - 371800)).toBeLessThan(60);
  });

  it('converts Brayford Pool to roughly E 497300, N 371000', () => {
    const p = toBNG(53.2275, -0.5435);
    expect(Math.abs(p.e - 497300)).toBeLessThan(60);
    expect(Math.abs(p.n - 371000)).toBeLessThan(60);
  });
});

describe('inLincoln', () => {
  it('uses eastings 490000–505000 and northings 365000–380000', () => {
    expect(LINCOLN_BOX).toEqual({ minE: 490000, maxE: 505000, minN: 365000, maxN: 380000 });
  });
  it('accepts the cathedral', () => {
    expect(inLincoln({ e: 497800, n: 371800 })).toBe(true);
  });
  it('rejects points outside', () => {
    expect(inLincoln({ e: 489999, n: 371800 })).toBe(false);
    expect(inLincoln({ e: 497800, n: 380001 })).toBe(false);
    // London
    expect(inLincoln(toBNG(51.5, -0.12))).toBe(false);
  });
});

describe('gridBearing', () => {
  it('differs from a true compass heading by only about a degree in Lincoln', () => {
    const g = gridBearing(0, 53.23, -0.54);
    const diff = ((g + 540) % 360) - 180;
    expect(Math.abs(diff)).toBeGreaterThan(0.5);
    expect(Math.abs(diff)).toBeLessThan(2);
  });

  it('keeps bearings in 0–360', () => {
    const g = gridBearing(0.2, 53.23, -0.54);
    expect(g).toBeGreaterThanOrEqual(0);
    expect(g).toBeLessThan(360);
  });
});

describe('stepAlong', () => {
  it('moves north for bearing 0 and east for bearing 90', () => {
    const p = { e: 1000, n: 1000 };
    const north = stepAlong(p, 0, 100);
    expect(north.e).toBeCloseTo(1000);
    expect(north.n).toBeCloseTo(1100);
    const east = stepAlong(p, 90, 100);
    expect(east.e).toBeCloseTo(1100);
    expect(east.n).toBeCloseTo(1000);
  });
});

describe('fromBNG', () => {
  it('round-trips with toBNG to within a centimetre', () => {
    const { lat, lon } = fromBNG({ e: 497800, n: 371800 });
    const back = toBNG(lat, lon);
    expect(back.e).toBeCloseTo(497800, 1);
    expect(back.n).toBeCloseTo(371800, 1);
  });
});
