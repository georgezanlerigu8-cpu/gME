import type { RideRecord } from './appData';

/** Adds up distance and climbing during a ride from accepted positions. */
export class RideTracker {
  distanceM = 0;
  climbM = 0;
  private lastP: { e: number; n: number } | null = null;
  /** Height at the last low point — climbs under 1 m are treated as noise. */
  private base: number | null = null;
  private static readonly CLIMB_NOISE_M = 1;

  add(p: { e: number; n: number }, heightM: number | null): void {
    if (this.lastP) this.distanceM += Math.hypot(p.e - this.lastP.e, p.n - this.lastP.n);
    this.lastP = p;
    if (heightM === null) return;
    if (this.base === null || heightM < this.base) {
      this.base = heightM;
    } else if (heightM - this.base >= RideTracker.CLIMB_NOISE_M) {
      this.climbM += heightM - this.base;
      this.base = heightM;
    }
  }
}

export interface WeekSummary {
  rides: number;
  minutes: number;
  climbM: number;
}

/** Weekly ring targets — a gentle start for a new rider. */
export const WEEK_GOALS: WeekSummary = { rides: 3, minutes: 90, climbM: 300 };

/** Monday 00:00 local time of the week containing `now`. */
export function startOfWeek(now: Date): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return d;
}

export function summariseWeek(rides: RideRecord[], now: Date): WeekSummary {
  const from = startOfWeek(now).getTime();
  const thisWeek = rides.filter((r) => {
    const t = Date.parse(r.startedAt);
    return t >= from && t <= now.getTime();
  });
  return {
    rides: thisWeek.length,
    minutes: Math.round(thisWeek.reduce((s, r) => s + r.durationS, 0) / 60),
    climbM: Math.round(thisWeek.reduce((s, r) => s + r.climbM, 0)),
  };
}
