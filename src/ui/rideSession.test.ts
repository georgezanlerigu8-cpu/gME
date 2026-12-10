import { describe, it, expect, vi } from 'vitest';
import { RideSession } from './rideSession';
import { Speaker } from '../platform/speech';
import { ScreenKeeper } from '../platform/wakeLock';
import type { Fix } from '../core/coach';
import { DEFAULT_BIKE } from '../core/gears';
import { BEGINNER_SPEEDS_KMH } from '../core/slope';
import { NO_DATA, type ElevationGrid } from '../core/elevation';
import { fromBNG } from '../core/geo';

function flatGrid(): ElevationGrid {
  const cols = 41, rows = 41;
  return {
    meta: { originE: 497000, originN: 371000, cellSize: 50, cols, rows, noData: NO_DATA, unit: 'dm' },
    data: new Int16Array(cols * rows).fill(100),
  };
}

function setup(grid: ElevationGrid | null) {
  const spoken: string[] = [];
  const speaker = new Speaker(
    { speak: (u) => spoken.push(u.text), cancel: () => {}, getVoices: () => [] },
    (text) => ({ text }) as SpeechSynthesisUtterance,
  );
  const keeper = new ScreenKeeper(null, null);
  let push: (f: Fix) => void = () => {};
  const stop = vi.fn();
  let t = 0;
  const s = new RideSession(
    { speaker, keeper, watch: (onFix) => ((push = onFix), stop), now: () => t },
    grid,
    DEFAULT_BIKE,
    BEGINNER_SPEEDS_KMH,
  );
  return { s, spoken, stop, push: (f: Fix) => push(f), tick: (ms: number) => (t = ms) };
}

const fix = (e: number, t: number): Fix => {
  const { lat, lon } = fromBNG({ e, n: 371500 });
  return { t, lat, lon, accuracyM: 5, speedMps: 4, headingDeg: 90 };
};

describe('RideSession', () => {
  it('stays ended: a screen lock that lets go after a moment (as on iPhone) does not bring the ride back', async () => {
    const spoken: string[] = [];
    const speaker = new Speaker(
      { speak: (u) => spoken.push(u.text), cancel: () => {}, getVoices: () => [] },
      (text) => ({ text }) as SpeechSynthesisUtterance,
    );
    // A real screen lock: asking and letting go both take a moment.
    const sentinel = { released: false, release: () => new Promise<void>((r) => setTimeout(() => ((sentinel.released = true), r()), 5)) };
    const keeper = new ScreenKeeper({ request: () => Promise.resolve(sentinel) }, null);
    let push: (f: Fix) => void = () => {};
    const s = new RideSession(
      { speaker, keeper, watch: (onFix) => ((push = onFix), () => {}), now: () => 0 },
      flatGrid(),
      DEFAULT_BIKE,
      BEGINNER_SPEEDS_KMH,
    );
    const changes = vi.fn();
    s.onChange = changes;
    s.start();
    await new Promise((r) => setTimeout(r, 10));
    expect(s.view.wake).toBe('on');

    s.finish();
    changes.mockClear();
    await new Promise((r) => setTimeout(r, 20));
    push(fix(497300, 1000)); // a late GPS reading after the ride ended
    expect(changes).not.toHaveBeenCalled();
  });

  it('speaks the starting gear straight away (inside the tap)', () => {
    const { s, spoken } = setup(flatGrid());
    s.start();
    expect(spoken).toEqual(['Set left 2, right 4.']);
  });

  it('reports missing wake lock so the banner shows', async () => {
    const { s } = setup(flatGrid());
    s.start();
    await Promise.resolve();
    expect(s.view.wake).toBe('unsupported');
  });

  it('adds up distance and saves a ride record', () => {
    const { s, push, tick, stop } = setup(flatGrid());
    s.start();
    push(fix(497300, 0));
    tick(25_000);
    push(fix(497400, 25_000));
    tick(60_000);
    const ride = s.finish();
    expect(stop).toHaveBeenCalled();
    expect(ride.distanceM).toBe(100);
    expect(ride.durationS).toBe(60);
  });

  it('still runs without hill data', () => {
    const { s, spoken } = setup(null);
    s.start();
    expect(s.view.hillDataOk).toBe(false);
    expect(spoken[0]).toMatch(/gear tips are off/);
  });
});
