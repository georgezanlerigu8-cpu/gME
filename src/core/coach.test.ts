import { describe, it, expect } from 'vitest';
import { GearCoach, type Fix } from './coach';
import { type ElevationGrid, NO_DATA } from './elevation';
import { fromBNG } from './geo';
import { DEFAULT_BIKE } from './gears';
import { BEGINNER_SPEEDS_KMH } from './slope';
import { CLASS, FLAG, type Roads } from './roadData';
import { indexRoads } from './roadFollow';
import { RouteGuide } from './routeGuide';

/** A patch of Lincoln: flat (10 m) west of E 497600, then an 8% climb eastwards. */
function lincolnRamp(): ElevationGrid {
  const cols = 41;
  const rows = 41;
  const data = new Int16Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const e = 497000 + c * 50;
      const h = e < 497600 ? 10 : 10 + (e - 497600) * 0.08;
      data[r * cols + c] = Math.round(h * 10);
    }
  }
  return {
    meta: { originE: 497000, originN: 371000, cellSize: 50, cols, rows, noData: NO_DATA, unit: 'dm' },
    data,
  };
}

const N = 371500;
function fix(e: number, t: number, over: Partial<Fix> = {}): Fix {
  const { lat, lon } = fromBNG({ e, n: N });
  return { t, lat, lon, accuracyM: 5, speedMps: 4, headingDeg: 90, ...over };
}

function coach() {
  const c = new GearCoach({ grid: lincolnRamp(), bike: DEFAULT_BIKE, speeds: BEGINNER_SPEEDS_KMH });
  c.start();
  return c;
}

