import { gridDistance, type GridPoint } from './geo';
import { NOW_THRESHOLD_M, roundToTen } from './phrases';
import { CLASS } from './roadData';
import type { Route } from './routing';

/** Turn-by-turn directions from a route, in words a rider can follow without looking. */
export type TurnKind = 'straight' | 'slightLeft' | 'slightRight' | 'left' | 'right' | 'sharpLeft' | 'sharpRight';
export type StepKind = 'depart' | TurnKind | 'arrive';

export interface Step {
  /** Distance along the route where this happens, in metres. */
  atM: number;
  kind: StepKind;
  text: string;
}

/** Sort a change of direction (degrees, clockwise positive) into a kind of turn. */
export function turnKind(deg: number): TurnKind {
  const a = Math.abs(deg);
  const side = deg > 0 ? 'Right' : 'Left';
  if (a < 25) return 'straight';
  if (a < 60) return `slight${side}`;
  if (a < 135) return side === 'Right' ? 'right' : 'left';
  return `sharp${side}`;
}

const VERB: Record<TurnKind, string> = {
  straight: 'Continue onto',
  slightLeft: 'Bear left onto',
  slightRight: 'Bear right onto',
  left: 'Turn left onto',
  right: 'Turn right onto',
  sharpLeft: 'Turn sharp left onto',
  sharpRight: 'Turn sharp right onto',
};

/** Bits of route shorter than this (a crossing, a join between paths) aren't worth a direction. */
const TINY_M = 20;
/** How far either side of a junction to measure the way in and the way out. */
const MEASURE_M = 20;

function label(name: string | null, cls: number): string {
  if (name) return name;
  if (cls === CLASS.cycleway) return 'the cycle path';
  if (cls === CLASS.path) return 'the path';
  return 'the road';
}

const bearing = (a: GridPoint, b: GridPoint) => (Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI;

/** The point about `dist` metres before (dir -1) or after (dir 1) point i along the line. */
function pointAway(points: GridPoint[], i: number, dir: 1 | -1, dist: number): GridPoint {
  let left = dist;
  let k = i;
  while (k + dir >= 0 && k + dir < points.length) {
    const step = gridDistance(points[k]!, points[k + dir]!);
    if (step >= left) {
      const t = left / step;
      const a = points[k]!;
      const b = points[k + dir]!;
      return { e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t };
    }
    left -= step;
    k += dir;
  }
  return points[k]!;
}

export function routeSteps(route: Route, destination: string): Step[] {
  const { points } = route;
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1]! + gridDistance(points[i - 1]!, points[i]!));

  // Fold tiny legs into the one before, then join neighbours that read the same.
  const parts: { text: string; start: number }[] = [];
  route.legs.forEach((leg, i) => {
    const text = label(leg.name, leg.cls);
    const prev = parts[parts.length - 1];
    if (prev && (leg.lengthM < TINY_M || prev.text === text)) return;
    if (!prev && leg.lengthM < TINY_M && i < route.legs.length - 1) return;
    parts.push({ text, start: parts.length === 0 ? 0 : leg.start });
  });

  const steps: Step[] = [];
  parts.forEach((part, i) => {
    if (i === 0) {
      steps.push({ atM: 0, kind: 'depart', text: `Head along ${part.text}` });
      return;
    }
    const at = points[part.start]!;
    const turn = bearing(at, pointAway(points, part.start, 1, MEASURE_M)) - bearing(pointAway(points, part.start, -1, MEASURE_M), at);
    const kind = turnKind(((turn + 540) % 360) - 180);
    steps.push({ atM: Math.round(cum[part.start]!), kind, text: `${VERB[kind]} ${part.text}` });
  });
  steps.push({ atM: Math.round(cum[cum.length - 1]!), kind: 'arrive', text: `Arrive at ${destination}` });
  return steps;
}

/** "In 100 metres, turn left onto Pottergate." or "Turn left onto Pottergate now." */
export function directionPhrase(step: Step, distanceM: number): string {
  if (distanceM < NOW_THRESHOLD_M) return `${step.text} now.`;
  return `In ${roundToTen(distanceM)} metres, ${step.text.charAt(0).toLowerCase()}${step.text.slice(1)}.`;
}
