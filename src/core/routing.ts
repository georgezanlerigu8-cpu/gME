import { type ElevationGrid, heightAt } from './elevation';
import { gridDistance, type GridPoint } from './geo';
import { CLASS, FLAG, type Roads } from './roadData';
import { BEGINNER_SPEEDS_KMH, slopeBand } from './slope';
import { profileAlong, SAMPLE_STEP_M, type ProfileSample } from './lookahead';

/**
 * Route finding on the phone. The road file is a network of junctions joined by edges;
 * A* (a standard shortest-path search that heads towards the goal first) finds the
 * cheapest way through it. "Fastest" costs each stretch by riding time; "Easiest" makes
 * steep climbs and busy roads cost more, so it goes round them when it reasonably can.
 * "Gentlest" weighs hills alone; the planner uses it when dodging main roads made the Easiest hillier.
 */
export type RouteMode = 'fastest' | 'easiest' | 'gentlest';

/** How a bit of road costs: length, beginner riding time, how "hard" it feels, climbing and the steepest slope. */
export interface Cost {
  lengthM: number;
  timeS: number;
  easyCost: number;
  /** Like easyCost but for hills alone, ignoring how busy the road is. */
  hillCost: number;
  /** Metres on the busiest roads (A-roads and main roads). */
  busyM: number;
  climbM: number;
  steepestPct: number;
}

interface Arc extends Cost {
  to: number;
  edge: number;
  forward: boolean;
  /** For the half-edges at the start and end: the exact points ridden. */
  points?: GridPoint[];
}

export interface RouteGraph {
  roads: Roads;
  grid: ElevationGrid | null;
  /** Arcs leaving each junction. */
  out: Arc[][];
}

export interface RouteLeg {
  /** Street name, or null for an unnamed road or path. */
  name: string | null;
  cls: number;
  lengthM: number;
  /** Index in `points` where this leg starts. */
  start: number;
}

export interface Route extends Cost {
  mode: RouteMode;
  points: GridPoint[];
  legs: RouteLeg[];
}

const STEP_M = 25;

/**
 * Climbs cost this many times their riding time on the Easiest route. It rises smoothly, so a
 * 13% hill always counts as worse than an 11% one. 15% and up is the kind of hill you'd walk up.
 */
const SLOPE_KNOTS: [number, number][] = [
  [0, 1],
  [3, 1.3],
  [6, 2.2],
  [10, 4],
  [15, 10],
  [20, 16],
];
export function slopeFactor(pct: number): number {
  if (pct <= 0) return 1;
  for (let i = 1; i < SLOPE_KNOTS.length; i++) {
    const [p1, f1] = SLOPE_KNOTS[i]!;
    if (pct <= p1) {
      const [p0, f0] = SLOPE_KNOTS[i - 1]!;
      return f0 + ((pct - p0) / (p1 - p0)) * (f1 - f0);
    }
  }
  const [pl, fl] = SLOPE_KNOTS[SLOPE_KNOTS.length - 1]!;
  return fl + (pct - pl) * 1.2;
}

/**
 * Busy roads cost more on the Easiest route. OpenStreetMap doesn't record traffic, so the
 * road's type stands in for it: A-roads and main roads (trunk, primary) are busiest.
 */
function roadFactor(cls: number, flags: number): number {
  let f = cls === CLASS.major ? 2.5 : cls === CLASS.mid ? 1.4 : 1;
  if (cls === CLASS.cycleway || flags & FLAG.designated) f = 0.8;
  if (flags & FLAG.unpaved) f += 0.3;
  if (flags & FLAG.rough) f += 0.3;
  return f;
}
/** The lowest roadFactor × slopeFactor can go, for the A* estimate. */
const MIN_EASY_FACTOR = 0.8;
/** Easiest and Gentlest never cost less than riding time × this, for the A* estimate. */
const minFactor = (mode: RouteMode) => (mode === 'easiest' ? MIN_EASY_FACTOR : 1);

