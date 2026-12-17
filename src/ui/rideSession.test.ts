import { describe, it, expect, vi } from 'vitest';
import { RideSession, type RideDeps } from './rideSession';
import { Speaker } from '../platform/speech';
import { ScreenKeeper } from '../platform/wakeLock';
import type { Fix } from '../core/coach';
import { DEFAULT_BIKE } from '../core/gears';
import { BEGINNER_SPEEDS_KMH } from '../core/slope';
import { NO_DATA, type ElevationGrid } from '../core/elevation';
import { fromBNG, type GridPoint } from '../core/geo';
import type { RouteOption } from '../core/planner';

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

/** Flat ground around the test streets. */
function flatRoute(): ElevationGrid {
  const cols = 41;
  return {
    meta: { originE: 497000, originN: 371000, cellSize: 50, cols, rows: cols, noData: NO_DATA, unit: 'dm' },
    data: new Int16Array(cols * cols).fill(100),
  };
}

const N = 371500;
const pt = (e: number, n: number) => ({ e, n });

/** East 400 m along Long Road, then left (north) up Up Street for 300 m. */
function option(start: GridPoint = pt(497000, N)): RouteOption {
  const turn = pt(497400, N);
  const end = pt(497400, N + 300);
  const first = turn.e - start.e;
  return {
    route: {
      mode: 'easiest',
      points: [start, turn, end],
      legs: [],
      lengthM: first + 300,
      timeS: 200,
      easyCost: 0,
      hillCost: 0,
      busyM: 0,
      climbM: 0,
      steepestPct: 0,
    },
    steps: [
      { atM: 0, kind: 'depart', text: 'Head along Long Road' },
      { atM: first, kind: 'left', text: 'Turn left onto Up Street' },
      { atM: first + 300, kind: 'arrive', text: 'Arrive at the Castle' },
    ],
    profile: null,
    startGear: { left: 2, right: 4 },
  };
}

function setupRoute(replan: (from: GridPoint) => RouteOption | null = () => null) {
  let clock = 1_000_000;
  let feed: (f: Fix) => void = () => {};
  const said: string[] = [];
  const speaker = new Speaker(null);
  speaker.say = (t: string) => {
    said.push(t);
    return true;
  };
  const deps: RideDeps = {
    speaker,
    keeper: new ScreenKeeper(null, null),
    watch: (onFix) => {
      feed = onFix;
      return () => {};
    },
    now: () => clock,
  };
  const replanSpy = vi.fn(replan);
  const s = new RideSession(deps, flatRoute(), DEFAULT_BIKE, BEGINNER_SPEEDS_KMH, null, {
    option: option(),
    destination: 'the Castle',
    replan: replanSpy,
  });
  const at = (e: number, n: number, dtS = 2, heading = 90) => {
    clock += dtS * 1000;
    const { lat, lon } = fromBNG({ e, n });
    feed({ t: clock, lat, lon, accuracyM: 5, speedMps: 4, headingDeg: heading });
  };
  return { s, said, at, replanSpy };
}

describe('riding a planned route', () => {
  it('starts with the gear and the first direction', () => {
    const { s, said } = setupRoute();
    s.start();
    expect(said).toEqual(['Set left 2, right 4. Head along Long Road.']);
    expect(s.view.route?.destination).toBe('the Castle');
  });

  it('shows the next direction and how far it is, and calls the turn', () => {
    const { s, said, at } = setupRoute();
    s.start();
    at(497100, N);
    expect(s.view.route?.next).toBe('Turn left onto Up Street');
    expect(s.view.route?.distanceM).toBe(300);
    at(497260, N, 10);
    expect(said[said.length - 1]).toBe('In 140 metres, turn left onto Up Street.');
    at(497380, N, 30);
    expect(said[said.length - 1]).toBe('Turn left onto Up Street now.');
  });

  it('finds a new way when you leave the route, and follows it', () => {
    const { s, said, at, replanSpy } = setupRoute((from) => option(pt(Math.round(from.e), N)));
    s.start();
    at(497100, N);
    at(497150, N + 80, 2, 0);
    at(497150, N + 90, 2, 0);
    expect(replanSpy).not.toHaveBeenCalled();
    at(497150, N + 100, 2, 0);
    expect(replanSpy).toHaveBeenCalledOnce();
    expect(said[said.length - 1]).toBe('New route. Head along Long Road.');
    expect(s.view.route?.offRoute).toBe(false);
  });

  it('says so if there is no new way, and keeps going', () => {
    const { s, said, at } = setupRoute(() => null);
    s.start();
    at(497100, N);
    for (let i = 0; i < 3; i++) at(497150, N + 80 + i * 10, 2, 0);
    expect(said[said.length - 1]).toBe("You're off the route and I couldn't find a new way from here.");
    expect(s.view.route?.offRoute).toBe(true);
  });

  it('says when you have arrived', () => {
    const { s, said, at } = setupRoute();
    s.start();
    at(497300, N);
    at(497400, N + 100, 30, 0);
    at(497400, N + 290, 30, 0);
    expect(said[said.length - 1]).toBe("You've arrived at the Castle.");
    expect(s.view.route?.arrived).toBe(true);
  });
});
