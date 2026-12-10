import { type RoadFile, type Roads, decodeRoads } from '../core/roadData';

let cached: Promise<Roads> | null = null;

/** Loads Lincoln's roads shipped with the app (cached offline by the service worker). */
export function loadRoads(base: string = import.meta.env.BASE_URL): Promise<Roads> {
  cached ??= (async () => {
    const res = await fetch(`${base}data/roads.json`);
    if (!res.ok) throw new Error('Road map is missing');
    return decodeRoads((await res.json()) as RoadFile);
  })();
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
