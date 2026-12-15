import { describe, it, expect } from 'vitest';
import { greeting, partOfDay } from './greeting';

describe('greeting', () => {
  it.each([
    [5, 'Morning, ready to ride?'],
    [11, 'Morning, ready to ride?'],
    [12, 'Afternoon, ready to ride?'],
    [17, 'Afternoon, ready to ride?'],
    [18, 'Evening, ready to ride?'],
    [21, 'Evening, ready to ride?'],
    [22, 'Riding late? Lights on.'],
    [3, 'Riding late? Lights on.'],
  ])('%i:00 → %s', (h, g) => expect(greeting(h)).toBe(g));
});

describe('partOfDay', () => {
  it('names the part of the day for the Home header', () => {
    expect(partOfDay(7)).toBe('this morning');
    expect(partOfDay(13)).toBe('this afternoon');
    expect(partOfDay(19)).toBe('this evening');
    expect(partOfDay(23)).toBe('tonight');
    expect(partOfDay(3)).toBe('tonight');
  });
});
