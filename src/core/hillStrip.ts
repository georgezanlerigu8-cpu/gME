import { LOOKAHEAD_M, type ProfileSample } from './lookahead';
import { BAND_COLOURS } from './mapFeatures';
import { slopeBand } from './slope';

export interface HillStrip {
  /** Filled shapes, one per stretch of road, as SVG path data. */
  shapes: { d: string; colour: string }[];
  /** Height of the ground where the rider is, in strip pixels from the top. */
  riderY: number;
}

/** Smallest height range the strip shows, so gentle roads don't look like mountains. */
const MIN_RANGE_M = 15;
const TOP = 7;
const BOTTOM = 3;

const n = (v: number) => String(+v.toFixed(1));

/** The side-on picture of the next 250 m of road on the ride card, or of a whole planned route (give its length). */
export function hillStrip(profile: ProfileSample[], width: number, height: number, lengthM = LOOKAHEAD_M): HillStrip {
  const floor = height - BOTTOM;
  if (profile.length < 2) return { shapes: [], riderY: floor };
  const hs = profile.map((s) => s.h);
  const lo = Math.min(...hs);
  const range = Math.max(Math.max(...hs) - lo, MIN_RANGE_M);
  const x = (d: number) => (d / lengthM) * width;
  const y = (h: number) => floor - ((h - lo) / range) * (height - TOP - BOTTOM);
  const shapes = profile.slice(0, -1).map((a, i) => {
    const b = profile[i + 1]!;
    return {
      d: `M${n(x(a.d))} ${height}L${n(x(a.d))} ${n(y(a.h))}L${n(x(b.d))} ${n(y(b.h))}L${n(x(b.d))} ${height}Z`,
      colour: BAND_COLOURS[slopeBand(a.slopePct)],
    };
  });
  return { shapes, riderY: y(profile[0]!.h) };
}
