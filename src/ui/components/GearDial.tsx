import type { Gear } from '../../core/gears';
import { gearLabel } from '../../core/gears';

interface Props {
  gear: Gear;
  rearCount: number;
  frontCount: number;
  /** A change the coach is about to ask for. */
  target?: { gear: Gear; kind: 'climb' | 'downhill' | 'easier' } | undefined;
}

const SIZE = 340;
const C = SIZE / 2;

function arc(r: number, startDeg: number, endDeg: number): string {
  const p = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
  };
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p(startDeg)} A ${r} ${r} 0 ${large} 1 ${p(endDeg)}`;
}

function ring(count: number, r: number, gapDeg: number, active: number, target: number | null, cls: string, kind: string) {
  const span = 360 / count;
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    const state = n === active ? 'on' : n === target ? `target ${kind}` : 'off';
    return (
      <path
        key={n}
        d={arc(r, i * span + gapDeg / 2, (i + 1) * span - gapDeg / 2)}
        class={`seg ${cls} ${state}`}
        data-n={n}
      />
    );
  });
}

/** The big ride-screen gear readout: outer ring = 8 rear cogs, inner ring = 3 chainrings. */
export function GearDial({ gear, rearCount, frontCount, target }: Props) {
  const tl = target && target.gear.left !== gear.left ? target.gear.left : null;
  const tr = target && target.gear.right !== gear.right ? target.gear.right : null;
  const kind = target?.kind === 'climb' ? 'climb' : 'descent';
  const label =
    `Current gear ${gearLabel(gear)}.` + (target ? ` Coming up: ${gearLabel(target.gear)}.` : '');
  return (
    <div class="dial" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        {ring(rearCount, 150, 6, gear.right, tr, 'rear', kind)}
        {ring(frontCount, 110, 8, gear.left, tl, 'front', kind)}
      </svg>
      <div class="dial-readout num" key={`${gear.left}-${gear.right}`}>
        <span>L{gear.left}</span>
        <span>R{gear.right}</span>
      </div>
    </div>
  );
}
