import { gridDistance, type GridPoint } from './geo';
import type { Place, PlaceKind } from './placeData';
import type { Roads } from './roadData';

/**
 * Search that runs on the phone: places from the place file, streets from the road
 * file and Home. Matches the start of each word, and forgives a typing slip or two.
 */
export interface SearchItem {
  name: string;
  kind: PlaceKind | 'street' | 'home';
  at: GridPoint;
}

/** Smallest number of typing slips (a missing, extra or wrong letter, or two letters swapped) between two words. */
export function typoDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** How well one typed word fits one word of a name: 0 for the start of it, the typo count for a near miss, or null. */
function wordFit(q: string, w: string): number | null {
  if (w.startsWith(q)) return 0;
  if (q.length < 4) return null;
  const allowed = q.length >= 7 ? 2 : 1;
  let best = Infinity;
  for (const len of [q.length - 1, q.length, q.length + 1]) {
    if (len <= w.length) best = Math.min(best, typoDistance(q, w.slice(0, len)));
  }
  return best <= allowed ? best : null;
}

/** Landmarks before streets, because "cath" more often means the Cathedral than Cathedral Street. */
const KIND_RANK: Record<SearchItem['kind'], number> = {
  home: 0,
  landmark: 0,
  park: 0.2,
  station: 0.3,
  school: 0.4,
  area: 0.5,
  community: 0.6,
  sport: 0.6,
  health: 0.6,
  shop: 0.8,
  food: 0.8,
  street: 1,
};

export function search(items: SearchItem[], query: string, limit = 8): SearchItem[] {
  const qs = words(query);
  if (qs.length === 0) return [];
  const scored: { item: SearchItem; score: number }[] = [];
  for (const item of items) {
    const ws = words(item.name);
    let typos = 0;
    let ok = true;
    for (const q of qs) {
      let best: number | null = null;
      for (const w of ws) {
        const f = wordFit(q, w);
        if (f !== null && (best === null || f < best)) best = f;
      }
      if (best === null) {
        ok = false;
        break;
      }
      typos += best;
    }
    if (!ok) continue;
    const startsWell = wordFit(qs[0]!, ws[0] ?? '') !== null ? 0 : 0.5;
    // Typing a whole name ("Bailgate") means that place, not a shop called "Bailgate Deli".
    const exact = words(item.name.split(',')[0]!).join(' ') === qs.join(' ') ? -2 : 0;
    scored.push({ item, score: typos * 10 + KIND_RANK[item.kind] + startsWell + exact + item.name.length / 1000 });
  }
  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((s) => s.item);
}

/** Parts of a street further apart than this are separate streets that share a name (two Station Roads). */
const SAME_STREET_M = 300;

/**
 * One search entry per street. Streets that share a name in different places get
 * the nearest area's name added: "Station Road, Waddington".
 */
export function streetItems(roads: Roads, areas: SearchItem[]): SearchItem[] {
  const byName = new Map<string, GridPoint[][]>();
  for (const e of roads.edges) {
    if (!e.name) continue;
    const list = byName.get(e.name) ?? [];
    list.push(e.points);
    byName.set(e.name, list);
  }
  const out: SearchItem[] = [];
  for (const [name, parts] of byName) {
    // Join parts that touch or nearly touch into separate streets.
    const group = parts.map((_, i) => i);
    const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
    const ends = parts.map((p) => [p[0]!, p[p.length - 1]!]);
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        if (ends[i]!.some((a) => ends[j]!.some((b) => gridDistance(a, b) < SAME_STREET_M))) group[root(i)] = root(j);
      }
    }
    const streets = new Map<number, GridPoint[]>();
    parts.forEach((p, i) => streets.set(root(i), [...(streets.get(root(i)) ?? []), ...p]));
    for (const pts of streets.values()) {
      const mid = {
        e: pts.reduce((s, p) => s + p.e, 0) / pts.length,
        n: pts.reduce((s, p) => s + p.n, 0) / pts.length,
      };
      // The point on the street nearest its middle, so "go to Steep Hill" lands on Steep Hill.
      const at = pts.reduce((a, b) => (gridDistance(b, mid) < gridDistance(a, mid) ? b : a));
      let label = name;
      if (streets.size > 1 && areas.length > 0) {
        const near = areas.reduce((a, b) => (gridDistance(b.at, at) < gridDistance(a.at, at) ? b : a));
        label = `${name}, ${near.name}`;
      }
      out.push({ name: label, kind: 'street', at });
    }
  }
  return out;
}

/** Places with the same name this close together are one place mapped twice (a park's outline and its sign). */
const SAME_PLACE_M = 1000;

/**
 * Search entries for places. One place mapped twice becomes one entry; different places
 * that share a name get their area added: "All Saints, Nettleham".
 */
export function placeItems(places: Place[]): SearchItem[] {
  const areas = places.filter((p) => p.kind === 'area');
  const kept: Place[] = [];
  for (const p of places) {
    if (kept.some((k) => k.name === p.name && k.kind === p.kind && gridDistance(k.at, p.at) < SAME_PLACE_M)) continue;
    kept.push(p);
  }
  const count = new Map<string, number>();
  for (const p of kept) count.set(p.name, (count.get(p.name) ?? 0) + 1);
  return kept.map((p) => {
    if ((count.get(p.name) ?? 0) < 2 || areas.length === 0) return { name: p.name, kind: p.kind, at: p.at };
    const near = areas.reduce((a, b) => (gridDistance(b.at, p.at) < gridDistance(a.at, p.at) ? b : a));
    return { name: `${p.name}, ${near.name}`, kind: p.kind, at: p.at };
  });
}
