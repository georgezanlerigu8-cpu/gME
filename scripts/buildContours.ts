/**
 * Builds public/contours.svg: height lines of central Lincoln, used as the faint background.
 * Made from public/data/elevation.bin (OS Terrain 50). Run: npm run data:contours
 *
 * Contains OS data © Crown copyright and database right. Open Government Licence v3.0.
 *
 * The lines are drawn in black and used as a CSS mask, so the app can colour them for light or dark mode.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chainSegments, contourSegments, pathData, type Pt } from './contoursLib.ts';

const meta = JSON.parse(readFileSync('public/data/elevation.json', 'utf8')) as {
  originE: number;
  originN: number;
  cellSize: number;
  cols: number;
  rows: number;
};
const buf = readFileSync('public/data/elevation.bin');
const dm = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);

// Window round the city centre: the Brayford Pool, Steep Hill and the Cathedral.
const E0 = 494800;
const E1 = 500800;
const N0 = 369100;
const N1 = 374800;
const W = 440;
const H = Math.round((W * (N1 - N0)) / (E1 - E0));

const c0 = (E0 - meta.originE) / meta.cellSize;
const r0 = (N0 - meta.originN) / meta.cellSize;
const cols = (E1 - E0) / meta.cellSize + 1;
const rows = (N1 - N0) / meta.cellSize + 1;
const height = (c: number, r: number) => dm[(r0 + r) * meta.cols + (c0 + c)]! / 10;

// Grid rows count northwards; SVG y counts down the page.
const toPx = ([c, r]: Pt): Pt => [(c / (cols - 1)) * W, H - (r / (rows - 1)) * H];

let min = Infinity;
let max = -Infinity;
for (let r = 0; r < rows; r++)
  for (let c = 0; c < cols; c++) {
    min = Math.min(min, height(c, r));
    max = Math.max(max, height(c, r));
  }

const STEP = 5;
let minor = '';
let major = '';
for (let level = Math.ceil(min / STEP) * STEP; level <= max; level += STEP) {
  const d = pathData(chainSegments(contourSegments(height, cols, rows, level)), toPx);
  if (level % 25 === 0) major += d;
  else minor += d;
}

const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
  `<!-- Contains OS data © Crown copyright and database right. OS Terrain 50, Open Government Licence v3.0. -->` +
  `<g fill="none" stroke="#000" stroke-linejoin="round" stroke-linecap="round">` +
  `<path stroke-width="1" stroke-opacity="0.55" d="${minor}"/>` +
  `<path stroke-width="1.6" d="${major}"/></g></svg>\n`;
writeFileSync('public/contours.svg', svg);
console.log(`contours.svg: ${W}×${H}, ${min.toFixed(1)}–${max.toFixed(1)} m, ${(svg.length / 1024).toFixed(0)} KB`);
