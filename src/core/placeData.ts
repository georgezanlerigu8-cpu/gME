import type { GridPoint } from './geo';

/**
 * Named places in Lincoln (landmarks, parks, schools, shops…), built from
 * OpenStreetMap by scripts/buildPlaces.ts, so search works with no internet.
 * Coordinates are whole metres on the British National Grid, relative to `origin`.
 */
export const PLACE_KINDS = ['landmark', 'park', 'school', 'shop', 'food', 'station', 'sport', 'health', 'community', 'area'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export interface PlaceFile {
  format: 'lincoln-places';
  version: 1;
  attribution: string;
  origin: [number, number];
  kinds: string[];
  /** [name, kind index, x, y]. */
  places: [string, number, number, number][];
}

export interface Place {
  name: string;
  kind: PlaceKind;
  at: GridPoint;
}

export function decodePlaces(file: PlaceFile): Place[] {
  if (file.format !== 'lincoln-places' || file.version !== 1) throw new Error('Unknown place data format.');
  const [oe, on] = file.origin;
  return file.places.map(([name, k, x, y]) => ({
    name,
    kind: (PLACE_KINDS as readonly string[]).includes(file.kinds[k] ?? '') ? (file.kinds[k] as PlaceKind) : 'landmark',
    at: { e: oe + x, n: on + y },
  }));
}
