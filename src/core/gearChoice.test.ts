import { describe, it, expect } from 'vitest';
import { DEFAULT_BIKE, isCrossChained } from './gears';
import { targetMetresPerTurn, bestGear, recommendGear, gearGuide, TARGET_CADENCE_RPM } from './gearChoice';
import { BEGINNER_SPEEDS_KMH, SLOPE_BANDS } from './slope';

describe('targetMetresPerTurn', () => {
  it('is speed in metres per minute divided by 70 rpm', () => {
    expect(TARGET_CADENCE_RPM).toBe(70);
    // 16 km/h = 266.67 m/min, ÷ 70 = 3.81 m
    expect(targetMetresPerTurn(16)).toBeCloseTo(3.8095, 3);
  });
});

describe('bestGear', () => {
  it('stays on the current front ring when a gear there is within 15%', () => {
    // flat target 3.81 m; left 2 right 4 = 2.2 × 38 / 21 = 3.981 m (4.5% off) beats left 1 right 6 (4.107 m).
    expect(bestGear(DEFAULT_BIKE, targetMetresPerTurn(16), 2)).toEqual({ left: 2, right: 4 });
  });

  it('switches front ring when nothing on the current ring is within 15%', () => {
    // very steep target 1.31 m — lowest gear is left 1 right 1
    expect(bestGear(DEFAULT_BIKE, targetMetresPerTurn(5.5), 2)).toEqual({ left: 1, right: 1 });
  });

  it('picks the closest gear overall with no current ring', () => {
    // moderate target 2.143 m; left 1 right 2 = 2.2 × 28 / 28 = 2.2 m (2.7% off)
    expect(bestGear(DEFAULT_BIKE, targetMetresPerTurn(9))).toEqual({ left: 1, right: 2 });
  });

  it('never returns a cross-chained gear for any band from any ring', () => {
    for (const band of SLOPE_BANDS) {
      for (const ring of [1, 2, 3]) {
        const g = bestGear(DEFAULT_BIKE, targetMetresPerTurn(BEGINNER_SPEEDS_KMH[band]), ring);
        expect(isCrossChained(DEFAULT_BIKE, g)).toBe(false);
      }
    }
  });
});

describe('recommendGear', () => {
  it('suggests a change when the new gear differs by more than 8%', () => {
    const r = recommendGear(DEFAULT_BIKE, 'verySteep', { left: 2, right: 5 }, BEGINNER_SPEEDS_KMH);
    expect(r.change).toBe(true);
    expect(r.gear).toEqual({ left: 1, right: 1 });
  });

  it('keeps the current gear when the better gear is within 8%', () => {
    // flat best from left 2 is right 4 (3.981 m), which is the current gear → no change
    const r = recommendGear(DEFAULT_BIKE, 'flat', { left: 2, right: 4 }, BEGINNER_SPEEDS_KMH);
    expect(r.change).toBe(false);
    expect(r.gear).toEqual({ left: 2, right: 4 });
  });

  it('does not suggest a gear only a little different', () => {
    // gentle target 2.857 m; from left 2 right 2 (2.986 m, 4.5% off) there is nothing to gain
    const r = recommendGear(DEFAULT_BIKE, 'gentle', { left: 2, right: 2 }, BEGINNER_SPEEDS_KMH);
    expect(r.change).toBe(false);
  });
});

describe('gearGuide', () => {
  it('lists the 20 allowed gears from easiest to hardest with speed at 70 rpm', () => {
    const g = gearGuide(DEFAULT_BIKE);
    expect(g).toHaveLength(20);
    // Easiest: left 1, right 1 = 2.2 × 28 / 34 = 1.812 m per turn × 70 rpm = 7.6 km/h
    expect(g[0]!.gear).toEqual({ left: 1, right: 1 });
    expect(g[0]!.kmh).toBeCloseTo(7.6, 1);
    // Hardest: left 3, right 8 = 2.2 × 48 / 11 = 9.6 m × 70 = 40.3 km/h
    expect(g[19]!.gear).toEqual({ left: 3, right: 8 });
    expect(g[19]!.kmh).toBeCloseTo(40.3, 1);
    for (let i = 1; i < g.length; i++) expect(g[i]!.kmh).toBeGreaterThanOrEqual(g[i - 1]!.kmh);
  });
});
