/**
 * Builds public/data/roads.json from OpenStreetMap (© OpenStreetMap contributors, ODbL).
 * Runs in GitHub Actions (see .github/workflows/map-data.yml), because the download
 * site isn't reachable from every machine.
 *
 *   node --experimental-strip-types scripts/buildRoads.ts bbox
 *     → prints the lon/lat box to cut from the Lincolnshire extract
 *   node --experimental-strip-types scripts/buildRoads.ts <ways.opl> <areas.geojsonseq> <out.json> [--sample]
 *     → builds and checks the road file (--sample skips the whole-city size checks)
 */
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { gzipSync } from 'node:zlib';
import { LINCOLN_BOX, fromBNG, toBNG } from '../src/core/geo.ts';
import { decodeRoads, CLASS, FLAG } from '../src/core/roadData.ts';
import { buildNetwork, encodeAreas, parseOplWay, type Feature, type OsmWay } from './roadsLib.ts';

const MAX_BYTES = 4 * 1024 * 1024;
/** Real Lincoln roads, taken from OpenStreetMap itself, that must survive the build. */
const KNOWN_ROADS = ['Steep Hill', 'High Street', 'Wigford Way', 'Carholme Road', 'Lindum Road', 'Brayford Wharf East'];
const CATHEDRAL = { e: 497807, n: 371807 };
/** The middle of Brayford Pool (53.2290, -0.5460), checked against OpenStreetMap. */
const BRAYFORD_POOL = toBNG(53.229, -0.546);

const box = { minE: LINCOLN_BOX.minE, minN: LINCOLN_BOX.minN, maxE: LINCOLN_BOX.maxE, maxN: LINCOLN_BOX.maxN };
const toGrid = (lon: number, lat: number) => toBNG(lat, lon);

function printBbox(): void {
  const margin = 300;
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 20; j++) {
      if (i !== 0 && i !== 20 && j !== 0 && j !== 20) continue;
      const e = box.minE - margin + ((box.maxE - box.minE + 2 * margin) * i) / 20;
      const n = box.minN - margin + ((box.maxN - box.minN + 2 * margin) * j) / 20;
      const { lat, lon } = fromBNG({ e, n });
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
  }
  console.log([minLon, minLat, maxLon, maxLat].map((v) => v.toFixed(5)).join(','));
}

async function readWays(path: string): Promise<OsmWay[]> {
  const ways: OsmWay[] = [];
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  for await (const line of lines) {
    const w = parseOplWay(line);
    if (w) ways.push(w);
  }
  return ways;
}

function readFeatures(path: string): Feature[] {
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((l) => l.replace(/^\x1e/, '').trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Feature);
}

function pointInRing(p: { e: number; n: number }, ring: { e: number; n: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a.n > p.n !== b.n > p.n && p.e < ((b.e - a.e) * (p.n - a.n)) / (b.n - a.n) + a.e) inside = !inside;
  }
  return inside;
}

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

async function build(waysPath: string, areasPath: string, outPath: string, sample: boolean): Promise<void> {
  const file = buildNetwork(await readWays(waysPath), toGrid, box);
  file.areas = encodeAreas(readFeatures(areasPath), toGrid);
  const json = JSON.stringify(file);
  writeFileSync(outPath, json);

  const roads = decodeRoads(file);
  const bytes = statSync(outPath).size;
  const gz = gzipSync(json).length;
  const byClass = Object.entries(CLASS).map(([k, v]) => `${k} ${roads.edges.filter((e) => e.cls === v).length}`);
  const rideable = roads.edges.filter((e) => e.flags & (FLAG.bikeForward | FLAG.bikeBackward));
  const km = (es: typeof roads.edges) => (es.reduce((s, e) => s + e.lengthM, 0) / 1000).toFixed(0);
  const kinds = ['water', 'green', 'river'].map((k) => `${k} ${roads.areas.filter((a) => a.kind === k).length}`);
  console.log(`Edges: ${roads.edges.length} (${byClass.join(', ')})`);
  console.log(`Rideable: ${rideable.length} edges, ${km(rideable)} km of ${km(roads.edges)} km`);
  console.log(`Areas: ${kinds.join(', ')}`);
  console.log(`Size: ${(bytes / 1024).toFixed(0)} KB (${(gz / 1024).toFixed(0)} KB gzipped)`);

  // Checks — the build fails rather than ship a broken map.
  for (const name of KNOWN_ROADS) {
    if (!roads.edges.some((e) => e.name === name)) fail(`Known road missing: ${name}`);
  }
  const steep = roads.edges.filter((e) => e.name === 'Steep Hill');
  const near = steep.some((e) => e.points.some((p) => Math.hypot(p.e - CATHEDRAL.e, p.n - CATHEDRAL.n) < 600));
  if (!near) fail('Steep Hill is not near the Cathedral — coordinates are wrong.');
  if (rideable.length === 0) fail('No rideable roads.');
  if (!roads.areas.some((a) => a.kind === 'water' && a.rings[0] && pointInRing(BRAYFORD_POOL, a.rings[0]))) {
    fail('Brayford Pool is missing from the water areas.');
  }
  if (!sample) {
    if (roads.edges.length < 5000) fail(`Only ${roads.edges.length} edges — the extract looks too small.`);
    if (!roads.areas.some((a) => a.kind === 'river')) fail('No rivers (the Witham and Fossdyke should be there).');
    if (bytes > MAX_BYTES) fail(`Road file is ${(bytes / 1048576).toFixed(1)} MB, over the 4 MB limit.`);
  }
  console.log('✓ All road checks passed');
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'bbox') printBbox();
else if (cmd && rest.length >= 2) await build(cmd, rest[0]!, rest[1]!, rest.includes('--sample'));
else fail('Usage: buildRoads.ts bbox | buildRoads.ts <ways.opl> <areas.geojsonseq> <out.json> [--sample]');
