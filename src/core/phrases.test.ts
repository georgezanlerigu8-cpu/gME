import { describe, it, expect } from 'vitest';
import { startPhrase, changePhrase, offMapPhrase, changeKind, roundToTen } from './phrases';

describe('phrases', () => {
  it('start', () => {
    expect(startPhrase({ left: 2, right: 5 })).toBe('Set left 2, right 5.');
  });

  it('climb', () => {
    expect(changePhrase('climb', 100, { left: 1, right: 3 })).toBe(
      'Hill in 100 metres. Change to left 1, right 3.',
    );
  });

  it('downhill', () => {
    expect(changePhrase('downhill', 100, { left: 3, right: 6 })).toBe(
      'Downhill in 100 metres. Change to left 3, right 6.',
    );
  });

  it('easier ground', () => {
    expect(changePhrase('easier', 100, { left: 2, right: 5 })).toBe(
      'Easier ground in 100 metres. Change to left 2, right 5.',
    );
  });

  it('under 30 m says "now"', () => {
    expect(changePhrase('climb', 29, { left: 1, right: 3 })).toBe('Change to left 1, right 3 now.');
    expect(changePhrase('climb', 0, { left: 1, right: 3 })).toBe('Change to left 1, right 3 now.');
  });

  it('rounds distance to the nearest 10 m', () => {
    expect(roundToTen(94)).toBe(90);
    expect(roundToTen(95)).toBe(100);
    expect(changePhrase('climb', 64, { left: 1, right: 3 })).toBe(
      'Hill in 60 metres. Change to left 1, right 3.',
    );
  });

  it('tells the rider to ease off for a front (left shifter) change', () => {
    expect(changePhrase('climb', 100, { left: 1, right: 3 }, true)).toBe(
      'Hill in 100 metres. Ease off, change to left 1, right 3.',
    );
    expect(changePhrase('climb', 10, { left: 1, right: 3 }, true)).toBe('Ease off, change to left 1, right 3 now.');
  });

  it('off map', () => {
    expect(offMapPhrase()).toBe("You're outside the Lincoln map, gear tips paused.");
  });
});

describe('changeKind', () => {
  it('is downhill when heading into a descent', () => {
    expect(changeKind('flat', 'descent')).toBe('downhill');
  });
  it('is climb when the ground gets steeper', () => {
    expect(changeKind('flat', 'steep')).toBe('climb');
  });
  it('is easier when the ground eases but is not a descent', () => {
    expect(changeKind('steep', 'gentle')).toBe('easier');
    expect(changeKind('descent', 'flat')).toBe('climb');
  });
});
