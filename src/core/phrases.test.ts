import { describe, it, expect } from 'vitest';
import { startPhrase, changePhrase, offMapPhrase, changeKind, roundToTen } from './phrases';

const L2R4 = { left: 2, right: 4 };

describe('phrases', () => {
  it('start names the whole gear, as there is nothing to change from yet', () => {
    expect(startPhrase({ left: 2, right: 5 })).toBe('Set left 2, right 5.');
  });

  it('names only the lever to move', () => {
    expect(changePhrase('climb', 100, L2R4, { left: 2, right: 1 })).toBe('Hill in 100 metres. Change right to 1.');
    expect(changePhrase('downhill', 100, L2R4, { left: 2, right: 6 })).toBe('Downhill in 100 metres. Change right to 6.');
    expect(changePhrase('easier', 100, { left: 2, right: 1 }, L2R4)).toBe('Easier ground in 100 metres. Change right to 4.');
  });

  it('says left first, then right, when both levers move', () => {
    expect(changePhrase('climb', 100, L2R4, { left: 1, right: 3 }, true)).toBe(
      'Hill in 100 metres. Ease off, change left to 1, then right to 3.',
    );
  });

  it('under 30 m says "now"', () => {
    expect(changePhrase('climb', 29, L2R4, { left: 2, right: 2 })).toBe('Change right to 2 now.');
    expect(changePhrase('climb', 0, L2R4, { left: 1, right: 3 }, true)).toBe('Ease off, change left to 1, then right to 3 now.');
  });

  it('rounds distance to the nearest 10 m', () => {
    expect(roundToTen(94)).toBe(90);
    expect(roundToTen(95)).toBe(100);
    expect(changePhrase('climb', 64, L2R4, { left: 2, right: 2 })).toBe('Hill in 60 metres. Change right to 2.');
  });

  it('off map', () => {
    expect(offMapPhrase()).toBe("You're outside the Lincoln map, gear tips paused.");
  });

  it('kinds', () => {
    expect(changeKind('flat', 'steep')).toBe('climb');
    expect(changeKind('flat', 'descent')).toBe('downhill');
    expect(changeKind('steep', 'flat')).toBe('easier');
  });
});
