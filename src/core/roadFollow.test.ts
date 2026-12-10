import { describe, it, expect } from 'vitest';
import type { GridPoint } from './geo';
import { CLASS, FLAG, type RoadEdge, type Roads } from './roadData';
import { indexRoads, pathAhead, snapToRoad, straightPath, SNAP_MAX_M } from './roadFollow';

const p = (e: number, n: number): GridPoint => ({ e, n });
const BOTH = FLAG.bikeForward | FLAG.bikeBackward;

function edge(from: number, to: number, points: GridPoint[], extra: Partial<RoadEdge> = {}): RoadEdge {
  let lengthM = 0;
  for (let i = 1; i < points.length; i++) lengthM += Math.hypot(points[i]!.e - points[i - 1]!.e, points[i]!.n - points[i - 1]!.n);
  return { from, to, cls: CLASS.minor, flags: BOTH, name: null, points, lengthM, ...extra };
}

/**
 *            C (1000,1400)
 *            |
 *   G ------ B ------ D        B is a crossroads at (1000,1100)
 *            |
 *            A (1000,1000)
 */
function crossroads(): Roads {
  const nodes = [p(1000, 1000), p(1000, 1100), p(1000, 1400), p(1300, 1100), p(700, 1100)];
  const [A, B, C, D, G] = nodes;
  return {
    nodes,
    names: [],
    areas: [],
    edges: [
      edge(0, 1, [A!, B!]),
      edge(1, 2, [B!, C!]),
      edge(1, 3, [B!, D!]),
      edge(4, 1, [G!, B!]),
    ],
  };
}

const dist = (a: GridPoint, b: GridPoint) => Math.hypot(a.e - b.e, a.n - b.n);

describe('straightPath', () => {
  it('gives a point every 25 m out to 250 m', () => {
    const pts = straightPath(p(0, 0), 90, 250, 25);
    expect(pts).toHaveLength(11);
    expect(pts[10]!.e).toBeCloseTo(250);
    expect(pts[10]!.n).toBeCloseTo(0);
  });
});

describe('snapToRoad', () => {
  const ix = indexRoads(crossroads());

  it('puts you on the nearest road going your way', () => {
    const s = snapToRoad(ix, p(1008, 1050), 0, null)!;
    expect(s.edge).toBe(0);
    expect(s.forward).toBe(true);
    expect(s.point.e).toBeCloseTo(1000);
    expect(s.point.n).toBeCloseTo(1050);
    expect(s.offM).toBeCloseTo(8);
  });

  it('knows when you ride a road backwards (south down A–B)', () => {
    const s = snapToRoad(ix, p(1003, 1050), 180, null)!;
    expect(s.edge).toBe(0);
    expect(s.forward).toBe(false);
  });

  it('ignores a road that runs across your direction', () => {
    expect(snapToRoad(ix, p(1008, 1050), 90, null)).toBeNull();
  });

  it(`gives up beyond ${SNAP_MAX_M} m`, () => {
    expect(snapToRoad(ix, p(1025, 1050), 0, null)).toBeNull();
  });

  it('does not flick between two roads side by side', () => {
    const nodes = [p(1000, 0), p(1000, 500), p(1010, 0), p(1010, 500)];
    const roads: Roads = { nodes, names: [], areas: [], edges: [edge(0, 1, [nodes[0]!, nodes[1]!]), edge(2, 3, [nodes[2]!, nodes[3]!])] };
    const two = indexRoads(roads);
    const first = snapToRoad(two, p(1003, 100), 0, null)!;
    expect(first.edge).toBe(0);
    // A little closer to the other road now, but not by much: stay put.
    expect(snapToRoad(two, p(1006, 120), 0, first)!.edge).toBe(0);
    // Clearly on the other road: move over.
    expect(snapToRoad(two, p(1009, 140), 0, first)!.edge).toBe(1);
  });

  it('prefers a road you can cycle over a slightly nearer footpath', () => {
    const nodes = [p(1000, 0), p(1000, 500), p(1006, 0), p(1006, 500)];
    const roads: Roads = {
      nodes,
      names: [],
      areas: [],
      edges: [edge(0, 1, [nodes[0]!, nodes[1]!], { cls: CLASS.path, flags: 0 }), edge(2, 3, [nodes[2]!, nodes[3]!])],
    };
    expect(snapToRoad(indexRoads(roads), p(1002, 100), 0, null)!.edge).toBe(1);
  });

  it('never snaps onto steps', () => {
    const nodes = [p(0, 0), p(0, 100)];
    const roads: Roads = { nodes, names: [], areas: [], edges: [edge(0, 1, [nodes[0]!, nodes[1]!], { cls: CLASS.steps })] };
    expect(snapToRoad(indexRoads(roads), p(2, 50), 0, null)).toBeNull();
  });
});

