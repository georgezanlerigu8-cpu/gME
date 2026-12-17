import { type Gear, gearLabel, leverMoves, leverText } from './gears';
import { type SlopeBand, bandRank } from './slope';

export type ChangeKind = 'climb' | 'downhill' | 'easier';

export const NOW_THRESHOLD_M = 30;

export function roundToTen(m: number): number {
  return Math.round(m / 10) * 10;
}

export function startPhrase(g: Gear): string {
  return `Set ${gearLabel(g)}.`;
}

/**
 * A gear change, naming only the lever(s) that move: "Hill in 100 metres. Change right to 1."
 * `easeOff` is for changes on the left (front) shifter, which needs lighter pedalling.
 */
export function changePhrase(kind: ChangeKind, distanceM: number, from: Gear, to: Gear, easeOff = false): string {
  const change = `${easeOff ? 'Ease off, change' : 'Change'} ${leverText(leverMoves(from, to))}`;
  if (distanceM < NOW_THRESHOLD_M) return `${change} now.`;
  const lead = { climb: 'Hill', downhill: 'Downhill', easier: 'Easier ground' }[kind];
  return `${lead} in ${roundToTen(distanceM)} metres. ${change}.`;
}

export function offMapPhrase(): string {
  return "You're outside the Lincoln map, gear tips paused.";
}

export function changeKind(from: SlopeBand, to: SlopeBand): ChangeKind {
  if (to === 'descent') return 'downhill';
  return bandRank(to) > bandRank(from) ? 'climb' : 'easier';
}