describe('GearCoach', () => {
  it('gives a starting gear on the middle ring', () => {
    const c = new GearCoach({ grid: lincolnRamp(), bike: DEFAULT_BIKE, speeds: BEGINNER_SPEEDS_KMH });
    expect(c.start()).toBe('Set left 2, right 4.');
    expect(c.gear).toEqual({ left: 2, right: 4 });
  });

  it('says nothing on flat ground far from the hill', () => {
    const c = coach();
    expect(c.update(fix(497300, 0)).say).toBeUndefined();
  });

  it('warns about the hill once inside the warning distance', () => {
    const c = coach();
    expect(c.update(fix(497450, 0)).say).toBeUndefined(); // 150 m away: too early
    const out = c.update(fix(497550, 12000));
    expect(out.say).toBe('Hill in 50 metres. Ease off, change left to 1, then right to 1.');
    expect(c.gear).toEqual({ left: 1, right: 1 });
  });

  it('warns 20 m earlier when the change needs the left (front) shifter', () => {
    // At 14 km/h the normal warning distance is 60 m; the hill is 75 m away.
    const c = coach();
    const out = c.update(fix(497525, 0));
    expect(out.say).toBe('Hill in 80 metres. Ease off, change left to 1, then right to 1.');
  });

  it('does not warn early when only the right shifter changes', () => {
    const c = coach();
    c.setGear({ left: 1, right: 6 }); // already on the small ring, in its best flat gear
    expect(c.update(fix(497525, 0)).say).toBeUndefined();
    expect(c.update(fix(497550, 12000)).say).toBe('Hill in 50 metres. Change right to 1.');
  });

  it('does not repeat the warning once the rider is assumed to have changed', () => {
    const c = coach();
    c.update(fix(497550, 0));
    expect(c.update(fix(497560, 2500)).say).toBeUndefined();
    expect(c.update(fix(497580, 15000)).say).toBeUndefined();
  });

  it('exposes the hill profile for the screen', () => {
    const c = coach();
    const out = c.update(fix(497300, 0));
    expect(out.status).toBe('ok');
    expect(out.profile).toHaveLength(11);
  });

  describe('rule 1: below 3 km/h no announcements', () => {
    it('stays quiet when stopped at lights', () => {
      const c = coach();
      const out = c.update(fix(497550, 0, { speedMps: 0.5 }));
      expect(out.say).toBeUndefined();
      expect(out.status).toBe('stopped');
    });
  });

  describe('rule 2: bad GPS is ignored', () => {
    it('ignores readings with accuracy worse than 25 m', () => {
      const c = coach();
      const out = c.update(fix(497550, 0, { accuracyM: 30 }));
      expect(out.status).toBe('badFix');
      expect(out.say).toBeUndefined();
    });

    it('ignores a jump of more than 50 m in 1 s', () => {
      const c = coach();
      c.update(fix(497300, 0));
      const out = c.update(fix(497550, 1000));
      expect(out.status).toBe('badFix');
      expect(out.say).toBeUndefined();
    });
  });

  describe('rule 3: outside Lincoln', () => {
    const london = { lat: 51.5, lon: -0.12 };
    it('says the off-map phrase once, then resumes when back inside', () => {
      const c = coach();
      const a = c.update({ ...fix(0, 0), ...london });
      expect(a.say).toBe("You're outside the Lincoln map, gear tips paused.");
      expect(a.status).toBe('offMap');
      expect(c.update({ ...fix(0, 20000), ...london }).say).toBeUndefined();
      const back = c.update(fix(497550, 40000));
      expect(back.status).toBe('ok');
      expect(back.say).toBe('Hill in 50 metres. Ease off, change left to 1, then right to 1.');
    });

    it('says it again after leaving a second time', () => {
      const c = coach();
      c.update({ ...fix(0, 0), ...london });
      c.update(fix(497300, 20000));
      expect(c.update({ ...fix(0, 40000), ...london }).say).toBe(
        "You're outside the Lincoln map, gear tips paused.",
      );
    });
  });

  describe('rule 4: at most one instruction every 10 s', () => {
    it('holds back a second instruction until 10 s have passed', () => {
      const c = coach();
      expect(c.update(fix(497550, 0)).say).toBeDefined();
      c.setGear({ left: 2, right: 4 }); // rider says they're still in the old gear
      expect(c.update(fix(497570, 5000)).say).toBeUndefined();
      expect(c.update(fix(497590, 10000)).say).toBe('Ease off, change left to 1, then right to 1 now.');
    });

    it('never tells the rider to change into the gear they are already in', () => {
      const c = coach();
      c.setGear({ left: 1, right: 1 });
      expect(c.update(fix(497550, 0)).say).toBeUndefined();
    });
  });

  describe('rule 6: no heading, no look-ahead', () => {
    it('gives no warning without a heading and no earlier position', () => {
      const c = coach();
      const out = c.update(fix(497550, 0, { headingDeg: null }));
      expect(out.say).toBeUndefined();
      expect(out.status).toBe('noHeading');
    });

    it('works out the heading from movement when the phone gives none', () => {
      const c = coach();
      c.update(fix(497530, 0, { headingDeg: null }));
      expect(c.update(fix(497550, 5000, { headingDeg: null })).say).toBe(
        'Hill in 50 metres. Ease off, change left to 1, then right to 1.',
      );
    });
  });

  it('works out speed from movement when the phone gives none', () => {
    const c = coach();
    c.update(fix(497500, 0, { speedMps: null }));
    // 2 m in 5 s = 1.4 km/h → stopped
    expect(c.update(fix(497502, 5000, { speedMps: null })).status).toBe('stopped');
  });
});

describe('GearCoach position output', () => {
  it('reports the accepted grid position, but not for bad readings', () => {
    const c = coach();
    expect(c.update(fix(497300, 0)).point?.e).toBeCloseTo(497300, 0);
    expect(c.update(fix(497310, 3000, { accuracyM: 99 })).point).toBeUndefined();
  });

  it('reports the direction of travel on the grid, for turning the map', () => {
    const c = coach();
    const out = c.update(fix(497300, 0, { headingDeg: null }));
    expect(out.bearingDeg).toBeUndefined();
    const moved = c.update(fix(497320, 5000, { headingDeg: null }));
    expect(moved.bearingDeg).toBeCloseTo(90, 0);
  });
});

