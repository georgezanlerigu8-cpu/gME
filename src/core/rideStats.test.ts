import { describe, it, expect } from 'vitest';
import { RideTracker, startOfWeek, summariseWeek } from './rideStats';

describe('RideTracker', () => {
  it('adds up distance', () => {
    const t = new RideTracker();
    t.add({ e: 0, n: 0 }, null);
    t.add({ e: 30, n: 40 }, null);
    t.add({ e: 30, n: 140 }, null);
    expect(t.distanceM).toBeCloseTo(150);
  });

  it('counts climbing but ignores tiny wobbles and descents', () => {
    const t = new RideTracker();
    for (const h of [10, 10.4, 10.1, 10.5, 15, 12, 20]) t.add({ e: 0, n: 0 }, h);
    // 10 → 15 (+5), dip to 12, 12 → 20 (+8)
    expect(t.climbM).toBeCloseTo(13);
  });
});

describe('weekly summary', () => {
  it('weeks start on Monday', () => {
    const wed = new Date(2026, 11, 9, 15, 0); // Wed 9 Dec 2026
    const mon = startOfWeek(wed);
    expect(mon.getDay()).toBe(1);
    expect(mon.getDate()).toBe(7);
    expect(startOfWeek(new Date(2026, 11, 13, 10)).getDate()).toBe(7); // Sunday
  });

  it('only counts this week', () => {
    const now = new Date(2026, 11, 10, 12);
    const r = (d: Date, s: number, c: number) => ({ id: d.toISOString(), startedAt: d.toISOString(), durationS: s, distanceM: 1, climbM: c });
    const sum = summariseWeek(
      [r(new Date(2026, 11, 8, 8), 1200, 40), r(new Date(2026, 11, 9, 8), 1800, 60), r(new Date(2026, 11, 3, 8), 999, 999)],
      now,
    );
    expect(sum).toEqual({ rides: 2, minutes: 50, climbM: 100 });
  });

  it('is zero with no rides', () => {
    expect(summariseWeek([], new Date())).toEqual({ rides: 0, minutes: 0, climbM: 0 });
  });
});
