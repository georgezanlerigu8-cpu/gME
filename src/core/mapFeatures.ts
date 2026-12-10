import { type GridPoint, fromBNG, stepAlong } from './geo';
import type { ProfileSample } from './lookahead';
import { FLAG, type Roads } from './roadData';
import { type SlopeBand, slopeBand } from './slope';

/**
 * Turns the app's grid-based data into map shapes (GeoJSON, longitude/latitude).
 * Kept free of any map library so it can be tested on its own.
 */

type Pos = [number, number];
export interface LineFeature<P> {
  type: 'Feature';
  properties: P;
  geometry: { type: 'LineString'; coordinates: Pos[] };
}
export interface PolygonFeature<P> {
  type: 'Feature';
  properties: P;
  geometry: { type: 'Polygon'; coordinates: Pos[][] };
}
export interface Collection<F> {
  type: 'FeatureCollection';
  features: F[];
}

/** c = road class, r = rideable, d = signed for bikes, u = unpaved or cobbled. */
export interface RoadProps {
  c: number;
  r: 0 | 1;
  d: 0 | 1;
  u: 0 | 1;
}

const toPos = (p: GridPoint): Pos => {
  const { lon, lat } = fromBNG(p);
  return [lon, lat];
};

export function roadsGeoJSON(roads: Roads): {
  roads: Collection<LineFeature<RoadProps>>;
  areas: Collection<PolygonFeature<{ k: 'water' | 'green' }>>;
  rivers: Collection<LineFeature<Record<string, never>>>;
} {
  const roadFeatures = roads.edges.map(
    (e): LineFeature<RoadProps> => ({
      type: 'Feature',
      properties: {
        c: e.cls,
        r: e.flags & (FLAG.bikeForward | FLAG.bikeBackward) ? 1 : 0,
        d: e.flags & FLAG.designated ? 1 : 0,
        u: e.flags & (FLAG.unpaved | FLAG.rough) ? 1 : 0,
      },
      geometry: { type: 'LineString', coordinates: e.points.map(toPos) },
    }),
  );
  const areas: PolygonFeature<{ k: 'water' | 'green' }>[] = [];
  const rivers: LineFeature<Record<string, never>>[] = [];
  for (const a of roads.areas) {
    if (a.kind === 'river') {
      for (const r of a.rings) rivers.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.map(toPos) } });
    } else {
      areas.push({ type: 'Feature', properties: { k: a.kind }, geometry: { type: 'Polygon', coordinates: a.rings.map((r) => r.map(toPos)) } });
    }
  }
  return {
    roads: { type: 'FeatureCollection', features: roadFeatures },
    areas: { type: 'FeatureCollection', features: areas },
    rivers: { type: 'FeatureCollection', features: rivers },
  };
}

/** Compass bearing (from true north) for a direction given on the grid. */
export function trueBearing(p: GridPoint, gridBearingDeg: number): number {
  const a = fromBNG(p);
  const b = fromBNG(stepAlong(p, gridBearingDeg, 100));
  const φ1 = (a.lat * Math.PI) / 180;
  const φ2 = (b.lat * Math.PI) / 180;
  const dλ = ((b.lon - a.lon) * Math.PI) / 180;
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/** Mint for flat, yellow → orange → red as it gets steeper, blue downhill. */
export const BAND_COLOURS: Record<SlopeBand, string> = {
  descent: '#5AA0FF',
  flat: '#2EE6A8',
  gentle: '#FFC247',
  moderate: '#FF7A4D',
  steep: '#FF5470',
  verySteep: '#FF2E4D',
};

export interface AheadProps {
  band: SlopeBand;
  colour: string;
  slopePct: number;
}

/** The ground ahead as coloured pieces, one per profile step. */
export function aheadGeoJSON(from: GridPoint, gridBearingDeg: number, profile: ProfileSample[]): Collection<LineFeature<AheadProps>> {
  const features: LineFeature<AheadProps>[] = [];
  for (let i = 0; i + 1 < profile.length; i++) {
    const s = profile[i]!;
    const band = slopeBand(s.slopePct);
    features.push({
      type: 'Feature',
      properties: { band, colour: BAND_COLOURS[band], slopePct: Math.round(s.slopePct * 10) / 10 },
      geometry: {
        type: 'LineString',
        coordinates: [toPos(stepAlong(from, gridBearingDeg, s.d)), toPos(stepAlong(from, gridBearingDeg, profile[i + 1]!.d))],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
