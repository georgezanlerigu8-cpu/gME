import { describe, it, expect } from 'vitest';
import { buildRouteGraph, findRoute } from './routing';
import { CLASS, FLAG, type Roads, type RoadEdge } from './roadData';
import type { ElevationGrid } from './elevation';
import type { GridPoint } from './geo';

const BOTH = FLAG.bikeForward | FLAG.bikeBackward;

/** A small road map: nodes by name, straight edges between them. */
function makeRoads(
  nodes: Record<string, [number, number]>,
  edges: { a: string; b: string; cls?: number; flags?: number; name?: string; via?: [number, number][] }[],
): { roads: Roads; at: (k: string) => GridPoint } {
  const keys = Object.keys(nodes);
  const pts = keys.map((k) => ({ e: nodes[k]![0], n: nodes[k]![1] }));
  const roadEdges: RoadEdge[] = edges.map((x) => {
    const points = [pts[keys.indexOf(x.a)]!, ...(x.via ?? []).map(([e, n]) => ({ e, n })), pts[keys.indexOf(x.b)]!];
    let lengthM = 0;
    for (let i = 1; i < points.length; i++) lengthM += Math.hypot(points[i]!.e - points[i - 1]!.e, points[i]!.n - points[i - 1]!.n);
    return {
      from: keys.indexOf(x.a),
      to: keys.indexOf(x.b),
      cls: x.cls ?? CLASS.minor,
      flags: x.flags ?? BOTH,
      name: x.name ?? null,
      points,
      lengthM,
    };
  });
  return { roads: { nodes: pts, edges: roadEdges, names: [], areas: [] }, at: (k) => pts[keys.indexOf(k)]! };
}

/** Height posts every 50 m over a 3 km square, from a height function. */
function makeGrid(h: (e: number, n: number) => number): ElevationGrid {
  const cols = 61;
  const rows = 61;
  const data = new Int16Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) data[r * cols + c] = Math.round(h(c * 50, r * 50) * 10);
  return { meta: { originE: 0, originN: 0, cellSize: 50, cols, rows, noData: -32768, unit: 'dm' }, data };
}
const flat = makeGrid(() => 10);

describe('findRoute on a flat map', () => {
  it('takes the shorter of two roads', () => {
    const { roads, at } = makeRoads(
      { S: [100, 100], T: [1100, 100], M: [600, 600] },
      [
        { a: 'S', b: 'T', name: 'Short Road' },
        { a: 'S', b: 'M', name: 'Long Way' },
        { a: 'M', b: 'T', name: 'Long Way' },
      ],
    );
    const r = findRoute(buildRouteGraph(roads, flat), at('S'), at('T'), 'fastest')!;
    expect(r.lengthM).toBeCloseTo(1000, 0);
    expect(r.legs.map((l) => l.name)).toEqual(['Short Road']);
    expect(r.climbM).toBe(0);
  });

  it('never rides the wrong way down a one-way street', () => {
    const { roads, at } = makeRoads(
      { S: [100, 100], T: [1100, 100], M: [600, 600] },
      [
        { a: 'T', b: 'S', flags: FLAG.bikeForward, name: 'One Way' }, // only from T to S
        { a: 'S', b: 'M' },
        { a: 'M', b: 'T' },
      ],
    );
    const g = buildRouteGraph(roads, flat);
    expect(findRoute(g, at('S'), at('T'), 'fastest')!.lengthM).toBeGreaterThan(1300);
    expect(findRoute(g, at('T'), at('S'), 'fastest')!.lengthM).toBeCloseTo(1000, 0);
  });

  it('never uses a path where cycling is not allowed', () => {
    const { roads, at } = makeRoads(
      { S: [100, 100], T: [1100, 100], M: [600, 600] },
      [
        { a: 'S', b: 'T', cls: CLASS.path, flags: 0, name: 'Footpath' },
        { a: 'S', b: 'M' },
        { a: 'M', b: 'T' },
      ],
    );
    const r = findRoute(buildRouteGraph(roads, flat), at('S'), at('T'), 'fastest')!;
    expect(r.legs.some((l) => l.name === 'Footpath')).toBe(false);
  });

  it('starts and ends part-way along a road', () => {
    const { roads } = makeRoads({ A: [100, 100], B: [1100, 100] }, [{ a: 'A', b: 'B', name: 'Long Road' }]);
    const r = findRoute(buildRouteGraph(roads, flat), { e: 300, n: 120 }, { e: 800, n: 90 }, 'fastest')!;
    expect(r.lengthM).toBeCloseTo(500, 0);
    expect(r.points[0]).toEqual({ e: 300, n: 100 });
    expect(r.points[r.points.length - 1]).toEqual({ e: 800, n: 100 });
  });

  it('goes backwards along a road when the destination is behind', () => {
    const { roads } = makeRoads({ A: [100, 100], B: [1100, 100] }, [{ a: 'A', b: 'B' }]);
    const r = findRoute(buildRouteGraph(roads, flat), { e: 800, n: 100 }, { e: 300, n: 100 }, 'fastest')!;
    expect(r.lengthM).toBeCloseTo(500, 0);
  });

  it('gives up when there is no way through', () => {
    const { roads } = makeRoads(
      { A: [100, 100], B: [600, 100], C: [1500, 1500], D: [2000, 1500] },
      [
        { a: 'A', b: 'B' },
        { a: 'C', b: 'D' },
      ],
    );
    expect(findRoute(buildRouteGraph(roads, flat), { e: 100, n: 100 }, { e: 2000, n: 1500 }, 'fastest')).toBeNull();
  });
});