function surfaceFactor(flags: number): number {
  return flags & FLAG.unpaved ? 1.25 : flags & FLAG.rough ? 1.15 : 1;
}

/** Points every `step` metres along a line, ends included. */
function resample(points: GridPoint[], step: number): GridPoint[] {
  const out: GridPoint[] = [points[0]!];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = gridDistance(a, b);
    let d = step - carry;
    while (d < len) {
      out.push({ e: a.e + ((b.e - a.e) * d) / len, n: a.n + ((b.n - a.n) * d) / len });
      d += step;
    }
    carry = len - (d - step);
  }
  const last = points[points.length - 1]!;
  if (gridDistance(out[out.length - 1]!, last) > 0.5) out.push(last);
  return out;
}

/** What riding along these points costs, using heights from the OS grid (flat where unknown). */
export function lineCost(points: GridPoint[], grid: ElevationGrid | null, cls: number, flags: number): Cost {
  const pts = points.length > 1 ? resample(points, STEP_M) : points;
  const hs = pts.map((p) => (grid ? heightAt(grid, p) : null));
  const rf = roadFactor(cls, flags);
  const sf = surfaceFactor(flags);
  const busy = cls === CLASS.major;
  const c: Cost = { lengthM: 0, timeS: 0, easyCost: 0, hillCost: 0, busyM: 0, climbM: 0, steepestPct: 0 };
  for (let i = 1; i < pts.length; i++) {
    const len = gridDistance(pts[i - 1]!, pts[i]!);
    if (len === 0) continue;
    const h0 = hs[i - 1];
    const h1 = hs[i];
    const rise = h0 != null && h1 != null ? h1 - h0 : 0;
    // Short pieces give noisy slopes from 50 m height posts, so measure over at least 25 m.
    const pct = (rise / Math.max(len, STEP_M)) * 100;
    const t = (len / (BEGINNER_SPEEDS_KMH[slopeBand(pct)] / 3.6)) * sf;
    c.lengthM += len;
    c.timeS += t;
    const hf = slopeFactor(pct);
    c.easyCost += t * rf * hf;
    c.hillCost += t * hf;
    if (busy) c.busyM += len;
    if (rise > 0) c.climbM += rise;
    c.steepestPct = Math.max(c.steepestPct, pct);
  }
  return c;
}

const canRide = (flags: number) => (flags & (FLAG.bikeForward | FLAG.bikeBackward)) !== 0;

export function buildRouteGraph(roads: Roads, grid: ElevationGrid | null): RouteGraph {
  const out: Arc[][] = roads.nodes.map(() => []);
  roads.edges.forEach((e, i) => {
    if (e.cls === CLASS.steps || !canRide(e.flags)) return;
    if (e.flags & FLAG.bikeForward) out[e.from]!.push({ to: e.to, edge: i, forward: true, ...lineCost(e.points, grid, e.cls, e.flags) });
    if (e.flags & FLAG.bikeBackward) {
      out[e.to]!.push({ to: e.from, edge: i, forward: false, ...lineCost([...e.points].reverse(), grid, e.cls, e.flags) });
    }
  });
  return { roads, grid, out };
}

interface SnapPoint {
  edge: number;
  /** Segment index within the edge, and how far along it (0–1). */
  seg: number;
  t: number;
  at: GridPoint;
  distanceM: number;
}

/** Snapping further than this means the place isn't near any road we can ride. */
export const MAX_SNAP_M = 1000;

