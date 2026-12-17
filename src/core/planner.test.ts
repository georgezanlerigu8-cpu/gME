import { describe, it, expect } from 'vitest';
import { easiestReasons, hillier, makePlanner, pickEasiest, routeSummary } from './planner';
import type { Route } from './routing';
import { CLASS, FLAG, type Roads } from './roadData';
import type { ElevationGrid } from './elevation';
import { DEFAULT_BIKE, isCrossChained } from './gears';
import type { Place } from './placeData';

const BOTH = FLAG.bikeForward | FLAG.bikeBackward;
const pt = (e: number, n: number) => ({ e, n });
/** Two roads from S to T: a short main road, and a quiet road round the side. */
const roads: Roads = {
  nodes: [pt(100, 100), pt(1100, 100), pt(600, 500)],
  names: [],
  areas: [],
  edges: [
    { from: 0, to: 1, cls: CLASS.major, flags: BOTH, name: 'A15', points: [pt(100, 100), pt(1100, 100)], lengthM: 1000 },
    { from: 0, to: 2, cls: CLASS.minor, flags: BOTH, name: 'Quiet Road', points: [pt(100, 100), pt(600, 500)], lengthM: 640 },
    { from: 2, to: 1, cls: CLASS.minor, flags: BOTH, name: 'Quiet Road', points: [pt(600, 500), pt(1100, 100)], lengthM: 640 },
  ],
};
const cols = 41;
const grid: ElevationGrid = {
  meta: { originE: 0, originN: 0, cellSize: 50, cols, rows: cols, noData: -32768, unit: 'dm' },
  data: new Int16Array(cols * cols).fill(100),
};
const places: Place[] = [{ name: 'Lincoln Cathedral', kind: 'landmark', at: pt(1100, 120) }];

describe('makePlanner', () => {
  const planner = makePlanner(roads, places, grid, DEFAULT_BIKE, pt(100, 120));

  it('searches places, streets and Home', () => {
    expect(planner.search('cath').map((i) => i.name)).toEqual(['Lincoln Cathedral']);
    expect(planner.search('quiet').map((i) => i.name)).toEqual(['Quiet Road']);
    expect(planner.search('home')[0]!.kind).toBe('home');
  });

  it('plans a Fastest and an Easiest route with directions, a hill profile and a gear to start in', () => {
    const plan = planner.plan(pt(100, 100), pt(1100, 100), 'Lincoln Cathedral')!;
    expect(plan.fastest.route.legs.map((l) => l.name)).toEqual(['A15']);
    expect(plan.easiest.route.legs.map((l) => l.name)).toEqual(['Quiet Road']);
    expect(plan.same).toBe(false);
    expect(plan.easiest.steps.at(-1)!.text).toBe('Arrive at Lincoln Cathedral');
    expect(plan.fastest.profile!.length).toBeGreaterThan(30);
    expect(isCrossChained(DEFAULT_BIKE, plan.fastest.startGear)).toBe(false);
  });

  it('says when both routes are the same way', () => {
    const one = makePlanner({ ...roads, edges: [roads.edges[0]!] }, places, grid, DEFAULT_BIKE, null);
    expect(one.plan(pt(100, 100), pt(1100, 100), 'X')!.same).toBe(true);
  });

  it('returns null when there is no way there', () => {
    expect(planner.plan(pt(100, 100), pt(30000, 30000), 'Far away')).toBeNull();
  });
});

describe('routeSummary', () => {
  it('rounds to what a rider needs: minutes, km to one place, whole metres and %', () => {
    expect(routeSummary({ timeS: 905, lengthM: 2987, climbM: 73.6, steepestPct: 13.36 })).toEqual({
      minutes: 15,
      km: '3.0',
      climbM: 74,
      steepestPct: 13,
    });
    expect(routeSummary({ timeS: 10, lengthM: 40, climbM: 0, steepestPct: 0 }).minutes).toBe(1);
  });
});

const r = (over: Partial<Route>): Route => ({
  mode: 'fastest',
  points: [],
  legs: [],
  lengthM: 1000,
  timeS: 300,
  easyCost: 0,
  hillCost: 0,
  busyM: 0,
  climbM: 50,
  steepestPct: 10,
  ...over,
});

describe('choosing the Easiest route honestly', () => {
  it('counts a route as hillier when its steepest bit rounds higher or it climbs 10 m more', () => {
    expect(hillier(r({ steepestPct: 12.6 }), r({ steepestPct: 12.4 }))).toBe(true);
    expect(hillier(r({ steepestPct: 11.4 }), r({ steepestPct: 11.2 }))).toBe(false);
    expect(hillier(r({ climbM: 61 }), r({ climbM: 50 }))).toBe(true);
    expect(hillier(r({ climbM: 59 }), r({ climbM: 50 }))).toBe(false);
  });

  it('keeps the quiet-roads route when it is no hillier than the fastest', () => {
    const fast = r({ steepestPct: 16, busyM: 800 });
    const easy = r({ mode: 'easiest', steepestPct: 11, busyM: 0 });
    const gentle = r({ mode: 'gentlest', steepestPct: 10, busyM: 400 });
    expect(pickEasiest(fast, easy, () => gentle)).toBe(easy);
  });

  it('falls back to the hills-only route when dodging main roads made it hillier', () => {
    const fast = r({ climbM: 64, steepestPct: 11.2, busyM: 430 });
    const easy = r({ mode: 'easiest', climbM: 82, steepestPct: 11.5, busyM: 0 });
    const gentle = r({ mode: 'gentlest', climbM: 64, steepestPct: 11.2, busyM: 430 });
    expect(pickEasiest(fast, easy, () => gentle)).toBe(gentle);
  });

  it('says what the Easiest route gains, and only what is true', () => {
    const fast = r({ climbM: 76, steepestPct: 15.6, busyM: 600 });
    expect(easiestReasons(r({ climbM: 60, steepestPct: 11.2, busyM: 0 }), fast)).toEqual([
      'gentler hills',
      'less climbing',
      'fewer main roads',
    ]);
    expect(easiestReasons(r({ climbM: 79, steepestPct: 11.2, busyM: 550 }), fast)).toEqual(['gentler hills']);
    expect(easiestReasons(r({ climbM: 76, steepestPct: 15.6, busyM: 600 }), fast)).toEqual([]);
  });
});
