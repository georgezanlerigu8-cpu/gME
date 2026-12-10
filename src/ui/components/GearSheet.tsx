import { useEffect, useRef } from 'preact/hooks';
import { type BikeSetup, type Gear, isCrossChained, sameGear } from '../../core/gears';

interface Props {
  bike: BikeSetup;
  current: Gear;
  onPick: (g: Gear) => void;
  onClose: () => void;
}

/** "I'm in a different gear": pick the gear you're really in. Cross-chained gears are locked. */
export function GearSheet({ bike, current, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const lefts = bike.front.map((_, i) => i + 1);
  const rights = bike.rear.map((_, i) => i + 1);
  return (
    <div class="sheet-backdrop" onClick={onClose}>
      <div
        ref={ref}
        class="sheet glass"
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
        <div class="gear-grid" style={{ gridTemplateColumns: `repeat(${lefts.length}, 1fr)` }}>
          {lefts.map((l) => (
            <div key={`h${l}`} class="gear-col-head t-caption">
              Left {l}
            </div>
          ))}
          {rights.flatMap((r) =>
            lefts.map((l) => {
              const g = { left: l, right: r };
              const locked = isCrossChained(bike, g);
              const on = sameGear(g, current);
              return (
                <button
                  key={`${l}-${r}`}
                  class={`gear-tile num${on ? ' on' : ''}`}
                  disabled={locked}
                  aria-pressed={on}
                  aria-label={locked ? `Left ${l}, right ${r}: avoid, chain is crossed` : `Left ${l}, right ${r}`}
                  onClick={() => !locked && onPick(g)}
                >
                  {locked ? (
                    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                      <rect x="4" y="9" width="12" height="9" rx="2" fill="currentColor" />
                      <path d="M7 9V6.5a3 3 0 0 1 6 0V9" fill="none" stroke="currentColor" stroke-width="2" />
                    </svg>
                  ) : (
                    <>R{r}</>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
