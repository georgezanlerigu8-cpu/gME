import { describe, it, expect } from 'vitest';
import { tyrePressurePsi, BIKE_WEIGHT_KG } from './tyre';

describe('tyrePressurePsi', () => {
  const range = { minPsi: 40, maxPsi: 70 };

  it('uses the bike weight of 15.4 kg', () => {
    expect(BIKE_WEIGHT_KG).toBe(15.4);
  });

  it('gives 55 PSI for an 80 kg rider when dry (brief example)', () => {
    expect(tyrePressurePsi({ riderKg: 80, wet: false, ...range })).toBe(55);
  });

  it('gives 50 PSI for an 80 kg rider when wet (brief example)', () => {
    expect(tyrePressurePsi({ riderKg: 80, wet: true, ...range })).toBe(50);
  });

  it('never goes below the tyre minimum', () => {
    expect(tyrePressurePsi({ riderKg: 30, wet: true, ...range })).toBe(40);
  });

  it('never goes above the tyre maximum', () => {
    expect(tyrePressurePsi({ riderKg: 200, wet: false, ...range })).toBe(70);
  });

  it('rounds to a whole number', () => {
    expect(Number.isInteger(tyrePressurePsi({ riderKg: 71.3, wet: false, ...range }))).toBe(true);
  });

  it('rejects a range where min is above max', () => {
    expect(() => tyrePressurePsi({ riderKg: 80, wet: false, minPsi: 70, maxPsi: 40 })).toThrow();
  });
});
