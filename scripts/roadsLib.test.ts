import { describe, it, expect } from 'vitest';
import {
  decodeOpl,
  parseOplWay,
  roadClass,
  bikeAccess,
  surfaceFlags,
  buildNetwork,
  simplify,
  areaKind,
  encodeAreas,
  FLAG,
  CLASS,
} from './roadsLib';
import { decodeRoads } from '../src/core/roadData';

describe('OPL parsing', () => {
  it('decodes %hex% escapes', () => {
    expect(decodeOpl('Steep%20%Hill')).toBe('Steep Hill');
    expect(decodeOpl('St%20%Peter%27%s')).toBe("St Peter's");
  });

  it('reads a way with tags and located nodes', () => {
    const w = parseOplWay(
      'w54185311 v19 dV c1 t2025-01-18T15:43:34Z i1 uX Tbicycle=yes,highway=pedestrian,name=Steep%20%Hill Nn268139853x-0.5384548y53.2325443,n324652513x-0.5384578y53.2325295',
    );
    expect(w).toEqual({
      id: 54185311,
      tags: { bicycle: 'yes', highway: 'pedestrian', name: 'Steep Hill' },
      nodes: [
        { id: 268139853, lon: -0.5384548, lat: 53.2325443 },
        { id: 324652513, lon: -0.5384578, lat: 53.2325295 },
      ],
    });
  });

  it('skips nodes without a location and ignores non-way lines', () => {
    expect(parseOplWay('n1 v1 x1y2')).toBeNull();
    const w = parseOplWay('w1 v1 Thighway=residential Nn1x-0.5y53.2,n2x,n3x-0.6y53.3');
    expect(w?.nodes.map((n) => n.id)).toEqual([1, 3]);
  });
});

describe('road classes', () => {
  it('groups OSM highway types and drops ones a map does not need', () => {
    expect(roadClass({ highway: 'primary' })).toBe(CLASS.major);
    expect(roadClass({ highway: 'trunk_link' })).toBe(CLASS.major);
    expect(roadClass({ highway: 'tertiary' })).toBe(CLASS.mid);
    expect(roadClass({ highway: 'residential' })).toBe(CLASS.minor);
    expect(roadClass({ highway: 'service' })).toBe(CLASS.service);
    expect(roadClass({ highway: 'cycleway' })).toBe(CLASS.cycleway);
    expect(roadClass({ highway: 'footway' })).toBe(CLASS.path);
    expect(roadClass({ highway: 'steps' })).toBe(CLASS.steps);
    // Not needed: pavements drawn alongside roads, car-park lanes, driveways, motorways, points.
    expect(roadClass({ highway: 'footway', footway: 'sidewalk' })).toBeNull();
    expect(roadClass({ highway: 'service', service: 'parking_aisle' })).toBeNull();
    expect(roadClass({ highway: 'service', service: 'driveway' })).toBeNull();
    expect(roadClass({ highway: 'motorway' })).toBeNull();
    expect(roadClass({ highway: 'bus_stop' })).toBeNull();
    expect(roadClass({ highway: 'residential', area: 'yes' })).toBeNull();
  });
});

describe('bike access', () => {
  it('allows ordinary roads both ways', () => {
    expect(bikeAccess({ highway: 'residential' })).toEqual({ forward: true, backward: true, designated: false });
  });

  it('allows bridleways and cycleways (both legal to ride in England)', () => {
    expect(bikeAccess({ highway: 'bridleway' }).forward).toBe(true);
    expect(bikeAccess({ highway: 'cycleway' })).toEqual({ forward: true, backward: true, designated: true });
  });

  it('needs an explicit bicycle tag on footways, pedestrian streets and paths', () => {
    expect(bikeAccess({ highway: 'pedestrian' }).forward).toBe(false);
    expect(bikeAccess({ highway: 'pedestrian', bicycle: 'yes' }).forward).toBe(true);
    expect(bikeAccess({ highway: 'footway', bicycle: 'designated' })).toEqual({
      forward: true,
      backward: true,
      designated: true,
    });
    expect(bikeAccess({ highway: 'path' }).forward).toBe(false);
  });

  it('never allows steps, motorways, "bicycle=no", "dismount" or private access', () => {
    expect(bikeAccess({ highway: 'steps', bicycle: 'yes' }).forward).toBe(false);
    expect(bikeAccess({ highway: 'primary', bicycle: 'no' }).forward).toBe(false);
    expect(bikeAccess({ highway: 'footway', bicycle: 'dismount' }).forward).toBe(false);
    expect(bikeAccess({ highway: 'service', access: 'private' }).forward).toBe(false);
    expect(bikeAccess({ highway: 'service', access: 'private', bicycle: 'yes' }).forward).toBe(true);
  });

  it('respects one-way streets, including for bikes only', () => {
    expect(bikeAccess({ highway: 'residential', oneway: 'yes' })).toMatchObject({ forward: true, backward: false });
    expect(bikeAccess({ highway: 'residential', oneway: '-1' })).toMatchObject({ forward: false, backward: true });
    expect(bikeAccess({ highway: 'primary', junction: 'roundabout' })).toMatchObject({ forward: true, backward: false });
    expect(bikeAccess({ highway: 'residential', oneway: 'yes', 'oneway:bicycle': 'no' })).toMatchObject({
      forward: true,
      backward: true,
    });
    expect(bikeAccess({ highway: 'residential', oneway: 'yes', cycleway: 'opposite_lane' })).toMatchObject({
      backward: true,
    });
  });
});

