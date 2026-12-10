import { type ElevationGrid, heightAt } from './elevation';
import type { GridPoint } from './geo';
import { straightPath } from './roadFollow';
import { type SlopeBand, slopeBand } from './slope';

export const SAMPLE_STEP_M = 25;
export const LOOKAHEAD_M = 250;
export const MIN_WARNING_M = 60;
export const WARNING_SECONDS = 8;

export interface ProfileSample {
  /** Distance ahead, metres. */
  d: number;
  /** Ground height, metres. */
  h: number;
  /** Gradient (%) from this sample to the next. The last sample repeats the one before. */
  slopePct: number;
  /** Where the sample is on the grid. */
  p: GridPoint;
}

/**
 * Heights at points `stepM` apart along a path (usually the road ahead).
 * Returns null if any point is off the data (rider near the edge or over a gap).
 */
export function profileAlong(grid: ElevationGrid, points: GridPoint[], stepM = SAMPLE_STEP_M): ProfileSample[] | null {
  const heights: number[] = [];
  for (const q of points) {
    const h = heightAt(grid, q);
    if (h === null) return null;
    heights.push(h);
  }
  return heights.map((h, i) => {
    const j = Math.min(i, heights.length - 2);
    const slopePct = (((heights[j + 1] ?? 0) - (heights[j] ?? 0)) / stepM) * 100;
    return { d: i * stepM, h, slopePct, p: points[i]! };
  });
}

/** Heights every 25 m straight ahead along a grid bearing, out to 250 m. */
export function profileAhead(
  grid: ElevationGrid,
  from: GridPoint,
  bearingDeg: number,
  lengthM = LOOKAHEAD_M,
  stepM = SAMPLE_STEP_M,
): ProfileSample[] | null {
  return profileAlong(grid, straightPath(from, bearingDeg, lengthM, stepM), stepM);
}

export interface BandChange {
  from: SlopeBand;
  to: SlopeBand;
  distanceM: number;
}

/** First point ahead where the ground moves into a different slope band. */
export function nextBandChange(profile: ProfileSample[]): BandChange | null {
  const first = profile[0];
  if (!first) return null;
  const from = slopeBand(first.slopePct);
  // The last sample only repeats the previous slope, so skip it.
  for (let i = 1; i < profile.length - 1; i++) {
    const s = profile[i]!;
    const to = slopeBand(s.slopePct);
    if (to !== from) return { from, to, distanceM: s.d };
  }
  return null;
}

/** How far ahead to warn: at least 60 m, or 8 seconds of riding if that is further. */
export function warningDistanceM(speedKmh: number): number {
  return Math.max(MIN_WARNING_M, (speedKmh / 3.6) * WARNING_SECONDS);
}
