/**
 * Turns OpenStreetMap features (GeoJSON from osmium) into Lincoln Ride's place-name file.
 * Pure functions only, so they can be tested without downloading anything.
 */
import { PLACE_KINDS, type PlaceFile, type PlaceKind } from '../src/core/placeData.ts';
import { ATTRIBUTION, ORIGIN, type Box, type Feature, type Tags, type ToGrid } from './roadsLib.ts';

const has = (v: string | undefined, list: string[]) => v !== undefined && list.includes(v);

/** Which kind of place this is, or null for things nobody rides to (benches, bus stops…). */
export function placeKind(t: Tags): PlaceKind | null {
  const { amenity, leisure, tourism, historic, shop, railway, place, natural } = t;
  if (has(amenity, ['school', 'college', 'university'])) return 'school';
  if (has(amenity, ['hospital', 'doctors', 'clinic', 'pharmacy', 'dentist'])) return 'health';
  if (has(amenity, ['cafe', 'restaurant', 'pub', 'fast_food', 'bar', 'ice_cream'])) return 'food';
  if (has(amenity, ['library', 'community_centre', 'townhall', 'theatre', 'cinema', 'arts_centre', 'post_office'])) {
    return 'community';
  }
  if (has(amenity, ['bus_station']) || has(railway, ['station', 'halt'])) return 'station';
  if (has(amenity, ['marketplace'])) return 'shop';
  if (shop !== undefined && !has(shop, ['vacant', 'no'])) return 'shop';
  if (has(leisure, ['park', 'nature_reserve', 'garden', 'common', 'recreation_ground'])) return 'park';
  if (has(leisure, ['sports_centre', 'stadium', 'swimming_pool', 'fitness_centre', 'golf_course'])) return 'sport';
  if (
    has(amenity, ['place_of_worship']) ||
    has(tourism, ['attraction', 'museum', 'gallery', 'viewpoint', 'zoo']) ||
    has(historic, ['castle', 'monument', 'ruins', 'city_gate', 'archaeological_site', 'building', 'manor']) ||
    has(leisure, ['marina']) ||
    has(natural, ['water'])
  ) {
    return 'landmark';
  }
  if (has(place, ['suburb', 'neighbourhood', 'quarter', 'village', 'hamlet', 'locality'])) return 'area';
  return null;
}

type Position = number[];

/** Signed area and centroid of a ring (shoelace formula), in the ring's own units. */
function ringCentroid(ring: Position[]): { a: number; x: number; y: number } {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j] as [number, number];
    const [x1, y1] = ring[i] as [number, number];
    const c = x0 * y1 - x1 * y0;
    a += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  if (a === 0) {
    const n = ring.length || 1;
    return { a: 0, x: ring.reduce((s, p) => s + p[0]!, 0) / n, y: ring.reduce((s, p) => s + p[1]!, 0) / n };
  }
  return { a: Math.abs(a / 2), x: cx / (3 * a), y: cy / (3 * a) };
}

/** One point for a feature: the point itself, the middle of a line, or the middle of the biggest shape. */
export function featurePoint(geometry: { type: string; coordinates: unknown } | null): { lon: number; lat: number } | null {
  if (!geometry) return null;
  const c = geometry.coordinates;
  switch (geometry.type) {
    case 'Point': {
      const [lon, lat] = c as Position;
      return { lon: lon!, lat: lat! };
    }
    case 'LineString': {
      const line = c as Position[];
      const mid = line[Math.floor(line.length / 2)];
      return mid ? { lon: mid[0]!, lat: mid[1]! } : null;
    }
    case 'Polygon': {
      const outer = (c as Position[][])[0];
      if (!outer) return null;
      const r = ringCentroid(outer);
      return { lon: r.x, lat: r.y };
    }
    case 'MultiPolygon': {
      let best: { a: number; x: number; y: number } | null = null;
      for (const poly of c as Position[][][]) {
        if (!poly[0]) continue;
        const r = ringCentroid(poly[0]);
        if (!best || r.a > best.a) best = r;
      }
      return best ? { lon: best.x, lat: best.y } : null;
    }
    default:
      return null;
  }
}

/** The same name and kind within this distance is one place mapped twice (a building and a point inside it). */
const SAME_PLACE_M = 200;

export function buildPlaces(features: Feature[], toGrid: ToGrid, box: Box): PlaceFile {
  const [ox, oy] = ORIGIN;
  const kept: { name: string; kind: PlaceKind; x: number; y: number }[] = [];
  for (const f of features) {
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const tags: Tags = {};
    for (const [k, v] of Object.entries(props)) if (typeof v === 'string') tags[k] = v;
    const raw = tags.name?.trim();
    if (!raw) continue;
    const kind = placeKind(tags);
    if (!kind) continue;
    const name = kind === 'station' && !/station/i.test(raw) ? `${raw} station` : raw;
    const pt = featurePoint(f.geometry);
    if (!pt) continue;
    const g = toGrid(pt.lon, pt.lat);
    if (g.e < box.minE || g.e > box.maxE || g.n < box.minN || g.n > box.maxN) continue;
    const x = Math.round(g.e - ox);
    const y = Math.round(g.n - oy);
    // "Lincoln Cathedral" mapped as a church and as an attraction is still one place.
    if (kept.some((p) => p.name === name && Math.hypot(p.x - x, p.y - y) < SAME_PLACE_M)) continue;
    kept.push({ name, kind, x, y });
  }
  kept.sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  return {
    format: 'lincoln-places',
    version: 1,
    attribution: ATTRIBUTION,
    origin: ORIGIN,
    kinds: [...PLACE_KINDS],
    places: kept.map((p) => [p.name, PLACE_KINDS.indexOf(p.kind), p.x, p.y]),
  };
}
