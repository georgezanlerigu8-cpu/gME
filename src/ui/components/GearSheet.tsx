import { useEffect, useRef, useState } from 'preact/hooks';
import { type BikeSetup, type Gear, isCrossChained } from '../../core/gears';

interface Props {
  bike: BikeSetup;
  current: Gear;
  onPick: (g: Gear) => void;
  onClose: () => void;
}

/**
 * "I'm in a different gear": tell the app which gear you're really in.
 * One row per shifter, the way the levers are on the handlebars. Nothing changes until you tap Set.
 */
export function GearSheet({ bike, current, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<Gear>(current);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.lever-right [aria-pressed="true"]')?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const crossed = isCrossChained(bike, pick);
  const okRights = bike.rear.map((_, i) => i + 1).filter((r) => !isCrossChained(bike, { left: pick.left, right: r }));
  const row = (lever: 'left' | 'right', count: number) => (
    <div class={`lever-row lever-${lever}`} role="group" aria-labelledby={`lever-${lever}-title`}>
      <h3 id={`lever-${lever}-title`} class="lever-title">
        {lever === 'left' ? 'Left lever' : 'Right lever'}
        <span class="lever-hint">{lever === 'left' ? 'the front rings' : 'the back cogs'}</span>
      </h3>
      <div class="lever-buttons" style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
          const g = { ...pick, [lever]: n };
          const locked = lever === 'right' && isCrossChained(bike, g);
          const on = pick[lever] === n;
          const name = lever === 'left' ? `Left ${n}` : `Right ${n}`;
          return (
            <button
              key={n}
              class={`gear-tile num${on ? ' on' : ''}`}
              disabled={locked}
              aria-pressed={on}
              aria-label={locked ? `${name}: avoid with left ${pick.left}, chain is crossed` : name}
              onClick={() => !locked && setPick(g)}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div class="sheet-backdrop" onClick={onClose}>
      <div
        ref={ref}
        class="sheet sheet-solid"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gear-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="sheet-grab" aria-hidden="true" />
        <div class="row">
          <h2 id="gear-sheet-title" class="t-heading grow">
            Which gear are you in?
          </h2>
          <button class="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
        {row('left', bike.front.length)}
        {row('right', bike.rear.length)}
        {crossed && (
          <p class="lever-note" role="alert">
            {`Left ${pick.left} with right ${pick.right} crosses the chain, which wears it out. ` +
              `Move the right lever to ${okRights[0]}–${okRights[okRights.length - 1]}.`}
          </p>
        )}
        <button class="btn btn-primary lever-set" disabled={crossed} onClick={() => !crossed && onPick(pick)}>
          {`Set left ${pick.left}, right ${pick.right}`}
        </button>
      </div>
    </div>
  );
}
