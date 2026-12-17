import { describe, it, expect } from 'vitest';
import { decodePlaces, PLACE_KINDS, type PlaceFile } from './placeData';

const file: PlaceFile = {
  format: 'lincoln-places',
  version: 1,
  attribution: '© OpenStreetMap contributors, ODbL 1.0',
  origin: [490000, 365000],
  kinds: [...PLACE_KINDS],
  places: [
    ['Lincoln Cathedral', PLACE_KINDS.indexOf('landmark'), 7807, 6807],
    ['Hartsholme Country Park', PLACE_KINDS.indexOf('park'), 3500, 4800],
  ],
};

describe('decodePlaces', () => {
  it('turns the packed rows into named places on the grid', () => {
    const places = decodePlaces(file);
    expect(places).toEqual([
      { name: 'Lincoln Cathedral', kind: 'landmark', at: { e: 497807, n: 371807 } },
      { name: 'Hartsholme Country Park', kind: 'park', at: { e: 493500, n: 369800 } },
    ]);
  });

  it('refuses a file in another format', () => {
    expect(() => decodePlaces({ ...file, format: 'x' } as unknown as PlaceFile)).toThrow();
  });
});
