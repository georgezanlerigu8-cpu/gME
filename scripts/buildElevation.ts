/**
 * Builds public/data/elevation.bin + elevation.json from Ordnance Survey OS Terrain 50.
 * Run by GitHub Actions (npm run data:elevation). Needs the `unzip` command.
 *
 * Contains OS data © Crown copyright and database right. Open Government Licence v3.0.
 */
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { mosaic, nearestHeight, parseAsc, toLittleEndian, NO_DATA } from './elevationLib.ts';

const DOWNLOAD_URL =
  'https://api.os.uk/downloads/v1/products/Terrain50/downloads?area=GB&format=ASCII+Grid+and+GML+%28Grid%29&redirect';
const RAW = process.env.DATA_RAW ?? 'data-raw';
const OUT = 'public/data';
const TILES = ['sk/sk96', 'sk/sk97', 'tf/tf06', 'tf/tf07'];

const GRID = { originE: 490000, originN: 365000, cellSize: 50, cols: 300, rows: 300 };

const CHECKS = [
  { name: 'Lincoln Cathedral', e: 497800, n: 371800, test: (h: number) => h >= 60, rule: '≥ 60 m' },
  { name: 'Brayford Pool', e: 497300, n: 371000, test: (h: number) => h <= 15, rule: '≤ 15 m' },
];

async function download(): Promise<string> {
  mkdirSync(RAW, { recursive: true });
  const zip = join(RAW, 'terr50_gagg_gb.zip');
  if (existsSync(zip)) {
    console.log(`Using cached ${zip}`);
    return zip;
  }
  console.log('Downloading OS Terrain 50 (about 160 MB)…');
  const res = await fetch(DOWNLOAD_URL);
  if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), createWriteStream(zip));
  return zip;
}

function extractTile(zip: string, tile: string): string {
  const dir = join(RAW, 'tiles');
  mkdirSync(dir, { recursive: true });
  // The big zip holds one small zip per 10 km square, e.g. data/sk/sk97_OST50GRID_20260529.zip
  execFileSync('unzip', ['-o', '-q', '-j', zip, `data/${tile}_OST50GRID_*.zip`, '-d', dir]);
  const name = tile.split('/')[1]!;
  const inner = execFileSync('sh', ['-c', `ls ${dir}/${name}_OST50GRID_*.zip | tail -1`]).toString().trim();
  execFileSync('unzip', ['-o', '-q', '-j', inner, `${name.toUpperCase()}.asc`, '-d', dir]);
  return join(dir, `${name.toUpperCase()}.asc`);
}

async function main(): Promise<void> {
  const zip = await download();
  const tiles = TILES.map((t) => parseAsc(readFileSync(extractTile(zip, t), 'utf8')));
  const g = mosaic(tiles, GRID.originE, GRID.originN, GRID.cellSize, GRID.cols, GRID.rows);

  const missing = g.data.reduce((n, v) => n + (v === NO_DATA ? 1 : 0), 0);
  console.log(`Grid ${g.cols}×${g.rows}, missing posts: ${missing}`);

  let ok = true;
  for (const c of CHECKS) {
    const h = nearestHeight(g, c.e, c.n);
    const pass = h !== null && c.test(h);
    console.log(`${pass ? 'PASS' : 'FAIL'} ${c.name} (E ${c.e}, N ${c.n}): ${h} m, expected ${c.rule}`);
    ok &&= pass;
  }
  if (missing > 0) {
    console.log('FAIL some posts are missing');
    ok = false;
  }
  if (!ok) process.exit(1);

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'elevation.bin'), toLittleEndian(g.data));
  writeFileSync(
    join(OUT, 'elevation.json'),
    JSON.stringify(
      {
        originE: g.originE,
        originN: g.originN,
        cellSize: g.cellSize,
        cols: g.cols,
        rows: g.rows,
        noData: NO_DATA,
        unit: 'dm',
        order: 'row-major, south row first, little-endian Int16',
        source: 'OS Terrain 50 (ASCII grid)',
        attribution: 'Contains OS data © Crown copyright and database right',
        licence: 'Open Government Licence v3.0',
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`Wrote ${OUT}/elevation.bin (${g.data.length * 2} bytes) and elevation.json`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
