/**
 * Side view of a Carrera Crossfire 2: charcoal frame, suspension fork with silver legs,
 * blue stripes on the rims and fork, mudguards, and wheels and chainring that can spin.
 * Decoration only, so it's hidden from screen readers.
 */
const BLUE = '#2F7FE0';
const SILVER = '#B8BDC3';

function Spokes({ x }: { x: number }) {
  return (
    <>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <line
            key={i}
            x1={x}
            y1={200}
            x2={(x + 58 * Math.cos(a)).toFixed(1)}
            y2={(200 + 58 * Math.sin(a)).toFixed(1)}
            stroke="var(--tyre)"
            stroke-width="1.2"
            opacity=".5"
          />
        );
      })}
    </>
  );
}

export function Wheel({ x }: { x: number }) {
  return (
    <g class="spin">
      <circle cx={x} cy={200} r={66} fill="none" stroke="var(--tyre)" stroke-width="9" />
      <path d={`M${x - 60} 200 A60 60 0 0 1 ${x - 30} 148`} fill="none" stroke={BLUE} stroke-width="3.5" />
      <path d={`M${x + 60} 200 A60 60 0 0 1 ${x + 30} 252`} fill="none" stroke={BLUE} stroke-width="3.5" />
      <Spokes x={x} />
      <circle cx={x} cy={200} r={13} fill="none" stroke="var(--tyre)" stroke-width="2.5" />
    </g>
  );
}

export function BikeArt({ class: cls = '' }: { class?: string }) {
  return (
    <svg class={`bike-art ${cls}`} viewBox="10 70 380 200" aria-hidden="true" focusable="false">
      <Wheel x={90} />
      <Wheel x={304} />
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        {/* Mudguards */}
        <path d="M32 176 A72 72 0 0 1 136 150" stroke="var(--tyre)" stroke-width="3" />
        <path d="M246 176 A72 72 0 0 1 350 150" stroke="var(--tyre)" stroke-width="3" />
        {/* Frame */}
        <path d="M90 200 L176 213 L147 117 Z M147 117 L282 108 L290 140 L176 213" stroke="var(--frame)" stroke-width="8" />
        <path d="M262 150 L200 196" stroke={SILVER} stroke-width="3" />
        {/* Suspension fork: charcoal crown, silver legs, blue stripe */}
        <path d="M290 140 L297 168" stroke="var(--frame)" stroke-width="10" />
        <path d="M297 168 L304 200" stroke={SILVER} stroke-width="5" />
        <path d="M291 150 L294 162" stroke={BLUE} stroke-width="3" />
        {/* Seat and handlebars */}
        <path d="M147 117 L141 88 M122 86 Q141 80 162 85" stroke="var(--tyre)" stroke-width="6" />
        <path d="M282 108 L286 94 L304 92 M304 92 L318 96" stroke="var(--tyre)" stroke-width="6" />
        {/* Chainring and cranks */}
        <g class="spin">
          <circle cx="176" cy="213" r="21" stroke={BLUE} stroke-width="4" stroke-dasharray="3 2.2" />
          <circle cx="176" cy="213" r="14" stroke={BLUE} stroke-width="2" />
          <path d="M176 213 L196 238 M188 238 L204 238 M176 213 L156 188 M148 188 L164 188" stroke="var(--tyre)" stroke-width="5" />
        </g>
        {/* Chain */}
        <path d="M90 188 L176 192 M90 212 L176 234" stroke="var(--tyre)" stroke-width="1.5" opacity=".6" />
      </g>
    </svg>
  );
}
