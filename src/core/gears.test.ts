import { describe, it, expect } from 'vitest';
import {
  DEFAULT_BIKE,
  allGears,
  allowedGears,
  isCrossChained,
  metresPerPedalTurn,
  gearLabel,
  sameGear,
} from './gears';

describe('default bike setup', () => {
  it('has 3 front rings and 8 rear cogs, marked unverified', () => {
    expect(DEFAULT_BIKE.front).toEqual([28, 38, 48]);
    expect(DEFAULT_BIKE.rear).toEqual([32, 28, 24, 21, 18, 16, 14, 11]);
    expect(DEFAULT_BIKE.wheelCircumferenceM).toBe(2.18);
    expect(DEFAULT_BIKE.verified).toBe(false);
  });
});

describe('cross-chaining', () => {
  it('blocks left 1 with the two smallest rear cogs (right 7 and 8)', () => {
    expect(isCrossChained(DEFAULT_BIKE, { left: 1, right: 7 })).toBe(true);
    expect(isCrossChained(DEFAULT_BIKE, { left: 1, right: 8 })).toBe(true);
    expect(isCrossChained(DEFAULT_BIKE, { left: 1, right: 6 })).toBe(false);
  });

  it('blocks left 3 with the two largest rear cogs (right 1 and 2)', () => {
    expect(isCrossChained(DEFAULT_BIKE, { left: 3, right: 1 })).toBe(true);
    expect(isCrossChained(DEFAULT_BIKE, { left: 3, right: 2 })).toBe(true);
    expect(isCrossChained(DEFAULT_BIKE, { left: 3, right: 3 })).toBe(false);
  });

  it('never blocks the middle ring', () => {
    for (let r = 1; r <= 8; r++) expect(isCrossChained(DEFAULT_BIKE, { left: 2, right: r })).toBe(false);
  });

  it('follows cog size, not shifter number, when the rear is numbered the other way', () => {
    const reversed = { ...DEFAULT_BIKE, rear: [...DEFAULT_BIKE.rear].reverse() };
    // Now right 1 = 11T (smallest), so left 1 + right 1 is cross-chained.
    expect(isCrossChained(reversed, { left: 1, right: 1 })).toBe(true);
    expect(isCrossChained(reversed, { left: 1, right: 8 })).toBe(false);
  });
});

describe('gear lists', () => {
  it('has 24 gears in total and 20 allowed', () => {
    expect(allGears(DEFAULT_BIKE)).toHaveLength(24);
    expect(allowedGears(DEFAULT_BIKE)).toHaveLength(20);
  });
});

describe('metresPerPedalTurn', () => {
  it('is wheel circumference × front teeth ÷ rear teeth', () => {
    // left 2 (38T), right 5 (18T): 2.18 × 38 / 18
    expect(metresPerPedalTurn(DEFAULT_BIKE, { left: 2, right: 5 })).toBeCloseTo(4.6022, 3);
  });
});

describe('labels', () => {
  it('formats as "left N, right M"', () => {
    expect(gearLabel({ left: 1, right: 3 })).toBe('left 1, right 3');
  });
  it('compares gears', () => {
    expect(sameGear({ left: 1, right: 3 }, { left: 1, right: 3 })).toBe(true);
    expect(sameGear({ left: 1, right: 3 }, { left: 1, right: 4 })).toBe(false);
  });
});
