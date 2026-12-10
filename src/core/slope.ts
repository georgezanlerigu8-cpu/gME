export const SLOPE_BANDS = ['descent', 'flat', 'gentle', 'moderate', 'steep', 'verySteep'] as const;
export type SlopeBand = (typeof SLOPE_BANDS)[number];

/** Which band a gradient (in %, uphill positive) falls into. */
export function slopeBand(pct: number): SlopeBand {
  if (pct < -3) return 'descent';
  if (pct < 1) return 'flat';
  if (pct < 3) return 'gentle';
  if (pct < 6) return 'moderate';
  if (pct < 10) return 'steep';
  return 'verySteep';
}

export type BandSpeeds = Record<SlopeBand, number>;

/** Starting target speeds in km/h. Replaced by learned speeds in stage 4. */
export const BEGINNER_SPEEDS_KMH: BandSpeeds = {
  descent: 22,
  flat: 16,
  gentle: 12,
  moderate: 9,
  steep: 7,
  verySteep: 5.5,
};

/** Which way the ground changes between two bands: harder (uphill), easier, or downhill. */
export function bandRank(b: SlopeBand): number {
  return SLOPE_BANDS.indexOf(b);
}
