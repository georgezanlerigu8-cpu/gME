import type { ProfileSample } from '../../core/lookahead';

const W = 250;
const H = 64;
const STEEP_PCT = 6;

/** Live side-view of the next 250 m. The dot on the left is you. */
export function HillAhead({ profile }: { profile: ProfileSample[] | undefined }) {
  if (!profile || profile.length < 2) {
    return (
      <div class="hill hill-empty" role="img" aria-label="Hill ahead: waiting for GPS heading">
        <span class="t-caption">Hill profile appears once you're moving</span>
      </div>
    );
  }
  const hs = profile.map((s) => s.h);
  const lo = Math.min(...hs);
  const hi = Math.max(lo + 8, Math.max(...hs)); // at least 8 m of height range so flat looks flat
  const y = (h: number) => H - 8 - ((h - lo) / (hi - lo)) * (H - 20);
  const pts = profile.map((s) => [s.d, y(s.h)] as const);
  const line = pts.map(([x, yy], i) => `${i ? 'L' : 'M'}${x} ${yy.toFixed(1)}`).join(' ');
  const area = `${line} L${W} ${H} L0 ${H} Z`;
  const steep = profile.slice(0, -1).flatMap((s, i) => {
    if (s.slopePct < STEEP_PCT) return [];
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[i + 1]!;
    return [<path key={i} d={`M${x1} ${y1} L${x2} ${y2} L${x2} ${H} L${x1} ${H} Z`} fill="url(#steep)" />];
  });
  const rise = Math.round((profile.at(-1)!.h - profile[0]!.h) * 10) / 10;
  const desc = rise > 1 ? `rises ${rise} metres` : rise < -1 ? `drops ${-rise} metres` : 'stays about level';
  return (
    <div class="hill" role="img" aria-label={`Next 250 metres ${desc}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="steep" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#FF7A4D" />
            <stop offset="1" stop-color="#FF3B5C" />
          </linearGradient>
        </defs>
        <path d={area} class="hill-area" />
        {steep}
        <path d={line} class="hill-line" vector-effect="non-scaling-stroke" />
      </svg>
      <span class="hill-dot" style={{ top: `${(pts[0]![1] / H) * 100}%` }} />
    </div>
  );
}