describe('pathAhead', () => {
  it('goes straight on at a crossroads', () => {
    const ix = indexRoads(crossroads());
    const s = snapToRoad(ix, p(1000, 1050), 0, null)!;
    const pts = pathAhead(ix, s, 250, 25);
    expect(pts).toHaveLength(11);
    expect(pts[0]).toEqual(p(1000, 1050));
    for (const q of pts) expect(q.e).toBeCloseTo(1000);
    expect(pts[10]!.n).toBeCloseTo(1300);
  });

  it('follows a bend in the road', () => {
    // North 100 m, then the road bends to due east.
    const nodes = [p(0, 0), p(0, 100), p(300, 100)];
    const roads: Roads = {
      nodes,
      names: [],
      areas: [],
      edges: [edge(0, 1, [nodes[0]!, nodes[1]!]), edge(1, 2, [nodes[1]!, p(30, 130), p(80, 130), nodes[2]!])],
    };
    const ix = indexRoads(roads);
    const pts = pathAhead(ix, snapToRoad(ix, p(0, 0), 0, null)!, 250, 25);
    expect(pts).toHaveLength(11);
    // Every step is 25 m along the road.
    // The last point is 250 m along the road: 100 north + 42.4 + 50 + the rest heading for (300,100).
    const last = pts[10]!;
    expect(last.e).toBeGreaterThan(130);
    expect(last.n).toBeGreaterThan(100);
    expect(last.n).toBeLessThan(130);
    for (let i = 1; i < pts.length; i++) expect(dist(pts[i - 1]!, pts[i]!)).toBeLessThanOrEqual(25.001);
  });

  it('takes the branch that is closest to straight on at a fork', () => {
    // From the south, a fork: 20° right or 70° left.
    const nodes = [p(0, 0), p(0, 100), p(34, 194), p(-94, 134)];
    const roads: Roads = {
      nodes,
      names: [],
      areas: [],
      edges: [edge(0, 1, [nodes[0]!, nodes[1]!]), edge(1, 3, [nodes[1]!, nodes[3]!]), edge(1, 2, [nodes[1]!, nodes[2]!])],
    };
    const ix = indexRoads(roads);
    const pts = pathAhead(ix, snapToRoad(ix, p(0, 10), 0, null)!, 150, 25);
    expect(pts[6]!.e).toBeGreaterThan(0); // went right
  });

  it('prefers a way you are allowed to cycle', () => {
    // Straight on is one-way against you (no bikes back); a 30° turn is fine.
    const nodes = [p(0, 0), p(0, 100), p(0, 300), p(100, 273)];
    const roads: Roads = {
      nodes,
      names: [],
      areas: [],
      edges: [
        edge(0, 1, [nodes[0]!, nodes[1]!]),
        edge(2, 1, [nodes[2]!, nodes[1]!], { flags: FLAG.bikeForward }),
        edge(1, 3, [nodes[1]!, nodes[3]!]),
      ],
    };
    const ix = indexRoads(roads);
    const pts = pathAhead(ix, snapToRoad(ix, p(0, 10), 0, null)!, 200, 25);
    expect(pts[8]!.e).toBeGreaterThan(20);
  });

  it('never doubles back: two left turns in a row are not "the road ahead"', () => {
    // North 100 m, left (west) 60 m, then the only way on is left again (south).
    const nodes = [p(0, 0), p(0, 100), p(-60, 100), p(-60, -100)];
    const roads: Roads = {
      nodes,
      names: [],
      areas: [],
      edges: [edge(0, 1, [nodes[0]!, nodes[1]!]), edge(1, 2, [nodes[1]!, nodes[2]!]), edge(2, 3, [nodes[2]!, nodes[3]!])],
    };
    const ix = indexRoads(roads);
    const pts = pathAhead(ix, snapToRoad(ix, p(0, 50), 0, null)!, 250, 25);
    // It follows the first left turn, then carries straight on west instead of heading back south.
    for (const q of pts) expect(q.n).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(pts[10]!.e).toBeLessThan(-100);
  });

  it('carries straight on past a dead end', () => {
    const nodes = [p(0, 0), p(0, 100)];
    const roads: Roads = { nodes, names: [], areas: [], edges: [edge(0, 1, [nodes[0]!, nodes[1]!])] };
    const ix = indexRoads(roads);
    const pts = pathAhead(ix, snapToRoad(ix, p(0, 50), 0, null)!, 250, 25);
    expect(pts).toHaveLength(11);
    expect(pts[10]!.e).toBeCloseTo(0);
    expect(pts[10]!.n).toBeCloseTo(300);
  });

  it('works going backwards along a road', () => {
    const ix = indexRoads(crossroads());
    const s = snapToRoad(ix, p(1000, 1350), 180, null)!; // riding south on B–C
    const pts = pathAhead(ix, s, 250, 25);
    expect(pts[2]!.n).toBeCloseTo(1300);
    expect(pts[10]!.n).toBeCloseTo(1100);
  });
});
