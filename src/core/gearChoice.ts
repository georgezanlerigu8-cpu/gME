import { type BikeSetup, type Gear, allowedGears, metresPerPedalTurn } from './gears';
import type { BandSpeeds, SlopeBand } from './slope';

export const TARGET_CADENCE_RPM = 70;
/** Stay on the current chainring if a gear on it is this close to the target. */
export const SAME_RING_TOLERANCE = 0.15;
/** Only tell the rider to change if the new gear is this different from the current one. */
export const MIN_CHANGE = 0.08;

/** Distance per pedal turn needed to ride at `speedKmh` while pedalling at 70 rpm. */
export function targetMetresPerTurn(speedKmh: number, cadence = TARGET_CADENCE_RPM): number {
  const metresPerMinute = (speedKmh * 1000) / 60;
  return metresPerMinute / cadence;
}

const relDiff = (a: number, b: number): number => Math.abs(a / b - 1);

function closest(bike: BikeSetup, gears: Gear[], target: number): Gear | undefined {
  let best: Gear | undefined;
  let bestErr = Infinity;
  for (const g of gears) {
    const err = relDiff(metresPerPedalTurn(bike, g), target);
    if (err < bestErr) {
      bestErr = err;
      best = g;
    }
  }
  return best;
}

/** The allowed gear nearest the target, preferring the current front ring. */
export function bestGear(bike: BikeSetup, targetM: number, currentLeft?: number): Gear {
  const allowed = allowedGears(bike);
  if (currentLeft !== undefined) {
    const sameRing = closest(
      bike,
      allowed.filter((g) => g.left === currentLeft),
      targetM,
    );
    if (sameRing && relDiff(metresPerPedalTurn(bike, sameRing), targetM) <= SAME_RING_TOLERANCE) {
      return sameRing;
    }
  }
  const g = closest(bike, allowed, targetM);
  if (!g) throw new Error('Bike has no allowed gears');
  return g;
}

export interface GearRecommendation {
  gear: Gear;
  /** False when the rider should stay where they are. */
  change: boolean;
}

export function recommendGear(
  bike: BikeSetup,
  band: SlopeBand,
  current: Gear,
  speeds: BandSpeeds,
): GearRecommendation {
  const target = targetMetresPerTurn(speeds[band]);
  const g = bestGear(bike, target, current.left);
  const diff = relDiff(metresPerPedalTurn(bike, g), metresPerPedalTurn(bike, current));
  if (diff <= MIN_CHANGE) return { gear: current, change: false };
  return { gear: g, change: true };
}

export interface GearGuideRow {
  gear: Gear;
  /** Speed in this gear when pedalling at 70 rpm. */
  kmh: number;
}

/** Every allowed gear, easiest first, with the speed it gives at a comfortable cadence. */
export function gearGuide(bike: BikeSetup, cadence = TARGET_CADENCE_RPM): GearGuideRow[] {
  return allowedGears(bike)
    .map((gear) => ({ gear, kmh: (metresPerPedalTurn(bike, gear) * cadence * 60) / 1000 }))
    .sort((a, b) => a.kmh - b.kmh);
}
