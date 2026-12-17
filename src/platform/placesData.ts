import { type Place, type PlaceFile, decodePlaces } from '../core/placeData';

let cached: Promise<Place[]> | null = null;

/** Loads Lincoln's place names shipped with the app (cached offline by the service worker). */
export function loadPlaces(base: string = import.meta.env.BASE_URL): Promise<Place[]> {
  cached ??= (async () => {
    const res = await fetch(`${base}data/places.json`);
    if (!res.ok) throw new Error('Place names are missing');
    return decodePlaces((await res.json()) as PlaceFile);
  })();
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
