import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodeRoads, type RoadFile } from './roadData';
import { parseElevation, type ElevationMeta } from './elevation';
import { buildRouteGraph, findRoute } from './routing';
import { hillier, makePlanner } from './planner';
import { DEFAULT_BIKE } from './gears';
import { toBNG } from './geo';

// The real Lincoln road and height files the app ships with.
const roads = decodeRoads(JSON.parse(readFileSync('public/data/roads.json', 'utf8')) as RoadFile);
const meta = JSON.parse(readFileSync('public/data/elevation.json', 'utf8')) as ElevationMeta;
const bin = readFileSync('public/data/elevation.bin');
const grid = parseElevation(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const graph = buildRouteGraph(roads, grid);

// Places checked against OpenStreetMap.
const BRAYFORD = toBNG(53.229, -0.5473);
const BAILGATE = toBNG(53.2363, -0.539);
const STATION = toBNG(53.2261, -0.5398);
const CATHEDRAL = toBNG(53.2343, -0.5362);

const steepStreets = ['steep hill', 'spring hill', 'drury lane', 'michaelgate'];
const usesSteepStreet = (names: (string | null)[]) => names.some((n) => n && steepStreets.includes(n.toLowerCase()));

describe('routes across real Lincoln', () => {
  it('finds both routes from Brayford up to Bailgate', () => {
    const fast = findRoute(graph, BRAYFORD, BAILGATE, 'fastest')!;
    const easy = findRoute(graph, BRAYFORD, BAILGATE, 'easiest')!;
    expect(fast).not.toBeNull();
    expect(easy).not.toBeNull();
    expect(fast.timeS).toBeLessThanOrEqual(easy.timeS);
    expect(fast.lengthM).toBeGreaterThan(1000);
    expect(fast.lengthM).toBeLessThan(4000);
    // Bailgate is about 50–60 m above Brayford, so both routes climb at least that.
    expect(fast.climbM).toBeGreaterThan(40);
  });

  it('the Easiest route up the hill avoids the very steep streets', () => {
    const easy = findRoute(graph, BRAYFORD, BAILGATE, 'easiest')!;
    expect(usesSteepStreet(easy.legs.map((l) => l.name))).toBe(false);
    const fromStation = findRoute(graph, STATION, CATHEDRAL, 'easiest')!;
    expect(usesSteepStreet(fromStation.legs.map((l) => l.name))).toBe(false);
  });

  it('the Easiest route is never steeper, over 100 m, than the walk-it threshold of 15%', () => {
    for (const [a, b] of [
      [BRAYFORD, BAILGATE],
      [STATION, CATHEDRAL],
    ] as const) {
      expect(findRoute(graph, a, b, 'easiest')!.steepestPct).toBeLessThan(15);
    }
  });

  it('never offers an Easiest route that is hillier than the Fastest', () => {
    const planner = makePlanner(roads, [], grid, DEFAULT_BIKE, null);
    for (const [a, b] of [
      [BRAYFORD, CATHEDRAL],
      [STATION, CATHEDRAL],
      [BRAYFORD, BAILGATE],
    ] as const) {
      const plan = planner.plan(a, b, 'there')!;
      expect(hillier(plan.easiest.route, plan.fastest.route)).toBe(false);
    }
  });
});