describe('GearCoach following the road', () => {
  // Riding north, the road bends east after 20 m, straight towards the climb at E 497600.
  const bend: Roads = {
    nodes: [{ e: 497560, n: N - 100 }, { e: 497560, n: N + 20 }, { e: 497900, n: N + 20 }],
    names: [],
    areas: [],
    edges: [
      { from: 0, to: 1, cls: CLASS.minor, flags: FLAG.bikeForward | FLAG.bikeBackward, name: null, lengthM: 120, points: [{ e: 497560, n: N - 100 }, { e: 497560, n: N + 20 }] },
      { from: 1, to: 2, cls: CLASS.minor, flags: FLAG.bikeForward | FLAG.bikeBackward, name: null, lengthM: 340, points: [{ e: 497560, n: N + 20 }, { e: 497900, n: N + 20 }] },
    ],
  };
  const north = (e: number, t: number) => fix(e, t, { headingDeg: 0 });

  it('sees a hill round the bend that a straight look-ahead would miss', () => {
    const straight = coach();
    expect(straight.update(north(497563, 0)).upcoming?.kind).not.toBe('climb');

    const c = new GearCoach({ grid: lincolnRamp(), bike: DEFAULT_BIKE, speeds: BEGINNER_SPEEDS_KMH, roads: indexRoads(bend) });
    c.start();
    expect(c.update(north(497563, 0)).upcoming?.kind).toBe('climb');
  });

  it('puts the rider dot on the road and the hill line along it', () => {
    const c = new GearCoach({ grid: lincolnRamp(), bike: DEFAULT_BIKE, speeds: BEGINNER_SPEEDS_KMH, roads: indexRoads(bend) });
    c.start();
    const out = c.update(north(497566, 0));
    expect(out.point!.e).toBeCloseTo(497560);
    expect(out.profile![2]!.p.e).toBeCloseTo(497590); // 20 m north, then 30 m east
  });

  it('falls back to looking straight ahead away from any road', () => {
    const c = new GearCoach({ grid: lincolnRamp(), bike: DEFAULT_BIKE, speeds: BEGINNER_SPEEDS_KMH, roads: indexRoads(bend) });
    c.start();
    const out = c.update(north(497300, 0));
    expect(out.point!.e).toBeCloseTo(497300);
    // 100 m straight on. (True north is about 1° off grid north here, so it drifts 2 m west.)
    expect(out.profile![4]!.p.n).toBeCloseTo(N + 100, 0);
    expect(Math.abs(out.profile![4]!.p.e - 497300)).toBeLessThan(3);
  });
});

describe('GearCoach on a planned route', () => {
  /** East along the test street, then left (north) at `turnE`. */
  const routeTurningAt = (turnE: number) => {
    const points = [
      { e: 497000, n: N },
      { e: turnE, n: N },
      { e: turnE, n: N + 400 },
    ];
    const along = turnE - 497000;
    return new RouteGuide(points, [
      { atM: 0, kind: 'depart', text: 'Head along Test Street' },
      { atM: along, kind: 'left', text: 'Turn left onto Up Street' },
      { atM: along + 400, kind: 'arrive', text: 'Arrive at the top' },
    ]);
  };
  const routed = (guide: RouteGuide) => {
    const c = new GearCoach({ grid: lincolnRamp(), bike: DEFAULT_BIKE, speeds: BEGINNER_SPEEDS_KMH });
    c.start();
    c.setRoute(guide);
    return c;
  };

  it('looks ahead along the route, so a hill you turn away from is not called', () => {
    // Straight on is the 8% ramp 50 m away, but the route turns left onto flat ground first.
    const c = routed(routeTurningAt(497560));
    const out = c.update(fix(497550, 0));
    expect(out.say).toBe('Turn left onto Up Street now.');
    expect(out.upcoming).toBeUndefined();
    expect(out.nav?.next?.step.text).toBe('Turn left onto Up Street');
  });

  it('says a direction and a gear change together, direction first, rather than talking over itself', () => {
    const c = routed(routeTurningAt(497640));
    const out = c.update(fix(497590, 0));
    expect(out.say).toBe('In 50 metres, turn left onto Up Street. Ease off, change left to 1, then right to 1 now.');
  });

  it('holds a gear tip until the direction before it has been said', () => {
    const c = routed(routeTurningAt(497640));
    expect(c.update(fix(497490, 0)).say).toBe('In 150 metres, turn left onto Up Street.');
    expect(c.update(fix(497550, 2000)).say).toBeUndefined();
    const later = c.update(fix(497560, 4000)).say;
    expect(later).toMatch(/^(Hill in \d+ metres\. )?(Ease off, change|Change) /);
  });

  it('says nothing about the route while stopped', () => {
    const c = routed(routeTurningAt(497560));
    expect(c.update(fix(497550, 0, { speedMps: 0 })).say).toBeUndefined();
    expect(c.update(fix(497552, 2000)).say).toBe('Turn left onto Up Street now.');
  });
});
