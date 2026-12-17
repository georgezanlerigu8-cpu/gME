import { GearCoach, type CoachOutput, type Fix } from '../core/coach';
import type { ElevationGrid } from '../core/elevation';
import { heightAt } from '../core/elevation';
import type { BikeSetup, Gear } from '../core/gears';
import { RideTracker } from '../core/rideStats';
import type { BandSpeeds } from '../core/slope';
import type { RideRecord } from '../core/appData';
import type { Speaker } from '../platform/speech';
import type { ScreenKeeper, WakeStatus } from '../platform/wakeLock';
import type { GpsError } from '../platform/gps';
import type { RoadIndex } from '../core/roadFollow';
import { toBNG, type GridPoint } from '../core/geo';
import type { RouteOption } from '../core/planner';
import { RouteGuide, type GuideUpdate } from '../core/routeGuide';
import type { StepKind } from '../core/directions';

/** A planned route to ride, and how to find a new way to the same place if you leave it. */
export interface RidePlan {
  option: RouteOption;
  destination: string;
  replan: (from: GridPoint) => RouteOption | null;
}

/** What the ride screen shows about the route. */
export interface RouteView {
  destination: string;
  /** The next direction, e.g. "Turn left onto Pottergate". */
  next: string | null;
  /** Which way the next direction goes, for its arrow. */
  nextKind: StepKind | null;
  distanceM: number | null;
  offRoute: boolean;
  arrived: boolean;
}

/** Wait at least this long between looking for a new way, so a wrong turn doesn't set off a stream of them. */
export const REPLAN_GAP_MS = 15_000;
export const NO_NEW_WAY = "You're off the route and I couldn't find a new way from here.";

export interface RideView {
  gear: Gear;
  output: CoachOutput | null;
  lastSaid: string | null;
  wake: WakeStatus;
  speechOk: boolean;
  gpsError: GpsError | null;
  hillDataOk: boolean;
  elapsedS: number;
  distanceM: number;
  climbM: number;
  route: RouteView | null;
}

export interface RideDeps {
  speaker: Speaker;
  keeper: ScreenKeeper;
  watch: (onFix: (f: Fix) => void, onError: (e: GpsError) => void) => () => void;
  now: () => number;
}

/** Wires GPS, coach, speech and wake lock together for one ride. */
export class RideSession {
  private coach: GearCoach | null;
  private tracker = new RideTracker();
  private stopGps: (() => void) | null = null;
  private startedAt = 0;
  private ended = false;
  private lastReplanAt = -Infinity;
  private noWaySaid = false;
  view: RideView;
  onChange: (v: RideView) => void = () => {};

  constructor(
    private deps: RideDeps,
    private grid: ElevationGrid | null,
    bike: BikeSetup,
    speeds: BandSpeeds,
    roads: RoadIndex | null = null,
    private plan: RidePlan | null = null,
  ) {
    this.coach = grid ? new GearCoach({ grid, bike, speeds, ...(roads ? { roads } : {}) }) : null;
    this.view = {
      gear: { left: 2, right: 4 },
      output: null,
      lastSaid: null,
      wake: 'off',
      speechOk: deps.speaker.available,
      gpsError: null,
      hillDataOk: grid !== null,
      elapsedS: 0,
      distanceM: 0,
      climbM: 0,
      route: plan && this.coach ? { destination: plan.destination, next: null, nextKind: null, distanceM: null, offRoute: false, arrived: false } : null,
    };
  }

  private follow(option: RouteOption): RouteGuide {
    const guide = new RouteGuide(option.route.points, option.steps);
    this.coach?.setRoute(guide);
    return guide;
  }

  private emit(patch: Partial<RideView>): void {
    // Once ended, stay ended: on iPhone the screen lock lets go a moment after End ride,
    // and a late GPS reading can still arrive. Neither may bring the ride screen back.
    if (this.ended) return;
    this.view = { ...this.view, ...patch };
    this.onChange(this.view);
  }

