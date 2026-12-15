/**
 * Contour lines (lines of equal height) from a height grid, using "marching squares":
 * look at each square of four neighbouring heights and draw where the chosen height crosses its edges.
 * Coordinates are in grid cells: x = column, y = row.
 */
export type Pt = [number, number];
export type Seg = [Pt, Pt];

export function contourSegments(height: (c: number, r: number) => number, cols: number, rows: number, level: number): Seg[] {
  const out: Seg[] = [];
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const corners: Pt[] = [
        [c, r],
        [c + 1, r],
        [c + 1, r + 1],
        [c, r + 1],
      ];
      const v = corners.map(([x, y]) => height(x, y));
      const pts: Pt[] = [];
      for (let i = 0; i < 4; i++) {
        const a = v[i]!;
        const b = v[(i + 1) % 4]!;
        if (a < level !== b < level) {
          const t = (level - a) / (b - a);
          const [x1, y1] = corners[i]!;
          const [x2, y2] = corners[(i + 1) % 4]!;
          pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
        }
      }
      for (let i = 0; i + 1 < pts.length; i += 2) out.push([pts[i]!, pts[i + 1]!]);
    }
  }
  return out;
}

const key = ([x, y]: Pt) => `${x.toFixed(4)},${y.toFixed(4)}`;

/** Joins segments that share an end into longer lines, so the SVG is much smaller. */
export function chainSegments(segs: Seg[]): Pt[][] {
  const byEnd = new Map<string, number[]>();
  segs.forEach((s, i) => {
    for (const p of s) {
      const k = key(p);
      byEnd.set(k, [...(byEnd.get(k) ?? []), i]);
    }
  });
  const used = new Array<boolean>(segs.length).fill(false);
  const next = (p: Pt): Pt | null => {
    for (const i of byEnd.get(key(p)) ?? []) {
      if (used[i]) continue;
      used[i] = true;
      const [a, b] = segs[i]!;
      return key(a) === key(p) ? b : a;
    }
    return null;
  };
  const lines: Pt[][] = [];
  segs.forEach((s, i) => {
    if (used[i]) return;
    used[i] = true;
    const line: Pt[] = [s[0], s[1]];
    for (let p = next(line[line.length - 1]!); p; p = next(p)) line.push(p);
    for (let p = next(line[0]!); p; p = next(p)) line.unshift(p);
    lines.push(line);
  });
  return lines;
}

/** SVG path data, with points converted by `toPx` and rounded to whole pixels. */
export function pathData(lines: Pt[][], toPx: (p: Pt) => Pt): string {
  let d = '';
  for (const line of lines) {
    let last = '';
    let part = '';
    let n = 0;
    for (const p of line) {
      const [x, y] = toPx(p);
      const xy = `${Math.round(x)} ${Math.round(y)}`;
      if (xy === last) continue;
      part += (n === 0 ? 'M' : 'L') + xy;
      last = xy;
      n++;
    }
    if (n > 1) d += part;
  }
  return d;
}
