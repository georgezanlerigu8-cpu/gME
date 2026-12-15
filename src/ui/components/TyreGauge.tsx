interface Props {
  psi: number | null;
  minPsi: number;
  maxPsi: number;
}

/** Length of the half circle (radius 80). */
const ARC = Math.PI * 80;

/** Half-dial gauge: the needle sweeps to the recommended pressure. */
export function TyreGauge({ psi, minPsi, maxPsi }: Props) {
  const f = psi === null || maxPsi <= minPsi ? 0 : (psi - minPsi) / (maxPsi - minPsi);
  const angle = psi === null ? 0 : -90 + Math.min(1, Math.max(0, f)) * 180;
  const ticks = Array.from({ length: 7 }, (_, i) => -90 + i * 30);
  return (
    <div class="gauge">
      <svg viewBox="0 0 200 116" aria-hidden="true">
        <path d="M20 100 A80 80 0 0 1 180 100" class="gauge-track" />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          class="gauge-fill"
          style={{ opacity: psi === null ? 0 : 1, strokeDasharray: ARC, strokeDashoffset: ARC * (1 - (psi === null ? 0 : Math.min(1, Math.max(0, f)))) }}
        />
        {ticks.map((a) => (
          <line key={a} x1="100" y1="28" x2="100" y2="36" class="gauge-tick" transform={`rotate(${a} 100 100)`} />
        ))}
        <g class={`gauge-needle${psi === null ? ' gauge-idle' : ''}`} style={{ transform: `rotate(${angle}deg)` }}>
          <line x1="100" y1="100" x2="100" y2="34" />
        </g>
        <circle cx="100" cy="100" r="7" class="gauge-hub" />
        <text x="20" y="115" class="gauge-end">
          {minPsi}
        </text>
        <text x="180" y="115" class="gauge-end" text-anchor="end">
          {maxPsi}
        </text>
      </svg>
      <p class={`gauge-result num${psi === null ? ' gauge-prompt' : ''}`} aria-live="polite">
        {psi === null ? 'Enter your weight to see a pressure' : `Pump to ${psi} PSI`}
      </p>
    </div>
  );
}