/** The nearest point on a rideable road. */
export function snapForRoute(g: RouteGraph, p: GridPoint): SnapPoint | null {
  let best: SnapPoint | null = null;
  g.roads.edges.forEach((e, ei) => {
    if (e.cls === CLASS.steps || !canRide(e.flags)) return;
    for (let s = 0; s + 1 < e.points.length; s++) {
      const a = e.points[s]!;
      const b = e.points[s + 1]!;
      const dx = b.e - a.e;
      const dy = b.n - a.n;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / len2));
      const at = { e: a.e + dx * t, n: a.n + dy * t };
      const d = gridDistance(p, at);
      if (!best || d < best.distanceM) best = { edge: ei, seg: s, t, at, distanceM: d };
    }
  });
  const found = best as SnapPoint | null;
  return found && found.distanceM <= MAX_SNAP_M ? found : null;
}

/** The edge's points from its start up to the snap point, and from the snap point to its end. */
function splitAt(g: RouteGraph, s: SnapPoint): { before: GridPoint[]; after: GridPoint[] } {
  const pts = g.roads.edges[s.edge]!.points;
  return { before: [...pts.slice(0, s.seg + 1), s.at], after: [s.at, ...pts.slice(s.seg + 1)] };
}

const along = (s: SnapPoint) => s.seg + s.t;

