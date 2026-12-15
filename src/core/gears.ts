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
 * Carrera Crossfire 2, from Halfords' published spec: Prowheel 48/38/28 chainset,
 * Shimano CS-HG31 8-speed 11-34 cassette, Kenda 700×40c tyres (2.20 m chart value).
 * Bikes vary by year, so it stays unverified until the rider checks their own bike.
 */
export const DEFAULT_BIKE: BikeSetup = {
  front: [28, 38, 48],
  rear: [34, 28, 24, 21, 18, 15, 13, 11],
  wheelCircumferenceM: 2.2,
  verified: false,
};

export interface Cassette {
  label: string;
  /** Teeth, easiest (biggest) cog first. */
  teeth: number[];
}

/** Shimano CS-HG31 8-speed cassettes a Crossfire 2 is likely to have. */
export const CASSETTES: Cassette[] = [
  { label: '11–34', teeth: [34, 28, 24, 21, 18, 15, 13, 11] },
  { label: '11–32', teeth: [32, 28, 24, 21, 18, 15, 13, 11] },
];

/** True when right 1 is the smallest cog (the rider's shifter counts the other way). */
function rearIsReversed(bike: BikeSetup): boolean {
  return bike.rear[0]! < bike.rear[bike.rear.length - 1]!;
}

/** Fit a cassette (given easiest first), keeping the rider's shifter numbering. */
export function withCassette(bike: BikeSetup, teethEasiestFirst: number[]): BikeSetup {
  const rear = [...teethEasiestFirst];
  return { ...bike, rear: rearIsReversed(bike) ? rear.reverse() : rear };
}

/** The name of the bike's cassette, or null if it isn't one of the known ones. */
export function cassetteLabel(bike: BikeSetup): string | null {
  const easiestFirst = [...bike.rear].sort((a, b) => b - a).join(',');
  return CASSETTES.find((c) => c.teeth.join(',') === easiestFirst)?.label ?? null;
}

/**
 * A change that needs the left shifter. Basic front changers (like the Tourney)
 * shift badly under load, so the rider should ease off pedalling for these.
 */
export function isFrontShift(from: Gear, to: Gear): boolean {
  return from.left !== to.left;
}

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

export interface LeverMove {
  lever: 'left' | 'right';
  to: number;
}

/** Which shifter levers to move to get from one gear to another. Left (front) first. */
export function leverMoves(from: Gear, to: Gear): LeverMove[] {
  const out: LeverMove[] = [];
  if (from.left !== to.left) out.push({ lever: 'left', to: to.left });
  if (from.right !== to.right) out.push({ lever: 'right', to: to.right });
  return out;
}

/** "right to 1", or "left to 1, then right to 3". */
export function leverText(moves: LeverMove[]): string {
  return moves.map((m) => `${m.lever} to ${m.to}`).join(', then ');
}
