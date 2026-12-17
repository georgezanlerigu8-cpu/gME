import { describe, it, expect } from 'vitest';
import { placeItems, search, streetItems, typoDistance, type SearchItem } from './search';
import type { Roads, RoadEdge } from './roadData';

const at = (e: number, n: number) => ({ e, n });
const items: SearchItem[] = [
  { name: 'Lincoln Cathedral', kind: 'landmark', at: at(497807, 371807) },
  { name: 'Lincoln Castle', kind: 'landmark', at: at(497580, 371850) },
  { name: 'Cathedral Street', kind: 'street', at: at(497700, 371700) },
  { name: 'Brayford Pool Marina', kind: 'landmark', at: at(497250, 371200) },
  { name: 'Brayford Wharf East', kind: 'street', at: at(497300, 371100) },
  { name: 'Boultham Park', kind: 'park', at: at(496000, 369100) },
  { name: 'Steep Hill', kind: 'street', at: at(497700, 371600) },
  { name: "St Peter's Church", kind: 'landmark', at: at(497000, 370000) },
];

const names = (r: SearchItem[]) => r.map((i) => i.name);

describe('typoDistance', () => {
  it('counts the smallest number of typing slips', () => {
    expect(typoDistance('brayford', 'brayford')).toBe(0);
    expect(typoDistance('brayfrd', 'brayford')).toBe(1); // a missing letter
    expect(typoDistance('baryford', 'brayford')).toBe(1); // two letters swapped
    expect(typoDistance('braxford', 'brayford')).toBe(1); // a wrong letter
  });
});

describe('search', () => {
  it('finds places from the start of a word as you type', () => {
    expect(names(search(items, 'cath'))[0]).toBe('Lincoln Cathedral');
    expect(names(search(items, 'cath'))).toContain('Cathedral Street');
    expect(names(search(items, 'steep'))).toEqual(['Steep Hill']);
  });

  it('copes with a typo', () => {
    expect(names(search(items, 'brayfrd'))).toEqual(['Brayford Pool Marina', 'Brayford Wharf East']);
    expect(names(search(items, 'boultam park'))).toEqual(['Boultham Park']);
  });

  it('needs every word to match', () => {
    expect(names(search(items, 'lincoln castle'))).toEqual(['Lincoln Castle']);
    expect(search(items, 'castle cathedral')).toEqual([]);
  });

  it('ignores capitals and apostrophes', () => {
    expect(names(search(items, 'ST PETERS'))).toEqual(["St Peter's Church"]);
  });

  it('puts Home first when it is set and the words fit', () => {
    const home: SearchItem = { name: 'Home', kind: 'home', at: at(496000, 370000) };
    expect(names(search([...items, home], 'ho'))[0]).toBe('Home');
  });

  it('puts a name you typed in full above longer names that contain it', () => {
    const list: SearchItem[] = [
      { name: 'Bailgate Deli', kind: 'shop', at: at(497600, 371950) },
      { name: 'Bailgate Methodist Church', kind: 'landmark', at: at(497620, 371990) },
      { name: 'Bailgate', kind: 'street', at: at(497650, 372000) },
    ];
    expect(names(search(list, 'bailgate'))[0]).toBe('Bailgate');
    expect(names(search(list, 'Bailgate deli'))[0]).toBe('Bailgate Deli');
  });

  it('returns nothing for an empty search, and at most the limit', () => {
    expect(search(items, '  ')).toEqual([]);
    expect(search(items, 'l', 2)).toHaveLength(2);
  });
});

describe('streetItems', () => {
  const edge = (name: string | null, pts: [number, number][]): RoadEdge => ({
    from: 0,
    to: 1,
    cls: 2,
    flags: 3,
    name,
    points: pts.map(([e, n]) => at(e, n)),
    lengthM: Math.hypot(pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1]),
  });

  it('makes one search entry per street, and one per separate street of the same name', () => {
    const roads: Roads = {
      nodes: [],
      names: [],
      areas: [],
      edges: [
        edge('Steep Hill', [[497700, 371500], [497700, 371600]]),
        edge('Steep Hill', [[497700, 371600], [497700, 371700]]),
        edge('Station Road', [[491000, 366000], [491100, 366000]]),
        edge('Station Road', [[503000, 378000], [503100, 378000]]), // a different village
        edge(null, [[0, 0], [1, 1]]),
      ],
    };
    const areas: SearchItem[] = [
      { name: 'Waddington', kind: 'area', at: at(491200, 366100) },
      { name: 'Nettleham', kind: 'area', at: at(503000, 377800) },
    ];
    const streets = streetItems(roads, areas);
    expect(streets.map((s) => s.name).sort()).toEqual(['Station Road, Nettleham', 'Station Road, Waddington', 'Steep Hill']);
    expect(streets.find((s) => s.name === 'Steep Hill')!.at).toEqual(at(497700, 371600));
    expect(streets.every((s) => s.kind === 'street')).toBe(true);
  });
});

describe('placeItems', () => {
  it('merges one place mapped twice, and tells apart same-named places by their area', () => {
    const items = placeItems([
      { name: 'Boultham Park', kind: 'park', at: at(496000, 369100) },
      { name: 'Boultham Park', kind: 'park', at: at(496300, 369300) }, // the same park, mapped twice
      { name: 'All Saints', kind: 'landmark', at: at(491000, 366000) },
      { name: 'All Saints', kind: 'landmark', at: at(503000, 378000) },
      { name: 'Waddington', kind: 'area', at: at(491200, 366100) },
      { name: 'Nettleham', kind: 'area', at: at(503000, 377800) },
    ]);
    expect(items.map((i) => i.name).sort()).toEqual([
      'All Saints, Nettleham',
      'All Saints, Waddington',
      'Boultham Park',
      'Nettleham',
      'Waddington',
    ]);
  });
});
