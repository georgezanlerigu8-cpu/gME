/** Weight of the Carrera Crossfire 2, in kilograms. */
export const BIKE_WEIGHT_KG = 15.4;

export interface TyreInput {
  riderKg: number;
  /** Lowest pressure printed on the tyre sidewall. */
  minPsi: number;
  /** Highest pressure printed on the tyre sidewall. */
  maxPsi: number;
  wet: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Recommended tyre pressure.
 * Heavier rider + bike → nearer the top of the tyre's range. Wet roads → 5 PSI less for grip.
 */
export function tyrePressurePsi({ riderKg, minPsi, maxPsi, wet }: TyreInput): number {
  if (minPsi > maxPsi) throw new Error('Tyre minimum pressure must not be above the maximum');
  const total = riderKg + BIKE_WEIGHT_KG;
  const f = clamp((total - 60) / 70, 0, 1);
  let psi = minPsi + f * (maxPsi - minPsi);
  if (wet) psi -= 5;
  return Math.round(clamp(psi, minPsi, maxPsi));
}
