import proj4 from 'proj4';

/** A point on the British National Grid, in metres. */
export interface GridPoint {
  e: number;
  n: number;
}

/**
 * OSGB36 / British National Grid (EPSG:27700), with the standard 7-parameter
 * shift from GPS (WGS84). Accurate to a few metres, which is plenty for 50 m height cells.
 */
const BNG =
  '+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy ' +
  '+towgs84=446.448,-125.157,542.06,0.15,0.247,0.842,-20.489 +units=m +no_defs';

const converter = proj4('WGS84', BNG);

export function toBNG(lat: number, lon: number): GridPoint {
  const [e, n] = converter.forward([lon, lat]);
  return { e: e as number, n: n as number };
}

export function fromBNG(p: GridPoint): { lat: number; lon: number } {
  const [lon, lat] = converter.inverse([p.e, p.n]);
  return { lat: lat as number, lon: lon as number };
}

/** The area the app knows about: OS squares SK96, SK97, TF06, TF07. */
export const LINCOLN_BOX = { minE: 490000, maxE: 505000, minN: 365000, maxN: 380000 } as const;

export function inLincoln(p: GridPoint): boolean {
  return (
    p.e >= LINCOLN_BOX.minE && p.e <= LINCOLN_BOX.maxE && p.n >= LINCOLN_BOX.minN && p.n <= LINCOLN_BOX.maxN
  );
}

const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;

/**
 * Turn a compass (true north) heading into a grid bearing. Grid north and true north
 * differ slightly away from 2°W; measured here rather than estimated.
 */
export function gridBearing(trueHeadingDeg: number, lat: number, lon: number): number {
  const a = toBNG(lat, lon);
  const b = toBNG(lat + 0.001, lon);
  const trueNorthOnGrid = (Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI;
  return norm360(trueHeadingDeg + trueNorthOnGrid);
}

/** Move `distanceM` from `p` along a grid bearing (0 = grid north, 90 = east). */
export function stepAlong(p: GridPoint, bearingDeg: number, distanceM: number): GridPoint {
  const r = (bearingDeg * Math.PI) / 180;
  return { e: p.e + distanceM * Math.sin(r), n: p.n + distanceM * Math.cos(r) };
}

export function gridDistance(a: GridPoint, b: GridPoint): number {
  return Math.hypot(a.e - b.e, a.n - b.n);
}
