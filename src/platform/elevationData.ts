import { type ElevationGrid, type ElevationMeta, parseElevation } from '../core/elevation';

let cached: Promise<ElevationGrid> | null = null;

/** Loads the Lincoln height grid shipped with the app (cached offline by the service worker). */
export function loadElevation(base: string = import.meta.env.BASE_URL): Promise<ElevationGrid> {
  cached ??= (async () => {
    const [metaRes, binRes] = await Promise.all([fetch(`${base}data/elevation.json`), fetch(`${base}data/elevation.bin`)]);
    if (!metaRes.ok || !binRes.ok) throw new Error('Hill data is missing');
    const meta = (await metaRes.json()) as ElevationMeta;
    return parseElevation(meta, await binRes.arrayBuffer());
  })();
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
