import { type GridPoint, stepAlong } from './geo';
import { CLASS, FLAG, type Roads } from './roadData';

/**
 * Snap-to-road and road-following look-ahead.
 * GPS wobbles a few metres, so we find the road you are actually on, then follow
 * that road (round bends, straight on at junctions) to see what is coming.
 */

/** Further than this from any road and we just look straight ahead. */
export const SNAP_MAX_M = 20;
/** Your direction and the road's must agree within this many degrees. */
const HEADING_FIT_DEG = 50;
/** A path you may not cycle has to be this much closer than one you can, to be picked. */
const NOT_ALLOWED_SNAP_M = 8;
/** Another road must be this much closer before we move you onto it (stops flicking). */
const SWITCH_MARGIN_M = 5;
/** Turns sharper than this at a junction count as a dead end, not a way on. */
const MAX_TURN_DEG = 100;
/** How much worse a way you aren't allowed to cycle looks at a junction, in degrees of turn. */
const NOT_ALLOWED_PENALTY_DEG = 45;
const CELL_M = 50;

export interface RoadIndex {
  roads: Roads;
  /** Grid cell → flat list of [edge, segment, edge, segment, …]. */
  cells: Map<number, number[]>;
  /** Node → edges that touch it. */
  nodeEdges: number[][];
}

const cellKey = (cx: number, cy: number) => cx * 100_000 + cy;

export function indexRoads(roads: Roads): RoadIndex {
  const cells = new Map<number, number[]>();
  const nodeEdges: number[][] = roads.nodes.map(() => []);
  roads.edges.forEach((e, ei) => {
    nodeEdges[e.from]?.push(ei);
    if (e.to !== e.from) nodeEdges[e.to]?.push(ei);
    if (e.cls === CLASS.steps) return;
    for (let s = 0; s + 1 < e.points.length; s++) {
      const a = e.points[s]!;
      const b = e.points[s + 1]!;
      const x0 = Math.floor(Math.min(a.e, b.e) / CELL_M);
      const x1 = Math.floor(Math.max(a.e, b.e) / CELL_M);
      const y0 = Math.floor(Math.min(a.n, b.n) / CELL_M);
      const y1 = Math.floor(Math.max(a.n, b.n) / CELL_M);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++) {
          const k = cellKey(cx, cy);
          let list = cells.get(k);
          if (!list) cells.set(k, (list = []));
          list.push(ei, s);
        }
    }
  });
  return { roads, cells, nodeEdges };
}

export interface Snap {
  edge: number;
  /** Segment within the edge, and how far along it (0–1). */
  seg: number;
  t: number;
  point: GridPoint;
  /** True if you are going the way the edge's points run. */
  forward: boolean;
  /** How far the GPS reading was from the road. */
  offM: number;
}

const bearingOf = (a: GridPoint, b: GridPoint) => (((Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI) + 360) % 360;
const angleDiff = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

export function snapToRoad(ix: RoadIndex, p: GridPoint, bearingDeg: number, prev: Snap | null): Snap | null {
  const x0 = Math.floor((p.e - SNAP_MAX_M) / CELL_M);
  const x1 = Math.floor((p.e + SNAP_MAX_M) / CELL_M);
  const y0 = Math.floor((p.n - SNAP_MAX_M) / CELL_M);
  const y1 = Math.floor((p.n + SNAP_MAX_M) / CELL_M);
  let best: { snap: Snap; score: number } | null = null;
  let onPrev: { snap: Snap; score: number } | null = null;
  const seen = new Set<number>();
  for (let cx = x0; cx <= x1; cx++)
    for (let cy = y0; cy <= y1; cy++) {
      const list = ix.cells.get(cellKey(cx, cy));
      if (!list) continue;
      for (let i = 0; i < list.length; i += 2) {
        const ei = list[i]!;
        const s = list[i + 1]!;
        const id = ei * 65536 + s;
        if (seen.has(id)) continue;
        seen.add(id);
        const pts = ix.roads.edges[ei]!.points;
        const a = pts[s]!;
        const b = pts[s + 1]!;
        const segB = bearingOf(a, b);
        const forward = angleDiff(segB, bearingDeg) <= HEADING_FIT_DEG;
        if (!forward && angleDiff(segB + 180, bearingDeg) > HEADING_FIT_DEG) continue;
        const de = b.e - a.e;
        const dn = b.n - a.n;
        const len2 = de * de + dn * dn;
        const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.e - a.e) * de + (p.n - a.n) * dn) / len2));
        const q = { e: a.e + t * de, n: a.n + t * dn };
        const offM = Math.hypot(p.e - q.e, p.n - q.n);
        if (offM > SNAP_MAX_M) continue;
        const snap: Snap = { edge: ei, seg: s, t, point: q, forward, offM };
        const score = offM + (allowed(ix.roads.edges[ei]!.flags, forward) ? 0 : NOT_ALLOWED_SNAP_M);
        if (!best || score < best.score) best = { snap, score };
        if (prev && ei === prev.edge && forward === prev.forward && (!onPrev || score < onPrev.score)) onPrev = { snap, score };
      }
    }
  if (onPrev && best && best.score > onPrev.score - SWITCH_MARGIN_M) return onPrev.snap;
  return best?.snap ?? null;
}

