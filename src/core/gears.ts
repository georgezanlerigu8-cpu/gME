/** A gear, using the numbers printed on the shifters (1-based). */
export interface Gear {
  left: number;
  right: number;
}

export interface BikeSetup {
  /** Chainring teeth, in left-shifter order: index 0 = "left 1". */
  front: number[];
  /** Cog teeth, in right-shifter order: index 0 = "right 1". */
  rear: number[];
  /** Distance the wheel travels in one turn, in metres. */
  wheelCircumferenceM: number;
  /** True once the rider has checked these numbers against the real bike. */
  verified: boolean;
}

/**
 * Typical values for a Shimano Tourney 3×8 hybrid. NOT confirmed for this bike —
 * the rider should check the numbers stamped on the chainrings and cassette.
 */
export const DEFAULT_BIKE: BikeSetup = {
  front: [28, 38, 48],
  rear: [32, 28, 24, 21, 18, 16, 14, 11],
  wheelCircumferenceM: 2.18,
  verified: false,
};

export function frontTeeth(bike: BikeSetup, g: Gear): number {
  const t = bike.front[g.left - 1];
  if (t === undefined) throw new RangeError(`No front gear ${g.left}`);
  return t;
}

export function rearTeeth(bike: BikeSetup, g: Gear): number {
  const t = bike.rear[g.right - 1];
  if (t === undefined) throw new RangeError(`No rear gear ${g.right}`);
  return t;
}

/** Rank of a value in a list sorted smallest-first (0 = smallest). */
function sizeRank(list: number[], value: number): number {
  return [...list].sort((a, b) => a - b).indexOf(value);
}

/**
 * Cross-chaining = smallest chainring with the two smallest cogs,
 * or largest chainring with the two largest cogs. It wears the chain and can rub.
 * Worked out from tooth sizes so it stays right whichever way the shifter is numbered.
 */
export function isCrossChained(bike: BikeSetup, g: Gear): boolean {
  const fRank = sizeRank(bike.front, frontTeeth(bike, g));
  const rRank = sizeRank(bike.rear, rearTeeth(bike, g));
  const lastFront = bike.front.length - 1;
  const lastRear = bike.rear.length - 1;
  if (fRank === 0 && rRank <= 1) return true;
  if (fRank === lastFront && rRank >= lastRear - 1) return true;
  return false;
}

export function allGears(bike: BikeSetup): Gear[] {
  const out: Gear[] = [];
  for (let left = 1; left <= bike.front.length; left++) {
    for (let right = 1; right <= bike.rear.length; right++) out.push({ left, right });
  }
  return out;
}

export function allowedGears(bike: BikeSetup): Gear[] {
  return allGears(bike).filter((g) => !isCrossChained(bike, g));
}

/** How far the bike moves for one full turn of the pedals, in metres. */
export function metresPerPedalTurn(bike: BikeSetup, g: Gear): number {
  return (bike.wheelCircumferenceM * frontTeeth(bike, g)) / rearTeeth(bike, g);
}

export function gearLabel(g: Gear): string {
  return `left ${g.left}, right ${g.right}`;
}

export function sameGear(a: Gear, b: Gear): boolean {
  return a.left === b.left && a.right === b.right;
}
