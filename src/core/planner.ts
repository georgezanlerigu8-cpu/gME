import { routeSteps, type Step } from './directions';
import type { ElevationGrid } from './elevation';
import { gridDistance, type GridPoint } from './geo';
import { bestGear, targetMetresPerTurn } from './gearChoice';
import type { BikeSetup, Gear } from './gears';
import type { ProfileSample } from './lookahead';
import type { Place } from './placeData';
import type { Roads } from './roadData';
import { buildRouteGraph, findRoute, routeProfile, type Route } from './routing';
import { placeItems, search, streetItems, type SearchItem } from './search';
import { BEGINNER_SPEEDS_KMH, slopeBand, type BandSpeeds } from './slope';

/** Plan mode's brain: search, then two routes with everything the Plan screen shows. */
export interface RouteOption {
  route: Route;
  steps: Step[];
  profile: ProfileSample[] | null;
  /** The gear for the first 100 m. */
  startGear: Gear;
}

export interface PlanOptions {
  fastest: RouteOption;
  easiest: RouteOption;
  /** True when both come out the same way, so the screen shows one card. */
  same: boolean;
}

export interface Planner {
  search(query: string): SearchItem[];
  plan(from: GridPoint, to: GridPoint, destination: string): PlanOptions | null;
}

/** The start gear is chosen for the average slope of the first 100 m. */
const START_STRETCH_M = 100;

export function startGear(bike: BikeSetup, profile: ProfileSample[] | null, speeds: BandSpeeds = BEGINNER_SPEEDS_KMH): Gear {
  let pct = 0;
  if (profile && profile.length > 1) {
    const end = profile.find((s) => s.d >= START_STRETCH_M) ?? profile[profile.length - 1]!;
    pct = end.d > 0 ? ((end.h - profile[0]!.h) / end.d) * 100 : 0;
  }
  return bestGear(bike, targetMetresPerTurn(speeds[slopeBand(pct)]));
}

/** Extra climbing that counts as "more": smaller differences are within the height data's noise. */
const CLIMB_SLACK_M = 10;
/** Main-road metres saved before we call it "fewer main roads". */
const BUSY_SLACK_M = 100;

type Hills = Pick<Route, 'climbM' | 'steepestPct'>;

/** True when a is noticeably hillier than b: a steeper steepest bit (as shown, rounded) or 10 m more climbing. */
export function hillier(a: Hills, b: Hills): boolean {
  return Math.round(a.steepestPct) > Math.round(b.steepestPct) || a.climbM > b.climbM + CLIMB_SLACK_M;
}

/**
 * The route to offer as Easiest. Normally the one that avoids both steep hills and main roads,
 * but if dodging main roads made it hillier than the Fastest, the hills-only route instead:
 * for a beginner, the hills matter most.
 */
export function pickEasiest(fastest: Route, easiest: Route, gentlest: () => Route | null): Route {
  return hillier(easiest, fastest) ? (gentlest() ?? easiest) : easiest;
}

/** What the Easiest route really gains over the Fastest, for its card. */
export function easiestReasons(easy: Route, fast: Route): string[] {
  const out: string[] = [];
  if (Math.round(easy.steepestPct) < Math.round(fast.steepestPct)) out.push('gentler hills');
  if (easy.climbM < fast.climbM - CLIMB_SLACK_M) out.push('less climbing');
  if (easy.busyM < fast.busyM - BUSY_SLACK_M) out.push('fewer main roads');
  return out;
}

export function makePlanner(roads: Roads, places: Place[], grid: ElevationGrid | null, bike: BikeSetup, home: GridPoint | null): Planner {
  const graph = buildRouteGraph(roads, grid);
  const placeList = placeItems(places);
  const items: SearchItem[] = [
    ...placeList,
    ...streetItems(roads, placeList.filter((p) => p.kind === 'area')),
    ...(home ? [{ name: 'Home', kind: 'home' as const, at: home }] : []),
  ];
  const option = (route: Route, destination: string): RouteOption => {
    const profile = routeProfile(route, grid);
    return { route, steps: routeSteps(route, destination), profile, startGear: startGear(bike, profile) };
  };
  return {
    search: (q) => search(items, q),
    plan(from, to, destination) {
      const fastest = findRoute(graph, from, to, 'fastest');
      const quiet = findRoute(graph, from, to, 'easiest');
      if (!fastest || !quiet) return null;
      const easiest = pickEasiest(fastest, quiet, () => findRoute(graph, from, to, 'gentlest'));
      const same =
        Math.abs(fastest.lengthM - easiest.lengthM) < 1 &&
        fastest.points.length === easiest.points.length &&
        fastest.points.every((p, i) => gridDistance(p, easiest.points[i]!) < 1);
      return { fastest: option(fastest, destination), easiest: option(easiest, destination), same };
    },
  };
}

/** What the route card shows, rounded to what a rider needs. */
export function routeSummary(r: Pick<Route, 'timeS' | 'lengthM' | 'climbM' | 'steepestPct'>) {
  return {
    minutes: Math.max(1, Math.round(r.timeS / 60)),
    km: (r.lengthM / 1000).toFixed(1),
    climbM: Math.round(r.climbM),
    steepestPct: Math.round(r.steepestPct),
  };
}
