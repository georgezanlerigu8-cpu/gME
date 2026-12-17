import { describe, it, expect } from 'vitest';
import { directionPhrase, routeSteps, turnKind } from './directions';
import { CLASS } from './roadData';
import type { Route, RouteLeg } from './routing';
import type { GridPoint } from './geo';

/** A route along straight lines through these corners, one leg per corner-to-corner piece. */
function makeRoute(corners: [number, number][], legs: { name: string | null; cls?: number }[]): Route {
  const points: GridPoint[] = corners.map(([e, n]) => ({ e, n }));
  const out: RouteLeg[] = legs.map((l, i) => ({
    name: l.name,
    cls: l.cls ?? CLASS.minor,
    start: i,
    lengthM: Math.hypot(corners[i + 1]![0] - corners[i]![0], corners[i + 1]![1] - corners[i]![1]),
  }));
  const lengthM = out.reduce((s, l) => s + l.lengthM, 0);
  return { mode: 'fastest', points, legs: out, lengthM, timeS: 0, easyCost: 0, hillCost: 0, busyM: 0, climbM: 0, steepestPct: 0 };
}

describe('turnKind', () => {
  it('sorts the change of direction into turns (positive is clockwise, to the right)', () => {
    expect(turnKind(5)).toBe('straight');
    expect(turnKind(40)).toBe('slightRight');
    expect(turnKind(-90)).toBe('left');
    expect(turnKind(150)).toBe('sharpRight');
  });
});

describe('routeSteps', () => {
  it('says where to head, each turn with its road, and arrival', () => {
    // North 200 m on Westgate, right (east) 150 m on Bailgate, left (north) 100 m on Eastgate.
    const route = makeRoute(
      [
        [0, 0],
        [0, 200],
        [150, 200],
        [150, 300],
      ],
      [{ name: 'Westgate' }, { name: 'Bailgate' }, { name: 'Eastgate' }],
    );
    const steps = routeSteps(route, 'Lincoln Cathedral');
    expect(steps.map((s) => s.text)).toEqual([
      'Head along Westgate',
      'Turn right onto Bailgate',
      'Turn left onto Eastgate',
      'Arrive at Lincoln Cathedral',
    ]);
    expect(steps.map((s) => s.atM)).toEqual([0, 200, 350, 450]);
  });

  it('names paths and cycle paths, and folds in tiny unnamed bits', () => {
    const route = makeRoute(
      [
        [0, 0],
        [0, 200],
        [0, 205], // a 5 m join
        [-200, 205],
      ],
      [{ name: 'High Street' }, { name: null, cls: CLASS.path }, { name: null, cls: CLASS.cycleway }],
    );
    expect(routeSteps(route, 'Home').map((s) => s.text)).toEqual([
      'Head along High Street',
      'Turn left onto the cycle path',
      'Arrive at Home',
    ]);
  });

  it('says "continue" when the road name changes but the way goes straight on', () => {
    const route = makeRoute(
      [
        [0, 0],
        [0, 200],
        [5, 400],
      ],
      [{ name: 'Newland' }, { name: 'Orchard Street' }],
    );
    expect(routeSteps(route, 'Home')[1]!.text).toBe('Continue onto Orchard Street');
  });
});

describe('directionPhrase', () => {
  const step = { atM: 500, kind: 'left' as const, text: 'Turn left onto Pottergate' };
  it('says how far ahead, rounded to 10 m, then the turn', () => {
    expect(directionPhrase(step, 104)).toBe('In 100 metres, turn left onto Pottergate.');
  });
  it('says "now" when it is close', () => {
    expect(directionPhrase(step, 20)).toBe('Turn left onto Pottergate now.');
  });
});
