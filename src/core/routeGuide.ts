import { directionPhrase, type Step } from './directions';
import { gridDistance, type GridPoint } from './geo';
import { NOW_THRESHOLD_M } from './phrases';

/**
 * Following a planned route while riding: where you are along it, the next direction to give,
 * and whether you've gone off it. Directions are called twice: about 150 m before a turn, and
 * again as you reach it.
 */

/** Further than this from the route counts as off it. GPS is often 10 m out, so allow plenty. */
export const OFF_ROUTE_M = 40;
/** This many readings in a row off the route before we say so (one bad reading shouldn't). */
export const OFF_ROUTE_FIXES = 3;
/** The first call for a turn comes this far before it. */
export const FAR_CALL_M = 150;
/** Within this of the end, you've arrived. */
export const ARRIVE_M = 25;
/** Look for you this far behind and ahead of where you were, so a route that doubles back doesn't confuse us. */
const BEHIND_M = 60;
const AHEAD_M = 400;

export interface GuideUpdate {
  /** Metres from the start of the route. */
  alongM: number;
  /** Metres from the nearest point of the route. */
  offM: number;
  /** That nearest point. */
  point: GridPoint;
  /** The next direction and how far away it is. */
  next: { step: Step; distanceM: number } | null;
  /** True once you've been well off the route for several readings. */
  offRoute: boolean;
  arrived: boolean;
  /** Words to speak, if any. */
  say?: string;
}

/** May a call be spoken now? A far call waits while something else is being said; a "now" call doesn't. */
export interface MaySpeak {
  far: boolean;
  now: boolean;
}

export class RouteGuide {
  readonly lengthM: number;
  private cum: number[];
  private progressM = 0;
  private offCount = 0;
  private farSaid = new Set<number>();
  private nowSaid = new Set<number>();
  private arrivedSaid = false;

  constructor(
    readonly points: GridPoint[],
    readonly steps: Step[],
  ) {
    this.cum = [0];
    for (let i = 1; i < points.length; i++) this.cum.push(this.cum[i - 1]! + gridDistance(points[i - 1]!, points[i]!));
    this.lengthM = this.cum[this.cum.length - 1] ?? 0;
  }

  /** What to say as the ride starts: "Head along Campus Way." */
  startPhrase(): string {
    const first = this.steps[0];
    return first ? `${first.text}.` : '';
  }

  update(p: GridPoint, may: MaySpeak): GuideUpdate {
    const near = this.locate(p);
    const onRoute = near.offM <= OFF_ROUTE_M;
    this.offCount = onRoute ? 0 : this.offCount + 1;
    if (onRoute) this.progressM = near.alongM;
    const alongM = near.alongM;

    const out: GuideUpdate = {
      alongM,
      offM: near.offM,
      point: near.point,
      next: null,
      offRoute: this.offCount >= OFF_ROUTE_FIXES,
      arrived: false,
    };
    if (!onRoute) return out;

    if (alongM >= this.lengthM - ARRIVE_M) {
      out.arrived = true;
      if (!this.arrivedSaid) {
        this.arrivedSaid = true;
        const last = this.steps[this.steps.length - 1];
        out.say = last?.kind === 'arrive' ? `You've ${last.text.replace(/^Arrive/, 'arrived')}.` : "You've arrived.";
      }
      return out;
    }

    const i = this.steps.findIndex((s, k) => k > 0 && s.atM > alongM);
    if (i < 0) return out;
    const step = this.steps[i]!;
    const distanceM = step.atM - alongM;
    out.next = { step, distanceM };
    if (step.kind === 'arrive') return out; // arriving is said once you're there

    if (distanceM < NOW_THRESHOLD_M) {
      if (may.now && !this.nowSaid.has(i)) {
        this.nowSaid.add(i);
        this.farSaid.add(i);
        out.say = directionPhrase(step, distanceM);
      }
    } else if (distanceM <= FAR_CALL_M && may.far && !this.farSaid.has(i)) {
      this.farSaid.add(i);
      out.say = directionPhrase(step, distanceM);
    }
    return out;
  }

  /** Points every `stepM` along the route from `alongM`, out to `lengthM` or the end of the route. */
  pathAhead(alongM: number, lengthM: number, stepM: number): GridPoint[] {
    const room = Math.max(0, Math.min(lengthM, this.lengthM - alongM));
    const n = Math.floor(room / stepM + 1e-6);
    const out: GridPoint[] = [];
    for (let k = 0; k <= n; k++) out.push(this.pointAt(alongM + k * stepM));
    return out;
  }

  private pointAt(d: number): GridPoint {
    const pts = this.points;
    if (d <= 0) return pts[0]!;
    if (d >= this.lengthM) return pts[pts.length - 1]!;
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid]! <= d) lo = mid;
      else hi = mid;
    }
    const a = pts[lo]!;
    const b = pts[hi]!;
    const len = this.cum[hi]! - this.cum[lo]!;
    const f = len > 0 ? (d - this.cum[lo]!) / len : 0;
    return { e: a.e + (b.e - a.e) * f, n: a.n + (b.n - a.n) * f };
  }

  /** The nearest point of the route, preferring the stretch around where you were. */
  private locate(p: GridPoint): { alongM: number; offM: number; point: GridPoint } {
    const inWindow = this.nearest(p, this.progressM - BEHIND_M, this.progressM + AHEAD_M);
    if (inWindow.offM <= OFF_ROUTE_M) return inWindow;
    // Not near where we expected: maybe you rejoined further on.
    const anywhere = this.nearest(p, -Infinity, Infinity);
    return anywhere.offM <= OFF_ROUTE_M ? anywhere : inWindow;
  }

  private nearest(p: GridPoint, fromM: number, toM: number): { alongM: number; offM: number; point: GridPoint } {
    let best = { alongM: this.progressM, offM: Infinity, point: this.points[0]! };
    for (let i = 1; i < this.points.length; i++) {
      const c0 = this.cum[i - 1]!;
      const c1 = this.cum[i]!;
      if (c1 < fromM || c0 > toM) continue;
      const a = this.points[i - 1]!;
      const b = this.points[i]!;
      const len = c1 - c0;
      const t = len > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * (b.e - a.e) + (p.n - a.n) * (b.n - a.n)) / (len * len))) : 0;
      const q = { e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t };
      const off = gridDistance(p, q);
      if (off < best.offM) best = { alongM: c0 + t * len, offM: off, point: q };
    }
    return best;
  }
}