describe('surface flags', () => {
  it('marks loose surfaces as unpaved and cobbles as rough', () => {
    expect(surfaceFlags({ surface: 'gravel' })).toBe(FLAG.unpaved);
    expect(surfaceFlags({ surface: 'sett' })).toBe(FLAG.rough);
    expect(surfaceFlags({ surface: 'asphalt', bridge: 'yes' })).toBe(FLAG.bridge);
    expect(surfaceFlags({})).toBe(0);
  });
});

describe('simplify', () => {
  it('drops points that sit within tolerance of a straight line', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 50, y: 0.5 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(simplify(pts, 1.5)).toEqual([pts[0], pts[2], pts[3]]);
  });
});

/** A small made-up area near the Cathedral, in lon/lat, for network tests. */
const toGrid = (lon: number, lat: number) => ({ e: 497000 + (lon + 0.54) * 100000, n: 371000 + (lat - 53.23) * 100000 });
const box = { minE: 490000, minN: 365000, maxE: 505000, maxN: 380000 };
const way = (id: number, tags: Record<string, string>, nodes: [number, number, number][]) => ({
  id,
  tags,
  nodes: nodes.map(([nid, lon, lat]) => ({ id: nid, lon, lat })),
});

describe('buildNetwork', () => {
  it('splits ways where they meet and keeps the junction shared', () => {
    // A long east-west road crossed in the middle by a north-south one.
    const ways = [
      way(1, { highway: 'residential', name: 'Long Road' }, [
        [1, -0.54, 53.23],
        [2, -0.539, 53.23],
        [3, -0.538, 53.23],
      ]),
      way(2, { highway: 'cycleway' }, [
        [4, -0.539, 53.229],
        [2, -0.539, 53.23],
        [5, -0.539, 53.231],
      ]),
    ];
    const net = buildNetwork(ways, toGrid, box);
    const roads = decodeRoads(net);
    expect(roads.edges).toHaveLength(4);
    expect(roads.names).toEqual(['Long Road']);
    // Node 2 is used by all four edges.
    const counts = new Map<number, number>();
    for (const e of roads.edges) for (const n of [e.from, e.to]) counts.set(n, (counts.get(n) ?? 0) + 1);
    expect([...counts.values()].sort()).toEqual([1, 1, 1, 1, 4]);
    const long = roads.edges.filter((e) => e.name === 'Long Road');
    expect(long).toHaveLength(2);
    expect(long[0]!.cls).toBe(CLASS.minor);
    expect(long[0]!.lengthM).toBeCloseTo(100, 0);
  });

  it('cuts roads at the edge of the Lincoln box', () => {
    const tiny = { minE: 496950, minN: 370950, maxE: 497050, maxN: 371050 };
    const ways = [
      way(1, { highway: 'residential' }, [
        [1, -0.5405, 53.23],
        [2, -0.54, 53.23],
        [3, -0.5395, 53.23],
        [4, -0.5385, 53.23], // outside
      ]),
    ];
    const roads = decodeRoads(buildNetwork(ways, toGrid, tiny));
    expect(roads.edges).toHaveLength(1);
    expect(roads.edges[0]!.points).toHaveLength(2); // straight line, middle point simplified away
    expect(roads.edges[0]!.lengthM).toBeCloseTo(100, 0);
  });

  it('stores bike direction, designation and surface as flags', () => {
    const ways = [
      way(1, { highway: 'residential', oneway: 'yes', surface: 'sett' }, [
        [1, -0.54, 53.23],
        [2, -0.539, 53.23],
      ]),
    ];
    const e = decodeRoads(buildNetwork(ways, toGrid, box)).edges[0]!;
    expect(e.flags & FLAG.bikeForward).toBeTruthy();
    expect(e.flags & FLAG.bikeBackward).toBeFalsy();
    expect(e.flags & FLAG.rough).toBeTruthy();
  });

  it('round-trips coordinates to the nearest metre', () => {
    const ways = [
      way(1, { highway: 'residential' }, [
        [1, -0.54, 53.23],
        [2, -0.5395, 53.2304],
        [3, -0.539, 53.23],
      ]),
    ];
    const e = decodeRoads(buildNetwork(ways, toGrid, box)).edges[0]!;
    expect(e.points).toEqual([
      { e: 497000, n: 371000 },
      { e: 497050, n: 371040 },
      { e: 497100, n: 371000 },
    ]);
  });
});

describe('areas', () => {
  it('sorts water, green spaces and rivers, and drops tiny ones', () => {
    const sq = (s: number) => [
      [
        [-0.54, 53.23],
        [-0.54 + s, 53.23],
        [-0.54 + s, 53.23 + s],
        [-0.54, 53.23 + s],
        [-0.54, 53.23],
      ],
    ];
    expect(areaKind({ natural: 'water' }, 'Polygon')).toBe('water');
    expect(areaKind({ leisure: 'park' }, 'MultiPolygon')).toBe('green');
    expect(areaKind({ waterway: 'river' }, 'LineString')).toBe('river');
    expect(areaKind({ amenity: 'post_box' }, 'Point')).toBeNull();
    const out = encodeAreas(
      [
        { type: 'Feature', properties: { leisure: 'park' }, geometry: { type: 'Polygon', coordinates: sq(0.001) } }, // 100×100 m
        { type: 'Feature', properties: { leisure: 'park' }, geometry: { type: 'Polygon', coordinates: sq(0.0002) } }, // 20×20 m
      ],
      toGrid,
    );
    const roads = decodeRoads({ ...buildNetwork([], toGrid, box), areas: out });
    expect(roads.areas).toHaveLength(1);
    expect(roads.areas[0]!.kind).toBe('green');
    expect(roads.areas[0]!.rings[0]).toHaveLength(5);
  });
});
