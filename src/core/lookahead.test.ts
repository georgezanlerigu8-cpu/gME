import { describe, it, expect } from 'vitest';
import { type ElevationGrid, NO_DATA } from './elevation';
import { profileAhead, profileAlong, nextBandChange, warningDistanceM, SAMPLE_STEP_M, LOOKAHEAD_M } from './lookahead';

/** A grid that is flat for e < 1200, then climbs 8 m every 100 m (8%) eastwards. */
function rampGrid(): ElevationGrid {
  const cols = 21;
  const rows = 3;
  const data = new Int16Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const e = 1000 + c * 50;
      const h = e < 1200 ? 10 : 10 + (e - 1200) * 0.08;
      data[r * cols + c] = Math.round(h * 10);
    }
  }
  return { meta: { originE: 1000, originN: 0, cellSize: 50, cols, rows, noData: NO_DATA, unit: 'dm' }, data };
}

describe('profileAhead', () => {
  it('samples every 25 m out to 250 m', () => {
    expect(SAMPLE_STEP_M).toBe(25);
    expect(LOOKAHEAD_M).toBe(250);
    const prof = profileAhead(rampGrid(), { e: 1000, n: 50 }, 90);
    expect(prof).not.toBeNull();
    expect(prof!.map((s) => s.d)).toEqual([0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250]);
  });

  it('records height and slope', () => {
    const prof = profileAhead(rampGrid(), { e: 1000, n: 50 }, 90)!;
    expect(prof[0]!.h).toBeCloseTo(10);
    expect(prof[0]!.slopePct).toBeCloseTo(0);
    // 225→250 m is on the 8% ramp
    expect(prof[9]!.slopePct).toBeCloseTo(8);
  });

  it('stops at the edge of the data', () => {
    const prof = profileAhead(rampGrid(), { e: 1000, n: 50 }, 270);
    expect(prof).toBeNull();
  });
});

describe('profileAlong', () => {
  it('measures height at each point of a bendy path and remembers where each sample is', () => {
    const pts = [
      { e: 1000, n: 50 },
      { e: 1025, n: 50 },
      { e: 1025, n: 75 },
      { e: 1050, n: 75 },
    ];
    const prof = profileAlong(rampGrid(), pts, 25)!;
    expect(prof.map((s) => s.d)).toEqual([0, 25, 50, 75]);
    expect(prof[2]!.p).toEqual({ e: 1025, n: 75 });
    expect(prof[1]!.h).toBeCloseTo(prof[2]!.h); // that leg goes north, across the slope
  });

  it('stops at the edge of the data', () => {
    expect(profileAlong(rampGrid(), [{ e: 1000, n: 50 }, { e: -5000, n: 50 }], 25)).toBeNull();
  });
});

describe('nextBandChange', () => {
  it('finds where the flat road turns into a steep climb', () => {
    const prof = profileAhead(rampGrid(), { e: 1000, n: 50 }, 90)!;
    const ch = nextBandChange(prof);
    expect(ch).toEqual({ from: 'flat', to: 'steep', distanceM: 200 });
  });

  it('returns null when the ground does not change', () => {
    const prof = profileAhead(rampGrid(), { e: 1500, n: 50 }, 90)!;
    expect(nextBandChange(prof)).toBeNull();
  });
});

describe('warningDistanceM', () => {
  it('is at least 60 m', () => {
    expect(warningDistanceM(10)).toBe(60); // 2.8 m/s × 8 = 22 m
  });
  it('is speed × 8 seconds when faster', () => {
    expect(warningDistanceM(36)).toBeCloseTo(80); // 10 m/s × 8
  });
});