describe('fastest and easiest', () => {
  // A road over a 30 m hump (10% each side) against a flat road round it that is over twice as long.
  const hill = makeGrid((e, n) => (n < 400 ? 10 + Math.max(0, 30 - Math.abs(e - 600) / 10) : 10));
  const { roads, at } = makeRoads(
    { S: [300, 100], T: [900, 100], L: [300, 1100], R: [900, 1100] },
    [
      { a: 'S', b: 'T', name: 'Hump Hill' },
      { a: 'S', b: 'L', name: 'Flat Lane' },
      { a: 'L', b: 'R', name: 'Flat Lane' },
      { a: 'R', b: 'T', name: 'Flat Lane' },
    ],
  );
  const g = buildRouteGraph(roads, hill);

  it('fastest goes over the hill, easiest goes round it', () => {
    const fast = findRoute(g, at('S'), at('T'), 'fastest')!;
    const easy = findRoute(g, at('S'), at('T'), 'easiest')!;
    expect(fast.legs.map((l) => l.name)).toEqual(['Hump Hill']);
    expect(easy.legs.map((l) => l.name)).toEqual(['Flat Lane']);
    expect(fast.climbM).toBeGreaterThan(25);
    expect(fast.steepestPct).toBeGreaterThanOrEqual(9);
    expect(easy.climbM).toBe(0);
    expect(easy.timeS).toBeGreaterThan(fast.timeS);
  });

  it('easiest keeps off busy main roads when a quiet one is not much longer', () => {
    const { roads: r2, at: at2 } = makeRoads(
      { S: [100, 100], T: [1100, 100], M: [600, 500] },
      [
        { a: 'S', b: 'T', cls: CLASS.major, name: 'A15' },
        { a: 'S', b: 'M', name: 'Quiet Road' },
        { a: 'M', b: 'T', name: 'Quiet Road' },
      ],
    );
    const g2 = buildRouteGraph(r2, flat);
    expect(findRoute(g2, at2('S'), at2('T'), 'fastest')!.legs.map((l) => l.name)).toEqual(['A15']);
    expect(findRoute(g2, at2('S'), at2('T'), 'easiest')!.legs.map((l) => l.name)).toEqual(['Quiet Road']);
  });
});
