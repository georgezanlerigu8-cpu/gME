import { describe, it, expect } from 'vitest';
import { slopeBand, BEGINNER_SPEEDS_KMH, SLOPE_BANDS } from './slope';

describe('slopeBand', () => {
  it.each([
    [-8, 'descent'],
    [-3.01, 'descent'],
    [-3, 'flat'],
    [0, 'flat'],
    [0.99, 'flat'],
    [1, 'gentle'],
    [2.5, 'gentle'],
    [3, 'moderate'],
    [5.9, 'moderate'],
    [6, 'steep'],
    [9.99, 'steep'],
    [10, 'verySteep'],
    [18, 'verySteep'],
  ] as const)('%s%% is %s', (pct, band) => {
    expect(slopeBand(pct)).toBe(band);
  });
});

describe('beginner target speeds', () => {
  it('match the brief', () => {
    expect(BEGINNER_SPEEDS_KMH).toEqual({
      descent: 22,
      flat: 16,
      gentle: 12,
      moderate: 9,
      steep: 7,
      verySteep: 5.5,
    });
  });
  it('has a speed for every band', () => {
    for (const b of SLOPE_BANDS) expect(BEGINNER_SPEEDS_KMH[b]).toBeGreaterThan(0);
  });
});