class Heap {
  private items: { node: number; f: number }[] = [];
  get size() {
    return this.items.length;
  }
  push(node: number, f: number) {
    const a = this.items;
    a.push({ node, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]!.f <= a[i]!.f) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0]!.node;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]!.f < a[m]!.f) m = l;
        if (r < a.length && a[r]!.f < a[m]!.f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

/** The best route between two points, or null if no rideable way joins them. */
export function findRoute(g: RouteGraph, from: GridPoint, to: GridPoint, mode: RouteMode): Route | null {
  const s = snapForRoute(g, from);
  const t = snapForRoute(g, to);
  if (!s || !t) return null;
  const { roads, grid } = g;
  const N = roads.nodes.length;
  const START = N;
  const GOAL = N + 1;
  const cost = (c: Cost) => (mode === 'fastest' ? c.timeS : mode === 'easiest' ? c.easyCost : c.hillCost);
  const arc = (toNode: number, edge: number, forward: boolean, points: GridPoint[]): Arc => {
    const e = roads.edges[edge]!;
    return { to: toNode, edge, forward, points, ...lineCost(points, grid, e.cls, e.flags) };
  };

  // Half-edges from the start point to the ends of its road, and from the ends of the goal's road to the goal.
  const startArcs: Arc[] = [];
  const goalArcs = new Map<number, Arc[]>();
  const se = roads.edges[s.edge]!;
  const te = roads.edges[t.edge]!;
  const sSplit = splitAt(g, s);
  const tSplit = splitAt(g, t);
  if (se.flags & FLAG.bikeForward) startArcs.push(arc(se.to, s.edge, true, sSplit.after));
  if (se.flags & FLAG.bikeBackward) startArcs.push(arc(se.from, s.edge, false, [...sSplit.before].reverse()));
  const addGoal = (node: number, a: Arc) => goalArcs.set(node, [...(goalArcs.get(node) ?? []), a]);
  if (te.flags & FLAG.bikeForward) addGoal(te.from, arc(GOAL, t.edge, true, tSplit.before));
  if (te.flags & FLAG.bikeBackward) addGoal(te.to, arc(GOAL, t.edge, false, [...tSplit.after].reverse()));
  if (s.edge === t.edge) {
    // Both on the same road: ride straight along it if that direction is allowed.
    const pts = roads.edges[s.edge]!.points;
    if (along(s) <= along(t) && se.flags & FLAG.bikeForward) {
      startArcs.push(arc(GOAL, s.edge, true, [s.at, ...pts.slice(s.seg + 1, t.seg + 1), t.at]));
    } else if (along(s) > along(t) && se.flags & FLAG.bikeBackward) {
      startArcs.push(arc(GOAL, s.edge, false, [s.at, ...pts.slice(t.seg + 1, s.seg + 1).reverse(), t.at]));
    }
  }

  const maxSpeed = BEGINNER_SPEEDS_KMH.descent / 3.6;
  const h = (node: number) => {
    const p = node === START ? s.at : node === GOAL ? t.at : roads.nodes[node]!;
    const d = gridDistance(p, t.at) / maxSpeed;
    return d * minFactor(mode);
  };
  const best = new Map<number, number>([[START, 0]]);
  const came = new Map<number, { prev: number; arc: Arc }>();
  const open = new Heap();
  open.push(START, h(START));
  const done = new Set<number>();
  while (open.size > 0) {
    const node = open.pop();
    if (node === GOAL) break;
    if (done.has(node)) continue;
    done.add(node);
    const arcs = node === START ? startArcs : [...(g.out[node] ?? []), ...(goalArcs.get(node) ?? [])];
    for (const a of arcs) {
      const c = best.get(node)! + cost(a);
      if (c < (best.get(a.to) ?? Infinity)) {
        best.set(a.to, c);
        came.set(a.to, { prev: node, arc: a });
        open.push(a.to, c + h(a.to));
      }
    }
  }
  if (!came.has(GOAL)) return null;

  const arcs: Arc[] = [];
  for (let n = GOAL; n !== START; n = came.get(n)!.prev) arcs.unshift(came.get(n)!.arc);
  const points: GridPoint[] = [];
  const legs: RouteLeg[] = [];
  const total: Cost = { lengthM: 0, timeS: 0, easyCost: 0, hillCost: 0, busyM: 0, climbM: 0, steepestPct: 0 };
  for (const a of arcs) {
    const e = roads.edges[a.edge]!;
    const pts = a.points ?? (a.forward ? e.points : [...e.points].reverse());
    const start = Math.max(0, points.length - 1);
    for (const p of pts) {
      const last = points[points.length - 1];
      if (!last || gridDistance(last, p) > 0.01) points.push(p);
    }
    const prev = legs[legs.length - 1];
    // OpenStreetMap sometimes spells a name two ways ("Drury Lane", "Drury lane").
    if (prev && prev.name?.toLowerCase() === e.name?.toLowerCase()) prev.lengthM += a.lengthM;
    else if (a.lengthM > 0) legs.push({ name: e.name, cls: e.cls, lengthM: a.lengthM, start });
    total.lengthM += a.lengthM;
    total.timeS += a.timeS;
    total.easyCost += a.easyCost;
    total.hillCost += a.hillCost;
    total.busyM += a.busyM;
    total.climbM += a.climbM;
    total.steepestPct = Math.max(total.steepestPct, a.steepestPct);
  }
  return { mode, points, legs, ...total, steepestPct: steepestStretch(points, grid) ?? total.steepestPct };
}

/** Steepness is shown for the steepest 100 m, which is what you feel; one 25 m blip on 50 m height posts isn't. */
export const STEEPEST_OVER_M = 100;

/** The steepest uphill over any 100 m of the line, in %, or null with no height data. */
export function steepestStretch(points: GridPoint[], grid: ElevationGrid | null): number | null {
  if (!grid || points.length < 2) return null;
  const pts = resample(points, STEP_M);
  const hs = pts.map((p) => heightAt(grid, p));
  const span = STEEPEST_OVER_M / STEP_M;
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = Math.min(pts.length - 1, i + span);
    const h0 = hs[i];
    const h1 = hs[j];
    if (j === i || h0 == null || h1 == null) continue;
    let d = 0;
    for (let k = i + 1; k <= j; k++) d += gridDistance(pts[k - 1]!, pts[k]!);
    best = Math.max(best, ((h1 - h0) / Math.max(d, STEP_M)) * 100);
  }
  return best;
}

/** Heights every 25 m along the whole route, for the hill picture and the map colours. */
export function routeProfile(route: Route, grid: ElevationGrid | null): ProfileSample[] | null {
  if (!grid || route.points.length < 2) return null;
  return profileAlong(grid, resample(route.points, SAMPLE_STEP_M));
}
