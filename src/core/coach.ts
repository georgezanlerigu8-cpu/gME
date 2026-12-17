import type { ElevationGrid } from './elevation';
import { type GridPoint, toBNG, inLincoln, gridBearing, gridDistance } from './geo';
import { type BikeSetup, type Gear, isFrontShift, sameGear } from './gears';
import { bestGear, recommendGear, targetMetresPerTurn } from './gearChoice';
import { type ProfileSample, profileAlong, nextBandChange, warningDistanceM, LOOKAHEAD_M, SAMPLE_STEP_M } from './lookahead';
import { type RoadIndex, type Snap, pathAhead, snapToRoad, straightPath } from './roadFollow';
import { changeKind, changePhrase, offMapPhrase, startPhrase } from './phrases';
import { OFF_ROUTE_M, type GuideUpdate, type RouteGuide } from './routeGuide';
import { type BandSpeeds, slopeBand } from './slope';

/** One GPS reading. */
export interface Fix {
  /** Time in milliseconds. */
  t: number;
  lat: number;
  lon: number;
  accuracyM: number;
  /** Null when the phone doesn't know. */
  speedMps: number | null;
  /** Compass heading, degrees from true north. Null when standing still. */
  headingDeg: number | null;
}

export type CoachStatus = 'ok' | 'stopped' | 'badFix' | 'offMap' | 'noHeading' | 'noData';

export interface CoachOutput {
  status: CoachStatus;
  /** Words to speak, if any. */
  say?: string;
  speedKmh?: number;
  /** Accepted position on the grid (not set for bad or off-map readings). */
  point?: GridPoint;
  /** Direction of travel on the grid, degrees (for turning the map). */
  bearingDeg?: number;
  /** Next 250 m of hill, for the Hill Ahead strip. */
  profile?: ProfileSample[];
  /** A coming gear change, for highlighting the dial. */
  upcoming?: { gear: Gear; distanceM: number; kind: 'climb' | 'downhill' | 'easier' };
  /** Where you are on a planned route, and the next direction. */
  nav?: GuideUpdate;
}

/** Roughly how long the phone takes to say something: about 2.5 words a second, plus a pause. */
export function speechMs(text: string): number {
  return 600 + text.split(/\s+/).filter(Boolean).length * 400;
}

export const MIN_SPEED_KMH = 3;
export const MAX_ACCURACY_M = 25;
export const MAX_JUMP_MPS = 50;
export const MIN_GAP_MS = 10_000;
/** Extra warning for changes on the left (front) shifter, which need easing off first. */
export const FRONT_SHIFT_EXTRA_M = 20;
/** Moved at least this far to trust a heading worked out from two positions. */
const MIN_MOVE_FOR_HEADING_M = 3;

export interface CoachOptions {
  grid: ElevationGrid;
  bike: BikeSetup;
  speeds: BandSpeeds;
  /** Lincoln's roads, to follow the road ahead. Without them we look straight ahead. */
  roads?: RoadIndex;
}

interface Accepted {
  t: number;
  p: GridPoint;
}

/**
 * The gear coach. Feed it GPS readings; it says what to tell the rider.
 * It can't see the gears, so it assumes the rider did what it last said,
 * unless corrected with setGear().
 */
export class GearCoach {
  private opts: CoachOptions;
  private current: Gear = { left: 2, right: 4 };
  private last: Accepted | null = null;
  private lastSayAt = -Infinity;
  private offMapSaid = false;

  private snap: Snap | null = null;
  private route: RouteGuide | null = null;
  /** Until this time (ms) the phone is still speaking, so a gear tip waits. */
  private busyUntil = -Infinity;

  constructor(opts: CoachOptions) {
    this.opts = opts;
  }

  get gear(): Gear {
    return this.current;
  }

  /** Call when the ride starts. Returns the starting instruction. */
  start(): string {
    const target = targetMetresPerTurn(this.opts.speeds.flat);
    this.current = bestGear(this.opts.bike, target, 2);
    this.last = null;
    this.lastSayAt = -Infinity;
    this.busyUntil = -Infinity;
    this.offMapSaid = false;
    return startPhrase(this.current);
  }

  /** Follow a planned route (or stop following one with null). */
  setRoute(route: RouteGuide | null): void {
    this.route = route;
  }

  /** Tell the coach something was just said, so gear tips wait until it's finished. */
  spoke(text: string, t: number): void {
    this.busyUntil = t + speechMs(text);
  }

  /** The rider says they're in a different gear. */
  setGear(g: Gear): void {
    this.current = g;
  }

