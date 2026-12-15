import { useRef, useState } from 'preact/hooks';
import { Wheel } from './BikeArt';

const KNOB = 58;
const PAD = 7;
/** Fraction of the track the wheel must travel before letting go starts the ride. */
const ARM_AT = 0.8;

interface Props {
  label: string;
  onStart: () => void;
}

/**
 * Drag the wheel to the right to start. A plain tap also starts, so VoiceOver,
 * keyboards and anyone who finds swiping hard can still use it.
 *
 * iOS only lets a page start speech inside a touch or click handler, so `onStart`
 * is always called straight from one (never after a timer).
 */
export function SwipeToStart({ label, onStart }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; max: number; x: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const maxX = () => {
    const w = track.current?.clientWidth ?? 0;
    return w > 0 ? w - KNOB - PAD * 2 : 320;
  };
  const armed = drag.current !== null && x >= drag.current.max * ARM_AT;

  const finish = (start: boolean) => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    setX(0);
    if (d?.moved) skipClick.current = true;
    if (start) onStart();
  };

  const end = () => {
    const d = drag.current;
    if (!d) return;
    finish(d.x >= d.max * ARM_AT);
  };

  return (
    <div class="swipe ink" ref={track}>
      <span class="swipe-hint" style={{ opacity: Math.max(0, 1 - x / 160) }}>
        {label}
        <span class="swipe-chevrons" aria-hidden="true">
          <span>›</span>
          <span>›</span>
          <span>›</span>
        </span>
      </span>
      <button
        class={`swipe-knob${dragging ? ' dragging' : ''}`}
        aria-label="Start free ride"
        style={{ transform: `translateX(${x}px) rotate(${(x / (KNOB / 2)) * 57.3}deg)` }}
        onPointerDown={(e) => {
          drag.current = { startX: e.clientX, max: maxX(), x: 0, moved: false };
          setDragging(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* Not every browser supports capture; dragging still works while the finger stays on the knob. */
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = Math.min(d.max, Math.max(0, e.clientX - d.startX));
          if (dx > 6) d.moved = true;
          d.x = dx;
          setX(dx);
        }}
        onPointerUp={(e) => {
          // On a touch screen, finish in touchend instead: iOS counts that as a tap for unlocking speech.
          if (e.pointerType === 'touch' && 'ontouchend' in window) return;
          end();
        }}
        onTouchEnd={end}
        onPointerCancel={() => finish(false)}
        onClick={() => {
          if (skipClick.current) {
            skipClick.current = false;
            return;
          }
          onStart();
        }}
      >
        <span class="swipe-face" aria-hidden="true">
          {armed ? (
            <svg class="swipe-tick" viewBox="0 0 58 58">
              <path d="M18 30l7 7 15-16" />
            </svg>
          ) : (
            <svg viewBox="20 130 140 140" class="swipe-wheel">
              <Wheel x={90} />
            </svg>
          )}
        </span>
      </button>
    </div>
  );
}