  private say(text: string): void {
    this.deps.speaker.say(text);
    this.emit({ lastSaid: text });
  }

  /** Must be called straight from the Start button's tap, so iOS allows speech. */
  start(): void {
    this.startedAt = this.deps.now();
    if (this.coach) {
      let phrase = this.coach.start();
      if (this.plan) phrase += ` ${this.follow(this.plan.option).startPhrase()}`;
      this.coach.spoke(phrase, this.startedAt);
      this.emit({ gear: this.coach.gear });
      this.say(phrase.trim());
    } else {
      this.say('Ride started. Hill data is not loaded, so gear tips are off.');
    }
    this.deps.keeper.onChange = (wake) => this.emit({ wake });
    void this.deps.keeper.keepOn();
    this.stopGps = this.deps.watch(
      (f) => this.onFix(f),
      (gpsError) => this.emit({ gpsError }),
    );
  }

  private onFix(f: Fix): void {
    const elapsedS = Math.round((this.deps.now() - this.startedAt) / 1000);
    if (!this.coach) {
      this.emit({ elapsedS, gpsError: null });
      return;
    }
    const out = this.coach.update(f);
    if (out.point) this.tracker.add(out.point, this.grid ? heightAt(this.grid, out.point) : null);
    if (out.say) this.say(out.say);
    const route = this.routeView(out.nav ?? null, f);
    this.emit({
      route,
      output: out,
      gear: this.coach.gear,
      gpsError: null,
      elapsedS,
      distanceM: this.tracker.distanceM,
      climbM: this.tracker.climbM,
    });
  }

  /** The route part of the view; finds a new way if you've left the route. */
  private routeView(nav: GuideUpdate | null, f: Fix): RouteView | null {
    const plan = this.plan;
    if (!plan || !this.coach) return null;
    const base = { destination: plan.destination };
    if (!nav) return this.view.route;
    if (nav.offRoute) {
      if (f.t - this.lastReplanAt >= REPLAN_GAP_MS) {
        this.lastReplanAt = f.t;
        const fresh = plan.replan(toBNG(f.lat, f.lon));
        if (fresh) {
          this.noWaySaid = false;
          const text = `New route. ${this.follow(fresh).startPhrase()}`;
          this.coach.spoke(text, f.t);
          this.say(text);
          const first = fresh.steps[1];
          return { ...base, next: first?.text ?? null, nextKind: first?.kind ?? null, distanceM: first ? Math.round(first.atM) : null, offRoute: false, arrived: false };
        }
        if (!this.noWaySaid) {
          this.noWaySaid = true;
          this.coach.spoke(NO_NEW_WAY, f.t);
          this.say(NO_NEW_WAY);
        }
      }
      return { ...base, next: null, nextKind: null, distanceM: null, offRoute: true, arrived: false };
    }
    return {
      ...base,
      next: nav.next?.step.text ?? null,
      nextKind: nav.next?.step.kind ?? null,
      distanceM: nav.next ? Math.round(nav.next.distanceM) : null,
      offRoute: false,
      arrived: nav.arrived,
    };
  }

  setGear(g: Gear): void {
    this.coach?.setGear(g);
    this.emit({ gear: g });
  }

  /** Stops everything and returns the ride to save. */
  finish(): RideRecord {
    this.ended = true;
    this.deps.keeper.onChange = () => {};
    this.stopGps?.();
    this.stopGps = null;
    this.deps.speaker.stop();
    void this.deps.keeper.letSleep();
    const durationS = Math.round((this.deps.now() - this.startedAt) / 1000);
    return {
      id: `ride-${this.startedAt}`,
      startedAt: new Date(this.startedAt).toISOString(),
      durationS,
      distanceM: Math.round(this.tracker.distanceM),
      climbM: Math.round(this.tracker.climbM),
    };
  }
}
