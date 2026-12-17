import { describe, it, expect } from 'vitest';
import { buildPlaces, featurePoint, placeKind } from './placesLib';
import type { Feature } from './roadsLib';

describe('placeKind', () => {
  it('groups OpenStreetMap tags into a few kinds a rider understands', () => {
    expect(placeKind({ amenity: 'place_of_worship' })).toBe('landmark');
    expect(placeKind({ historic: 'castle' })).toBe('landmark');
    expect(placeKind({ tourism: 'museum' })).toBe('landmark');
    expect(placeKind({ leisure: 'park' })).toBe('park');
    expect(placeKind({ leisure: 'nature_reserve' })).toBe('park');
    expect(placeKind({ amenity: 'school' })).toBe('school');
    expect(placeKind({ amenity: 'university' })).toBe('school');
    expect(placeKind({ shop: 'supermarket' })).toBe('shop');
    expect(placeKind({ amenity: 'cafe' })).toBe('food');
    expect(placeKind({ railway: 'station' })).toBe('station');
    expect(placeKind({ leisure: 'sports_centre' })).toBe('sport');
    expect(placeKind({ amenity: 'hospital' })).toBe('health');
    expect(placeKind({ amenity: 'library' })).toBe('community');
    expect(placeKind({ place: 'suburb' })).toBe('area');
    expect(placeKind({ natural: 'water' })).toBe('landmark'); // Brayford Pool, Boultham Mere
    expect(placeKind({ leisure: 'marina' })).toBe('landmark');
  });

  it('skips things nobody rides to', () => {
    expect(placeKind({ amenity: 'bench' })).toBeNull();
    expect(placeKind({ highway: 'residential' })).toBeNull();
    expect(placeKind({ shop: 'vacant' })).toBeNull();
  });
});

describe('featurePoint', () => {
  it('uses a point as it is', () => {
    expect(featurePoint({ type: 'Point', coordinates: [-0.5, 53.2] })).toEqual({ lon: -0.5, lat: 53.2 });
  });

  it('uses the middle of a shape', () => {
    const square = [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]];
    expect(featurePoint({ type: 'Polygon', coordinates: square })).toEqual({ lon: 1, lat: 1 });
  });

  it('uses the biggest part of a shape in pieces', () => {
    const small = [[[10, 10], [11, 10], [11, 11], [10, 11], [10, 10]]];
    const big = [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]];
    expect(featurePoint({ type: 'MultiPolygon', coordinates: [small, big] })).toEqual({ lon: 2, lat: 2 });
  });
});

describe('buildPlaces', () => {
  const toGrid = (lon: number, lat: number) => ({ e: 490000 + lon * 1000, n: 365000 + lat * 1000 });
  const box = { minE: 490000, minN: 365000, maxE: 505000, maxN: 380000 };
  const f = (props: Record<string, string>, coordinates: number[]): Feature => ({
    type: 'Feature',
    properties: props,
    geometry: { type: 'Point', coordinates },
  });

  it('keeps named places inside Lincoln, sorted by name, without near duplicates', () => {
    const file = buildPlaces(
      [
        f({ name: 'Lincoln Cathedral', amenity: 'place_of_worship' }, [7.807, 6.807]),
        f({ name: 'Lincoln Cathedral', tourism: 'attraction' }, [7.85, 6.8]), // the same place mapped twice
        f({ name: 'Stop CF', highway: 'bus_stop' }, [7, 6]), // not a kind we keep
        f({ amenity: 'school' }, [5, 5]), // no name
        f({ name: 'Far Away School', amenity: 'school' }, [40, 40]), // outside Lincoln
        f({ name: 'Arboretum', leisure: 'park' }, [8.2, 6.6]),
      ],
      toGrid,
      box,
    );
    expect(file.format).toBe('lincoln-places');
    expect(file.places.map((p) => p[0])).toEqual(['Arboretum', 'Lincoln Cathedral']);
    expect(file.places[1]).toEqual(['Lincoln Cathedral', file.kinds.indexOf('landmark'), 7807, 6807]);
  });

  it('calls a railway station "… station", because OpenStreetMap names Lincoln\'s just "Lincoln"', () => {
    const file = buildPlaces([f({ name: 'Lincoln', railway: 'station' }, [7.5, 6.2])], toGrid, box);
    expect(file.places[0]![0]).toBe('Lincoln station');
    const bus = buildPlaces([f({ name: 'Lincoln Central Bus Station', amenity: 'bus_station' }, [7.5, 6.2])], toGrid, box);
    expect(bus.places[0]![0]).toBe('Lincoln Central Bus Station');
  });
});
