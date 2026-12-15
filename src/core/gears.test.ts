import { describe, it, expect } from 'vitest';
import {
  leverMoves,
  leverText,
  DEFAULT_BIKE,
  CASSETTES,
  withCassette,
  cassetteLabel,
  isFrontShift,
  allGears,
  allowedGears,
  isCrossChained,
  metresPerPedalTurn,
  gearLabel,
  sameGear,
} from './gears';

describe('default bike setup', () => {
  it('matches the Carrera Crossfire 2 shop spec, marked unverified', () => {
    // Prowheel 48/38/28 chainset; Shimano CS-HG31 8-speed 11-34 cassette; 700×40c tyre.
    expect(DEFAULT_BIKE.front).toEqual([28, 38, 48]);
    expect(DEFAULT_BIKE.rear).toEqual([34, 28, 24, 21, 18, 15, 13, 11]);
    expect(DEFAULT_BIKE.wheelCircumferenceM).toBe(2.2);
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
    // left 2 (38T), right 5 (18T): 2.2 × 38 / 18
    expect(metresPerPedalTurn(DEFAULT_BIKE, { left: 2, right: 5 })).toBeCloseTo(4.6444, 3);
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

describe('cassettes', () => {
  it('offers the 11-34 shop spec and an 11-32 alternative, easiest first', () => {
    expect(CASSETTES.map((c) => c.label)).toEqual(['11–34', '11–32']);
    expect(CASSETTES[0]!.teeth).toEqual([34, 28, 24, 21, 18, 15, 13, 11]);
    expect(CASSETTES[1]!.teeth).toEqual([32, 28, 24, 21, 18, 15, 13, 11]);
  });

  it('keeps the rider\'s shifter numbering when swapping cassette', () => {
    const reversed = { ...DEFAULT_BIKE, rear: [...DEFAULT_BIKE.rear].reverse() };
    expect(withCassette(DEFAULT_BIKE, CASSETTES[1]!.teeth).rear).toEqual([32, 28, 24, 21, 18, 15, 13, 11]);
    expect(withCassette(reversed, CASSETTES[1]!.teeth).rear).toEqual([11, 13, 15, 18, 21, 24, 28, 32]);
  });

  it('names the cassette the bike has, or null for a custom one', () => {
    expect(cassetteLabel(DEFAULT_BIKE)).toBe('11–34');
    expect(cassetteLabel({ ...DEFAULT_BIKE, rear: [...DEFAULT_BIKE.rear].reverse() })).toBe('11–34');
    expect(cassetteLabel({ ...DEFAULT_BIKE, rear: [30, 28, 24, 21, 18, 15, 13, 11] })).toBeNull();
  });
});

describe('isFrontShift', () => {
  it('is true only when the left shifter changes', () => {
    expect(isFrontShift({ left: 2, right: 4 }, { left: 1, right: 1 })).toBe(true);
    expect(isFrontShift({ left: 2, right: 4 }, { left: 2, right: 1 })).toBe(false);
  });
});

describe('leverMoves', () => {
  it('names only the lever that has to move', () => {
    expect(leverMoves({ left: 2, right: 4 }, { left: 2, right: 1 })).toEqual([{ lever: 'right', to: 1 }]);
    expect(leverMoves({ left: 2, right: 4 }, { left: 1, right: 4 })).toEqual([{ lever: 'left', to: 1 }]);
  });

  it('puts the left lever first when both move', () => {
    expect(leverMoves({ left: 2, right: 4 }, { left: 1, right: 3 })).toEqual([
      { lever: 'left', to: 1 },
      { lever: 'right', to: 3 },
    ]);
  });

  it('has nothing to do when already in the gear', () => {
    expect(leverMoves({ left: 2, right: 4 }, { left: 2, right: 4 })).toEqual([]);
  });
});

describe('leverText', () => {
  it('reads as plain instructions', () => {
    expect(leverText([{ lever: 'right', to: 1 }])).toBe('right to 1');
    expect(leverText([{ lever: 'left', to: 1 }, { lever: 'right', to: 3 }])).toBe('left to 1, then right to 3');
  });
});
