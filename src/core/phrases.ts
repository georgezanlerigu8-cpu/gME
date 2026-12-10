import { type Gear, gearLabel } from './gears';
import { type SlopeBand, bandRank } from './slope';

export type ChangeKind = 'climb' | 'downhill' | 'easier';

export const NOW_THRESHOLD_M = 30;

export function roundToTen(m: number): number {
  return Math.round(m / 10) * 10;
}

export function startPhrase(g: Gear): string {
  return `Set ${gearLabel(g)}.`;
}

/** `easeOff` is for changes on the left (front) shifter, which needs lighter pedalling. */
export function changePhrase(kind: ChangeKind, distanceM: number, g: Gear, easeOff = false): string {
  const change = easeOff ? 'Ease off, change' : 'Change';
  if (distanceM < NOW_THRESHOLD_M) return `${change} to ${gearLabel(g)} now.`;
  const lead = { climb: 'Hill', downhill: 'Downhill', easier: 'Easier ground' }[kind];
  return `${lead} in ${roundToTen(distanceM)} metres. ${change} to ${gearLabel(g)}.`;
}

export function offMapPhrase(): string {
  return "You're outside the Lincoln map, gear tips paused.";
}

export function changeKind(from: SlopeBand, to: SlopeBand): ChangeKind {
  if (to === 'descent') return 'downhill';
  return bandRank(to) > bandRank(from) ? 'climb' : 'easier';
}
