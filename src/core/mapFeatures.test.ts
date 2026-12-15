import { describe, it, expect } from 'vitest';
import { roadsGeoJSON, aheadGeoJSON, trueBearing, BAND_COLOURS } from './mapFeatures';
import { CLASS, FLAG, type Roads } from './roadData';
import { fromBNG, toBNG } from './geo';
import type { ProfileSample } from './lookahead';

const p = (e: number, n: number) => ({ e, n });
const roads: Roads = {
  nodes: [p(497000, 371000), p(497100, 371000)],
  names: ['High Street'],
  edges: [
    {
      from: 0,
      to: 1,
      cls: CLASS.minor,
      flags: FLAG.bikeForward | FLAG.bikeBackward,
      name: 'High Street',
      points: [p(497000, 371000), p(497100, 371000)],
      lengthM: 100,
    },
    { from: 0, to: 1, cls: CLASS.steps, flags: 0, name: null, points: [p(497000, 371000), p(497000, 371050)], lengthM: 50 },
  ],
  areas: [
    { kind: 'water', rings: [[p(497000, 371000), p(497100, 371000), p(497100, 371100), p(497000, 371000)]] },
    { kind: 'river', rings: [[p(497000, 371000), p(497300, 371000)]] },
  ],
};

describe('roadsGeoJSON', () => {
  it('turns edges into lon/lat lines tagged with class and rideability', () => {
    const g = roadsGeoJSON(roads);
    expect(g.roads.features).toHaveLength(2);
    const f = g.roads.features[0]!;
    expect(f.properties).toEqual({ c: CLASS.minor, r: 1, d: 0, u: 0 });
    const [lon, lat] = f.geometry.coordinates[0]!;
    const back = toBNG(lat!, lon!);
    expect(back.e).toBeCloseTo(497000, 1);
    expect(back.n).toBeCloseTo(371000, 1);
    expect(g.roads.features[1]!.properties.r).toBe(0);
  });

  it('splits areas into polygons and river lines', () => {
    const g = roadsGeoJSON(roads);
    expect(g.areas.features).toHaveLength(1);
    expect(g.areas.features[0]!.properties.k).toBe('water');
    expect(g.rivers.features).toHaveLength(1);
  });
});

describe('trueBearing', () => {
  it('differs from the grid bearing by about 1° in Lincoln (grid north is not true north)', () => {
    const t = trueBearing(p(497800, 371800), 0);
    expect(Math.abs(t)).toBeGreaterThan(0.5);
    expect(Math.abs(t)).toBeLessThan(1.5);
  });

  it('points the same way on the ground', () => {
    const start = p(497800, 371800);
    const t = trueBearing(start, 90);
    const a = fromBNG(start);
    const b = fromBNG(p(497900, 371800));
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const y = Math.sin(dLon) * Math.cos((b.lat * Math.PI) / 180);
    const x =
      Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
      Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(dLon);
    expect(t).toBeCloseTo((Math.atan2(y, x) * 180) / Math.PI, 3);
  });
});

describe('aheadGeoJSON', () => {
  const profile: ProfileSample[] = [0, 1, 2, 3].map((i) => ({ d: i * 25, h: 10, slopePct: [0, 4, 8, 8][i]!, p: p(497000, 371000 + i * 25) }));

  it('draws one coloured piece per 25 m, coloured by slope', () => {
    const g = aheadGeoJSON(profile);
    expect(g.features).toHaveLength(3);
    expect(g.features.map((f) => f.properties.band)).toEqual(['flat', 'moderate', 'steep']);
    expect(g.features[1]!.properties.colour).toBe(BAND_COLOURS.moderate);
    const end = g.features[2]!.geometry.coordinates[1]!;
    const back = toBNG(end[1]!, end[0]!);
    expect(back.n).toBeCloseTo(371075, 0);
  });

  it("uses the bike's blue for flat, amber to red for climbs and light blue for descents", () => {
    expect(BAND_COLOURS.flat).toBe('#2F7FE0');
    expect(BAND_COLOURS.moderate).toBe('#FFB547');
    expect(BAND_COLOURS.steep).toBe('#FF5A4A');
    expect(BAND_COLOURS.descent).toBe('#7FB6F5');
  });
});
