import { type WeekSummary, WEEK_GOALS } from '../../core/rideStats';

const RINGS = [
  { key: 'rides', label: 'Rides', unit: '', colour: 'var(--accent)', text: 'var(--accent-text)', r: 52 },
  { key: 'minutes', label: 'Minutes', unit: ' min', colour: 'var(--climb)', text: 'var(--climb-text)', r: 38 },
  { key: 'climbM', label: 'Climbed', unit: ' m', colour: 'var(--descent)', text: 'var(--descent-text)', r: 24 },
] as const;

export function WeeklyRings({ week }: { week: WeekSummary }) {
  return (
    <section class="glass card rings-card" aria-labelledby="rings-title">
      <h2 id="rings-title" class="t-heading">
        This week
      </h2>
      <div class="rings">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          {RINGS.map((ring) => {
            const c = 2 * Math.PI * ring.r;
            const f = Math.min(1, week[ring.key] / WEEK_GOALS[ring.key]);
            return (
              <g key={ring.key} transform="rotate(-90 60 60)">
                <circle cx="60" cy="60" r={ring.r} class="ring-track" style={{ stroke: ring.colour }} />
                <circle
                  cx="60"
                  cy="60"
                  r={ring.r}
                  class="ring-fill"
                  style={{ stroke: ring.colour, strokeDasharray: c, strokeDashoffset: c * (1 - f), '--c': c }}
                />
              </g>
            );
          })}
        </svg>
        <dl class="rings-legend">
          {RINGS.map((ring) => (
            <div key={ring.key}>
              <dt style={{ color: ring.text }}>{ring.label}</dt>
              <dd class="num">
                {week[ring.key]}
                {ring.unit} <span class="t-caption">of {WEEK_GOALS[ring.key]}{ring.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
