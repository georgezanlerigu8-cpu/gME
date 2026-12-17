import { describe, it, expect } from 'vitest';
import { RouteGuide, OFF_ROUTE_FIXES } from './routeGuide';
import type { Step } from './directions';

const pt = (e: number, n: number) => ({ e, n });
// 400 m east, then 300 m north: one left turn at 400 m.
const points = [pt(1000, 1000), pt(1400, 1000), pt(1400, 1300)];
const steps: Step[] = [
  { atM: 0, kind: 'depart', text: 'Head along Long Road' },
  { atM: 400, kind: 'left', text: 'Turn left onto Up Street' },
  { atM: 700, kind: 'arrive', text: 'Arrive at the Castle' },
];

describe('RouteGuide', () => {
  it('knows how far along the route you are, and how far off it', () => {
    const g = new RouteGuide(points, steps);
    expect(g.lengthM).toBe(700);
    const u = g.update(pt(1100, 1005), { far: true, now: true });
    expect(u.alongM).toBeCloseTo(100, 0);
    expect(u.offM).toBeCloseTo(5, 0);
    expect(u.point).toEqual(pt(1100, 1000));
    expect(u.next?.step.text).toBe('Turn left onto Up Street');
    expect(u.next?.distanceM).toBeCloseTo(300, 0);
  });

  it('opens with the first direction', () => {
    expect(new RouteGuide(points, steps).startPhrase()).toBe('Head along Long Road.');
  });

  it('calls a turn about 150 m before, and again as you reach it, once each', () => {
    const g = new RouteGuide(points, steps);
    expect(g.update(pt(1200, 1000), { far: true, now: true }).say).toBeUndefined(); // 200 m to go
    expect(g.update(pt(1260, 1000), { far: true, now: true }).say).toBe('In 140 metres, turn left onto Up Street.');
    expect(g.update(pt(1300, 1000), { far: true, now: true }).say).toBeUndefined();
    expect(g.update(pt(1380, 1000), { far: true, now: true }).say).toBe('Turn left onto Up Street now.');
    expect(g.update(pt(1395, 1000), { far: true, now: true }).say).toBeUndefined();
  });

  it('holds a far call while something else is being said, but not a "now" call', () => {
    const g = new RouteGuide(points, steps);
    expect(g.update(pt(1260, 1000), { far: false, now: true }).say).toBeUndefined();
    expect(g.update(pt(1270, 1000), { far: true, now: true }).say).toBe('In 130 metres, turn left onto Up Street.');
    const h = new RouteGuide(points, steps);
    expect(h.update(pt(1380, 1000), { far: false, now: true }).say).toBe('Turn left onto Up Street now.');
  });

  it('skips the far call if you are already close when it would be due', () => {
    const g = new RouteGuide(points, steps);
    expect(g.update(pt(1385, 1000), { far: true, now: true }).say).toBe('Turn left onto Up Street now.');
  });

  it('says when you have arrived, once', () => {
    const g = new RouteGuide(points, steps);
    g.update(pt(1400, 1100), { far: true, now: true });
    const u = g.update(pt(1400, 1290), { far: true, now: true });
    expect(u.arrived).toBe(true);
    expect(u.say).toBe("You've arrived at the Castle.");
    expect(g.update(pt(1400, 1300), { far: true, now: true }).say).toBeUndefined();
  });

  it('only counts you off the route after several readings more than 40 m away', () => {
    const g = new RouteGuide(points, steps);
    g.update(pt(1100, 1000), { far: true, now: true });
    for (let i = 1; i < OFF_ROUTE_FIXES; i++) expect(g.update(pt(1150, 1060), { far: true, now: true }).offRoute).toBe(false);
    expect(g.update(pt(1150, 1060), { far: true, now: true }).offRoute).toBe(true);
    expect(g.update(pt(1160, 1002), { far: true, now: true }).offRoute).toBe(false);
  });

  it('does not jump ahead to a later part of the route that passes nearby', () => {
    // Out 300 m east and back again on a parallel road 20 m north.
    const loop = [pt(0, 0), pt(300, 0), pt(300, 20), pt(0, 20)];
    const g = new RouteGuide(loop, [
      { atM: 0, kind: 'depart', text: 'Head along Out Road' },
      { atM: 320, kind: 'arrive', text: 'Arrive at home' },
    ]);
    const u = g.update(pt(50, 8), { far: true, now: true });
    expect(u.alongM).toBeCloseTo(50, 0);
  });

  it('gives the path ahead along the route, round the corner', () => {
    const g = new RouteGuide(points, steps);
    const path = g.pathAhead(350, 100, 25);
    expect(path).toHaveLength(5);
    expect(path[0]).toEqual(pt(1350, 1000));
    expect(path[2]).toEqual(pt(1400, 1000));
    expect(path[4]).toEqual(pt(1400, 1050));
  });

  it('stops the path ahead at the end of the route', () => {
    const g = new RouteGuide(points, steps);
    const path = g.pathAhead(650, 250, 25);
    expect(path[path.length - 1]).toEqual(pt(1400, 1300));
    expect(path).toHaveLength(3);
  });
});
