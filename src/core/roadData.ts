import type { GridPoint } from './geo';

/**
 * Lincoln's roads and paths, built from OpenStreetMap by scripts/buildRoads.ts.
 * Roads are split into edges where they meet, so the same file is both the
 * map picture and the network the app follows. Coordinates are whole metres
 * on the British National Grid, relative to `origin`, to keep the file small.
 */

/** Road groups, from biggest to smallest. */
export const CLASS = {
  major: 0, // trunk and primary
  mid: 1, // secondary and tertiary
  minor: 2, // residential, unclassified, living street
  service: 3,
  cycleway: 4,
  path: 5, // footway, path, bridleway, pedestrian street, track
  steps: 6,
} as const;
export type RoadClass = (typeof CLASS)[keyof typeof CLASS];

/** Bit flags on each edge. */
export const FLAG = {
  /** A bike may ride from `from` to `to`. */
  bikeForward: 1,
  /** A bike may ride from `to` to `from`. */
  bikeBackward: 2,
  /** A cycleway or path signed for bikes. */
  designated: 4,
  /** Gravel, dirt, grass and similar. */
  unpaved: 8,
  /** Cobbles or setts. */
  rough: 16,
  bridge: 32,
  tunnel: 64,
} as const;

export const AREA_KINDS = ['water', 'green', 'river'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

/** The file as stored. */
export interface RoadFile {
  format: 'lincoln-roads';
  version: 1;
  attribution: string;
  origin: [number, number];
  names: string[];
  /** x0, y0, x1, y1, … for every junction or dead end. */
  nodes: number[];
  /** [from, to, class, flags, nameIndex or -1, then dx, dy steps for the bends in between]. */
  edges: number[][];
  /** [kind index, ring, ring, …]; each ring is x0, y0 then dx, dy steps. Rivers have one open ring. */
  areas: (number | number[])[][];
}

export interface RoadEdge {
  from: number;
  to: number;
  cls: number;
  flags: number;
  name: string | null;
  /** Every point along the edge, ends included. */
  points: GridPoint[];
  lengthM: number;
}

export interface RoadArea {
  kind: AreaKind;
  rings: GridPoint[][];
}

export interface Roads {
  nodes: GridPoint[];
  edges: RoadEdge[];
  names: string[];
  areas: RoadArea[];
}

function polylineLength(pts: GridPoint[]): number {
  let m = 0;
  for (let i = 1; i < pts.length; i++) m += Math.hypot(pts[i]!.e - pts[i - 1]!.e, pts[i]!.n - pts[i - 1]!.n);
  return m;
}

function decodeRing(flat: number[], oe: number, on: number): GridPoint[] {
  const out: GridPoint[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    x += flat[i]!;
    y += flat[i + 1]!;
    out.push({ e: oe + x, n: on + y });
  }
  return out;
}

export function decodeRoads(file: RoadFile): Roads {
  if (file.format !== 'lincoln-roads' || file.version !== 1) throw new Error('Unknown road data format.');
  const [oe, on] = file.origin;
  const nodes: GridPoint[] = [];
  for (let i = 0; i + 1 < file.nodes.length; i += 2) nodes.push({ e: oe + file.nodes[i]!, n: on + file.nodes[i + 1]! });
  const edges = file.edges.map((row): RoadEdge => {
    const [from, to, cls, flags, nameIdx] = row as [number, number, number, number, number];
    const start = nodes[from]!;
    const end = nodes[to]!;
    const points: GridPoint[] = [start];
    let { e, n } = start;
    for (let i = 5; i + 1 < row.length; i += 2) {
      e += row[i]!;
      n += row[i + 1]!;
      points.push({ e, n });
    }
    points.push(end);
    return { from, to, cls, flags, name: nameIdx >= 0 ? (file.names[nameIdx] ?? null) : null, points, lengthM: polylineLength(points) };
  });
  const areas = file.areas.map((row): RoadArea => {
    const [kindIdx, ...rings] = row as [number, ...number[][]];
    return { kind: AREA_KINDS[kindIdx] ?? 'green', rings: rings.map((r) => decodeRing(r, oe, on)) };
  });
  return { nodes, edges, names: file.names, areas };
}
