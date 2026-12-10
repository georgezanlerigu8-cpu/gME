import { describe, it, expect } from 'vitest';
import { springAt, springEasing, settleTime } from './spring';

describe('spring', () => {
  it('starts at 0 and settles at 1', () => {
    expect(springAt(0)).toBeCloseTo(0);
    expect(springAt(2)).toBeCloseTo(1, 3);
  });

  it('overshoots a little with the default (slightly bouncy) settings', () => {
    let peak = 0;
    for (let t = 0; t < 1; t += 0.005) peak = Math.max(peak, springAt(t));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.1);
  });

  it('settles in well under a second', () => {
    expect(settleTime()).toBeLessThan(0.8);
  });

  it('builds a CSS linear() easing that ends at 1', () => {
    const { easing, durationMs } = springEasing();
    expect(easing.startsWith('linear(0, ')).toBe(true);
    expect(easing.endsWith(', 1)')).toBe(true);
    expect(durationMs).toBeGreaterThan(100);
  });
});
