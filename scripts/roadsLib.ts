/**
 * Turns OpenStreetMap data into Lincoln Ride's compact road file.
 * Inputs come from osmium: ways as OPL text with node locations, and areas as GeoJSON.
 * Pure functions only, so they can be tested without downloading anything.
 */
import { AREA_KINDS, CLASS, FLAG, type AreaKind, type RoadFile } from '../src/core/roadData.ts';

export { CLASS, FLAG };

export type Tags = Record<string, string>;

export interface OsmNode {
  id: number;
  lon: number;
  lat: number;
}

export interface OsmWay {
  id: number;
  tags: Tags;
  nodes: OsmNode[];
}

export interface Box {
  minE: number;
  minN: number;
  maxE: number;
  maxN: number;
}

export type ToGrid = (lon: number, lat: number) => { e: number; n: number };

// ---------- OPL ----------

/** OPL escapes special characters as %hex%. */
export function decodeOpl(s: string): string {
  return s.replace(/%([0-9a-fA-F]+)%/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

/** Read one OPL line for a way written by `osmium add-locations-to-ways -f opl`. */
export function parseOplWay(line: string): OsmWay | null {
  if (!line.startsWith('w')) return null;
  const fields = line.trim().split(' ');
  const id = Number(fields[0]!.slice(1));
  const tags: Tags = {};
  const nodes: OsmNode[] = [];
  for (const f of fields.slice(1)) {
    if (f.startsWith('T') && f.length > 1) {
      for (const kv of f.slice(1).split(',')) {
        const eq = kv.indexOf('=');
        if (eq > 0) tags[decodeOpl(kv.slice(0, eq))] = decodeOpl(kv.slice(eq + 1));
      }
    } else if (f.startsWith('N') && f.length > 1) {
      for (const ref of f.slice(1).split(',')) {
        const m = /^n(\d+)x(-?[\d.]+)y(-?[\d.]+)$/.exec(ref);
        if (m) nodes.push({ id: Number(m[1]), lon: Number(m[2]), lat: Number(m[3]) });
      }
    }
  }
  return { id, tags, nodes };
}

// ---------- Tags ----------

const BIKE_YES = new Set(['yes', 'designated', 'permissive', 'destination', 'official']);
const BIKE_NO = new Set(['no', 'private', 'dismount']);

/**
 * Highways a bike may use without a sign saying so. In England that's public roads,
 * cycleways and bridleways. Footways, footpaths and pedestrian streets need
 * an explicit bicycle tag. (When unsure, the app treats a way as not rideable.)
 */
const BIKE_BY_DEFAULT = new Set([
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'unclassified',
  'residential',
  'living_street',
  'service',
  'track',
  'road',
  'cycleway',
  'bridleway',
]);

/** Which group a way belongs to, or null if the map doesn't need it. */
export function roadClass(t: Tags): number | null {
  if (t.area === 'yes') return null;
  const bikeSigned = BIKE_YES.has(t.bicycle ?? '');
  switch (t.highway) {
    case 'trunk':
    case 'trunk_link':
    case 'primary':
    case 'primary_link':
      return CLASS.major;
    case 'secondary':
    case 'secondary_link':
    case 'tertiary':
    case 'tertiary_link':
      return CLASS.mid;
    case 'residential':
    case 'unclassified':
    case 'living_street':
    case 'road':
      return CLASS.minor;
    case 'service':
      return ['parking_aisle', 'driveway', 'drive-through'].includes(t.service ?? '') ? null : CLASS.service;
    case 'busway':
      return CLASS.service;
    case 'cycleway':
      return CLASS.cycleway;
    case 'footway':
      // Pavements and crossings drawn beside roads clutter the map, unless bikes may use them.
      if (['sidewalk', 'crossing'].includes(t.footway ?? '') && !bikeSigned) return null;
      return CLASS.path;
    case 'pedestrian':
    case 'path':
    case 'bridleway':
    case 'track':
      return CLASS.path;
    case 'steps':
      return CLASS.steps;
    default:
      return null;
  }
}

export interface BikeAccess {
  /** Rideable in the way's drawing direction. */
  forward: boolean;
  /** Rideable against it. */
  backward: boolean;
  /** A cycleway or path signed for bikes. */
  designated: boolean;
}

export function bikeAccess(t: Tags): BikeAccess {
  const hw = t.highway ?? '';
  const bicycle = t.bicycle ?? '';
  let legal: boolean;
  if (hw === 'steps' || hw === 'motorway' || hw === 'motorway_link') legal = false;
  else if (BIKE_NO.has(bicycle)) legal = false;
  else if (BIKE_YES.has(bicycle)) legal = true;
  else if (['no', 'private'].includes(t.access ?? '') || t.vehicle === 'no') legal = false;
  else legal = BIKE_BY_DEFAULT.has(hw);

  let oneway = t['oneway:bicycle'] ?? t.oneway ?? (['roundabout', 'circular'].includes(t.junction ?? '') ? 'yes' : 'no');
  const lanes = [t.cycleway, t['cycleway:left'], t['cycleway:right'], t['cycleway:both']];
  if (t['oneway:bicycle'] === undefined && lanes.some((v) => v?.startsWith('opposite'))) oneway = 'no';
  const againstOnly = oneway === '-1' || oneway === 'reverse';
  const withOnly = ['yes', '1', 'true'].includes(oneway);
  return {
    forward: legal && !againstOnly,
    backward: legal && !withOnly,
    designated: legal && (hw === 'cycleway' || bicycle === 'designated'),
  };
}

const UNPAVED = new Set([
  'unpaved',
  'gravel',
  'fine_gravel',
  'compacted',
  'dirt',
  'earth',
  'ground',
  'grass',
  'mud',
  'sand',
  'pebblestone',
  'woodchips',
]);
const ROUGH = new Set(['sett', 'cobblestone', 'unhewn_cobblestone']);

export function surfaceFlags(t: Tags): number {
  let f = 0;
  if (UNPAVED.has(t.surface ?? '')) f |= FLAG.unpaved;
  if (ROUGH.has(t.surface ?? '')) f |= FLAG.rough;
  if (t.bridge && t.bridge !== 'no') f |= FLAG.bridge;
  if (t.tunnel && t.tunnel !== 'no') f |= FLAG.tunnel;
  return f;
}

// ---------- Geometry ----------

export interface XY {
  x: number;
  y: number;
}

function distToSegment(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Douglas–Peucker: keep the ends, drop bends smaller than `tol` metres. */
export function simplify<T extends XY>(pts: T[], tol: number): T[] {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    let worst = -1;
    let worstD = tol;
    for (let k = i + 1; k < j; k++) {
      const d = distToSegment(pts[k]!, pts[i]!, pts[j]!);
      if (d > worstD) {
        worstD = d;
        worst = k;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([i, worst], [worst, j]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const inBox = (p: { e: number; n: number }, b: Box) => p.e >= b.minE && p.e <= b.maxE && p.n >= b.minN && p.n <= b.maxN;

// ---------- Network ----------

export const ROAD_TOLERANCE_M = 1.5;
export const ORIGIN: [number, number] = [490000, 365000];
export const ATTRIBUTION = '© OpenStreetMap contributors, ODbL 1.0';

interface GridNode {
  id: number;
  x: number;
  y: number;
}

/** Split ways at junctions, cut them at the box edge and pack them. Areas are added separately. */
export function buildNetwork(ways: OsmWay[], toGrid: ToGrid, box: Box): RoadFile {
  const [ox, oy] = ORIGIN;
  const grid = new Map<number, GridNode | null>();
  const locate = (n: OsmNode): GridNode | null => {
    let g = grid.get(n.id);
    if (g === undefined) {
      const p = toGrid(n.lon, n.lat);
      g = inBox(p, box) ? { id: n.id, x: p.e - ox, y: p.n - oy } : null;
      grid.set(n.id, g);
    }
    return g;
  };

  // 1. Keep the ways we need, cut into runs that stay inside the box.
  const runs: { tags: Tags; cls: number; nodes: GridNode[] }[] = [];
  for (const w of ways) {
    const cls = roadClass(w.tags);
    if (cls === null) continue;
    let run: GridNode[] = [];
    const flush = () => {
      if (run.length >= 2) runs.push({ tags: w.tags, cls, nodes: run });
      run = [];
    };
    for (const n of w.nodes) {
      const g = locate(n);
      if (g) run.push(g);
      else flush();
    }
    flush();
  }

  // 2. A junction is any node used more than once, or the end of a run.
  const uses = new Map<number, number>();
  for (const r of runs) for (const n of r.nodes) uses.set(n.id, (uses.get(n.id) ?? 0) + 1);
  const isJunction = (r: { nodes: GridNode[] }, i: number) =>
    i === 0 || i === r.nodes.length - 1 || (uses.get(r.nodes[i]!.id) ?? 0) > 1;

  const nodeIndex = new Map<number, number>();
  const nodes: number[] = [];
  const indexOf = (g: GridNode): number => {
    let i = nodeIndex.get(g.id);
    if (i === undefined) {
      i = nodeIndex.size;
      nodeIndex.set(g.id, i);
      nodes.push(Math.round(g.x), Math.round(g.y));
    }
    return i;
  };

  const names: string[] = [];
  const nameIndex = new Map<string, number>();
  const nameOf = (t: Tags): number => {
    const name = t.name;
    if (!name) return -1;
    let i = nameIndex.get(name);
    if (i === undefined) {
      i = names.length;
      names.push(name);
      nameIndex.set(name, i);
    }
    return i;
  };

  // 3. Walk each run, cutting an edge at every junction.
  const edges: number[][] = [];
  for (const r of runs) {
    const access = bikeAccess(r.tags);
    const flags =
      (access.forward ? FLAG.bikeForward : 0) |
      (access.backward ? FLAG.bikeBackward : 0) |
      (access.designated ? FLAG.designated : 0) |
      surfaceFlags(r.tags);
    const name = nameOf(r.tags);
    let start = 0;
    for (let i = 1; i < r.nodes.length; i++) {
      if (!isJunction(r, i)) continue;
      const piece = simplify(r.nodes.slice(start, i + 1), ROAD_TOLERANCE_M);
      start = i;
      const a = piece[0]!;
      const b = piece[piece.length - 1]!;
      if (a.id === b.id && piece.length < 3) continue;
      const row = [indexOf(a), indexOf(b), r.cls, flags, name];
      let px = Math.round(a.x);
      let py = Math.round(a.y);
      for (const p of piece.slice(1, -1)) {
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        row.push(x - px, y - py);
        px = x;
        py = y;
      }
      edges.push(row);
    }
  }

  return { format: 'lincoln-roads', version: 1, attribution: ATTRIBUTION, origin: ORIGIN, names, nodes, edges, areas: [] };
}

// ---------- Areas ----------

type Position = number[];
export interface Feature {
  type: 'Feature';
  properties: Record<string, unknown> | null;
  geometry: { type: string; coordinates: unknown } | null;
}

export function areaKind(p: Record<string, unknown>, geomType: string): AreaKind | null {
  const s = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '');
  if (geomType === 'LineString' || geomType === 'MultiLineString') {
    return ['river', 'canal'].includes(s('waterway')) ? 'river' : null;
  }
  if (geomType !== 'Polygon' && geomType !== 'MultiPolygon') return null;
  if (s('natural') === 'water' || ['riverbank', 'dock'].includes(s('waterway')) || ['reservoir', 'basin'].includes(s('landuse'))) {
    return 'water';
  }
  if (
    ['park', 'nature_reserve', 'common'].includes(s('leisure')) ||
    ['forest', 'grass', 'recreation_ground', 'cemetery', 'meadow'].includes(s('landuse')) ||
    s('natural') === 'wood'
  ) {
    return 'green';
  }
  return null;
}

export const AREA_TOLERANCE_M = 2;
/** Smaller areas than this are left off (grass verges, garden ponds). */
export const MIN_AREA_M2: Record<'water' | 'green', number> = { water: 500, green: 2000 };

function ringArea(pts: XY[]): number {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j]!.x + pts[i]!.x) * (pts[j]!.y - pts[i]!.y);
  return Math.abs(a / 2);
}

function packRing(coords: Position[], toGrid: ToGrid): { flat: number[]; pts: XY[] } {
  const [ox, oy] = ORIGIN;
  const pts = coords.map(([lon, lat]) => {
    const p = toGrid(lon!, lat!);
    return { x: p.e - ox, y: p.n - oy };
  });
  const simple = simplify(pts, AREA_TOLERANCE_M);
  const flat: number[] = [];
  let px = 0;
  let py = 0;
  for (const p of simple) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    flat.push(x - px, y - py);
    px = x;
    py = y;
  }
  return { flat, pts };
}

/** Water, green spaces and river lines, packed for the road file. */
export function encodeAreas(features: Feature[], toGrid: ToGrid): RoadFile['areas'] {
  const out: RoadFile['areas'] = [];
  for (const f of features) {
    if (!f.geometry) continue;
    const kind = areaKind(f.properties ?? {}, f.geometry.type);
    if (!kind) continue;
    const k = AREA_KINDS.indexOf(kind);
    if (kind === 'river') {
      const lines = (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates) as Position[][];
      for (const line of lines) {
        const { flat } = packRing(line, toGrid);
        if (flat.length >= 4) out.push([k, flat]);
      }
      continue;
    }
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as Position[][][];
    for (const poly of polys) {
      const rings = poly.map((r) => packRing(r, toGrid));
      if (!rings[0] || ringArea(rings[0].pts) < MIN_AREA_M2[kind]) continue;
      out.push([k, ...rings.filter((r) => r.flat.length >= 8).map((r) => r.flat)]);
    }
  }
  return out;
}
