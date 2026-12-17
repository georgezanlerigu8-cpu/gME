/**
 * Builds public/data/places.json from OpenStreetMap (© OpenStreetMap contributors, ODbL).
 * Runs in GitHub Actions (see .github/workflows/map-data.yml), like the road file.
 *
 *   node --experimental-strip-types scripts/buildPlaces.ts <places.geojsonseq> <out.json> [--sample]
 */
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { LINCOLN_BOX, toBNG } from '../src/core/geo.ts';
import { decodePlaces, PLACE_KINDS } from '../src/core/placeData.ts';
import { buildPlaces } from './placesLib.ts';
import type { Feature } from './roadsLib.ts';

const MAX_BYTES = 1024 * 1024;
/** Checked against OpenStreetMap (Nominatim) on 2026-12-17. */
const KNOWN_PLACES: { name: string; near: { e: number; n: number } }[] = [
  { name: 'Lincoln Cathedral', near: toBNG(53.2343, -0.5362) },
  { name: 'Lincoln Castle', near: toBNG(53.2349, -0.541) },
  { name: 'Boultham Park', near: toBNG(53.2088, -0.5572) },
  { name: 'Lincoln station', near: toBNG(53.2261, -0.5398) },
];

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

const [inPath, outPath, ...flags] = process.argv.slice(2);
if (!inPath || !outPath) fail('Usage: buildPlaces.ts <places.geojsonseq> <out.json> [--sample]');
const features = readFileSync(inPath, 'utf8')
  .split('\n')
  .map((l) => l.replace(/^\x1e/, '').trim())
  .filter(Boolean)
  .map((l) => JSON.parse(l) as Feature);
const file = buildPlaces(features, (lon, lat) => toBNG(lat, lon), LINCOLN_BOX);
const json = JSON.stringify(file);
writeFileSync(outPath, json);

const places = decodePlaces(file);
const bytes = statSync(outPath).size;
console.log(`Places: ${places.length} (${PLACE_KINDS.map((k) => `${k} ${places.filter((p) => p.kind === k).length}`).join(', ')})`);
console.log(`Size: ${(bytes / 1024).toFixed(0)} KB (${(gzipSync(json).length / 1024).toFixed(0)} KB gzipped)`);
if (!flags.includes('--sample')) {
  for (const k of KNOWN_PLACES) {
    const hit = places.find((p) => p.name === k.name && Math.hypot(p.at.e - k.near.e, p.at.n - k.near.n) < 400);
    if (!hit) fail(`Known place missing or in the wrong spot: ${k.name}`);
  }
  if (places.length < 300) fail(`Only ${places.length} places — the extract looks too small.`);
  if (bytes > MAX_BYTES) fail(`Place file is ${(bytes / 1024).toFixed(0)} KB, over the 1 MB limit.`);
}
console.log('✓ All place checks passed');