/** Points every `stepM` along a straight line: the fallback when there's no road to follow. */
export function straightPath(from: GridPoint, bearingDeg: number, lengthM: number, stepM: number): GridPoint[] {
  const out: GridPoint[] = [];
  for (let d = 0; d <= lengthM + 1e-6; d += stepM) out.push(stepAlong(from, bearingDeg, d));
  return out;
}

/** The edge's points in the direction you are riding it. */
function pointsAlong(ix: RoadIndex, edge: number, forward: boolean): GridPoint[] {
  const pts = ix.roads.edges[edge]!.points;
  return forward ? pts : [...pts].reverse();
}

function allowed(flags: number, forward: boolean): boolean {
  return (flags & (forward ? FLAG.bikeForward : FLAG.bikeBackward)) !== 0;
}

/**
 * At a junction, the way on that is closest to straight ahead (preferring ways you may cycle).
 * Never a way that would point back the way you started (no doubling back after two turns).
 */
function nextEdge(ix: RoadIndex, node: number, cameFrom: number, inBearing: number, startBearing: number): { edge: number; forward: boolean } | null {
  let pick: { edge: number; forward: boolean; score: number } | null = null;
  for (const ei of ix.nodeEdges[node] ?? []) {
    if (ei === cameFrom) continue;
    const e = ix.roads.edges[ei]!;
    if (e.cls === CLASS.steps || e.points.length < 2) continue;
    const forward = e.from === node;
    const pts = pointsAlong(ix, ei, forward);
    const out = bearingOf(pts[0]!, pts[1]!);
    const turn = angleDiff(inBearing, out);
    if (turn > MAX_TURN_DEG || angleDiff(startBearing, out) > MAX_TURN_DEG) continue;
    const score = turn + (allowed(e.flags, forward) ? 0 : NOT_ALLOWED_PENALTY_DEG);
    if (!pick || score < pick.score) pick = { edge: ei, forward, score };
  }
  return pick;
}

/**
 * Points every `stepM` metres along the road ahead, starting where you are,
 * out to `lengthM`. Straight on past dead ends.
 */
export function pathAhead(ix: RoadIndex, snap: Snap, lengthM: number, stepM: number): GridPoint[] {
  // 1. Collect a line along the roads, a bit longer than needed.
  const line: GridPoint[] = [snap.point];
  let total = 0;
  const add = (q: GridPoint) => {
    const last = line[line.length - 1]!;
    const d = Math.hypot(q.e - last.e, q.n - last.n);
    if (d < 1e-6) return;
    total += d;
    line.push(q);
  };
  let edge = snap.edge;
  let forward = snap.forward;
  const first = ix.roads.edges[edge]!.points;
  const segA = first[snap.seg]!;
  const segB = first[snap.seg + 1]!;
  const startBearing = forward ? bearingOf(segA, segB) : bearingOf(segB, segA);
  if (forward) for (let i = snap.seg + 1; i < first.length; i++) add(first[i]!);
  else for (let i = snap.seg; i >= 0; i--) add(first[i]!);

  for (let hops = 0; total < lengthM && hops < 40; hops++) {
    const e = ix.roads.edges[edge]!;
    const node = forward ? e.to : e.from;
    const n = line.length;
    const inBearing = n >= 2 ? bearingOf(line[n - 2]!, line[n - 1]!) : 0;
    const next = nextEdge(ix, node, edge, inBearing, startBearing);
    if (!next) break;
    edge = next.edge;
    forward = next.forward;
    for (const q of pointsAlong(ix, edge, forward).slice(1)) add(q);
  }
  if (total < lengthM) {
    const n = line.length;
    const b = n >= 2 ? bearingOf(line[n - 2]!, line[n - 1]!) : 0;
    add(stepAlong(line[n - 1]!, b, lengthM - total + stepM));
  }

  // 2. Walk the line, dropping a point every stepM.
  const out: GridPoint[] = [snap.point];
  let seg = 0;
  let segStart = 0; // distance along the line at line[seg]
  for (let d = stepM; d <= lengthM + 1e-6; d += stepM) {
    while (seg + 1 < line.length) {
      const segLen = Math.hypot(line[seg + 1]!.e - line[seg]!.e, line[seg + 1]!.n - line[seg]!.n);
      if (segStart + segLen >= d - 1e-9) {
        const t = segLen === 0 ? 0 : (d - segStart) / segLen;
        const a = line[seg]!;
        const b = line[seg + 1]!;
        out.push({ e: a.e + t * (b.e - a.e), n: a.n + t * (b.n - a.n) });
        break;
      }
      segStart += segLen;
      seg++;
    }
  }
  return out;
}
