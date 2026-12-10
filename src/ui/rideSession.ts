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
  view: RideView;
  onChange: (v: RideView) => void = () => {};

  constructor(
    private deps: RideDeps,
    private grid: ElevationGrid | null,
    bike: BikeSetup,
    speeds: BandSpeeds,
    roads: RoadIndex | null = null,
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
    };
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
      const phrase = this.coach.start();
      this.emit({ gear: this.coach.gear });
      this.say(phrase);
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
    this.emit({
      output: out,
      gear: this.coach.gear,
      gpsError: null,
      elapsedS,
      distanceM: this.tracker.distanceM,
      climbM: this.tracker.climbM,
    });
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