  update(fix: Fix): CoachOutput {
    // Rule 2: bad accuracy.
    if (!(fix.accuracyM <= MAX_ACCURACY_M)) return { status: 'badFix' };

    const p = toBNG(fix.lat, fix.lon);

    // Rule 3: outside Lincoln — say so once, keep running.
    if (!inLincoln(p)) {
      if (this.offMapSaid) return { status: 'offMap' };
      this.offMapSaid = true;
      return { status: 'offMap', say: offMapPhrase() };
    }
    this.offMapSaid = false;

    // Rule 2: impossible jump.
    const prev = this.last;
    if (prev) {
      const dt = (fix.t - prev.t) / 1000;
      const moved = gridDistance(prev.p, p);
      if (dt <= 0 || moved / dt > MAX_JUMP_MPS) return { status: 'badFix' };
    }
    this.last = { t: fix.t, p };

    const speedKmh = this.speedKmh(fix, prev, p);
    const bearing = this.bearing(fix, prev, p);

    // Rule 6: no heading → can't look ahead.
    if (bearing === null) return { status: 'noHeading', speedKmh, point: p };

    const moving = speedKmh >= MIN_SPEED_KMH;
    const quiet = fix.t < this.busyUntil;

    // On a planned route, look ahead along it; directions are called while moving.
    const nav = this.route?.update(p, { far: moving && !quiet, now: moving }) ?? null;
    const routePath = nav && nav.offM <= OFF_ROUTE_M ? this.route!.pathAhead(nav.alongM, LOOKAHEAD_M, SAMPLE_STEP_M) : null;

    // Otherwise follow the road you're on if we can find it, or look straight ahead.
    const roads = this.opts.roads;
    let here: GridPoint;
    let path: GridPoint[];
    if (routePath && routePath.length >= 2) {
      here = nav!.point;
      path = routePath;
    } else {
      this.snap = roads ? snapToRoad(roads, p, bearing, this.snap) : null;
      here = this.snap ? this.snap.point : p;
      path = roads && this.snap ? pathAhead(roads, this.snap, LOOKAHEAD_M, SAMPLE_STEP_M) : straightPath(p, bearing, LOOKAHEAD_M, SAMPLE_STEP_M);
    }
    const base = { speedKmh, point: here, bearingDeg: bearing, ...(nav ? { nav } : {}) };
    const profile = profileAlong(this.opts.grid, path);
    if (!profile) return this.finish(fix.t, { status: 'noData', ...base }, nav?.say);

    // Rule 1: stopped or walking — show the hill, say nothing.
    if (!moving) return { status: 'stopped', ...base, profile };

    const out: CoachOutput = { status: 'ok', ...base, profile };
    const gearSay = this.gearTip(fix, out, profile, speedKmh, quiet && !nav?.say);
    return this.finish(fix.t, out, nav?.say, gearSay);
  }

  /** Puts a direction and a gear tip into one sentence, direction first, so neither talks over the other. */
  private finish(t: number, out: CoachOutput, direction?: string, gear?: string): CoachOutput {
    const say = [direction, gear].filter(Boolean).join(' ');
    if (say) {
      out.say = say;
      this.spoke(say, t);
    }
    return out;
  }

  /** The gear tip for this reading, if one is due; sets out.upcoming for the dial. */
  private gearTip(fix: Fix, out: CoachOutput, profile: ProfileSample[], speedKmh: number, hold: boolean): string | undefined {
    const { bike, speeds } = this.opts;

    // Coach for what's coming if it's within the warning distance, otherwise for the ground here.
    // (Once warned about a hill, the rider stays in the hill gear for the last few flat metres.)
    // A change needing the left shifter is warned about 20 m earlier, so there's time to ease off.
    const change = nextBandChange(profile);
    const warnM = warningDistanceM(speedKmh);
    let soon = change && change.distanceM <= warnM ? change : null;
    if (change && !soon && change.distanceM <= warnM + FRONT_SHIFT_EXTRA_M) {
      const ahead = recommendGear(bike, change.to, this.current, speeds);
      if (ahead.change && isFrontShift(this.current, ahead.gear)) soon = change;
    }
    const band = soon ? soon.to : slopeBand(profile[0]!.slopePct);
    const r = recommendGear(bike, band, this.current, speeds);
    const rec = r.change
      ? { gear: r.gear, distanceM: soon ? soon.distanceM : 0, kind: soon ? changeKind(soon.from, soon.to) : ('easier' as const) }
      : null;
    if (!rec) return undefined;

    out.upcoming = rec;
    // Rule 4: at most one instruction every 10 s, never to the current gear, and not over other words.
    if (sameGear(rec.gear, this.current)) return undefined;
    if (fix.t - this.lastSayAt < MIN_GAP_MS || hold) return undefined;

    this.lastSayAt = fix.t;
    const easeOff = isFrontShift(this.current, rec.gear);
    const say = changePhrase(rec.kind, rec.distanceM, this.current, rec.gear, easeOff);
    this.current = rec.gear;
    return say;
  }

  private speedKmh(fix: Fix, prev: Accepted | null, p: GridPoint): number {
    if (fix.speedMps !== null && fix.speedMps >= 0) return fix.speedMps * 3.6;
    if (!prev) return 0;
    const dt = (fix.t - prev.t) / 1000;
    return dt > 0 ? (gridDistance(prev.p, p) / dt) * 3.6 : 0;
  }

  private bearing(fix: Fix, prev: Accepted | null, p: GridPoint): number | null {
    if (fix.headingDeg !== null && Number.isFinite(fix.headingDeg)) {
      return gridBearing(fix.headingDeg, fix.lat, fix.lon);
    }
    if (prev && gridDistance(prev.p, p) >= MIN_MOVE_FOR_HEADING_M) {
      const deg = (Math.atan2(p.e - prev.p.e, p.n - prev.p.n) * 180) / Math.PI;
      return (deg + 360) % 360;
    }
    return null;
  }
}
