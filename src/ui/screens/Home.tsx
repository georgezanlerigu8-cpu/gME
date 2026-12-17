import { useEffect, useRef, useState } from 'preact/hooks';
import { partOfDay } from '../../core/greeting';
import { summariseWeek, WEEK_GOALS } from '../../core/rideStats';
import { tyrePressurePsi } from '../../core/tyre';
import { tyreSizeFor } from '../../core/tyreSizes';
import type { AppData } from '../../core/appData';
import { BikeArt } from '../components/BikeArt';
import { SwipeToStart } from '../components/SwipeToStart';
import { TyreCheck } from './Me';

interface Props {
  data: AppData;
  now: Date;
  onStartRide: () => void;
  onOpenMe: () => void;
  onPlan: () => void;
  onChange: (d: AppData) => void;
}

/** "700c" from a tyre label like "700×40c"; the Crossfire 2 has 700c wheels. */
const wheelName = (circumferenceM: number) => tyreSizeFor(circumferenceM)?.label.split('×')[0] ?? '700';

export function Home({ data, now, onStartRide, onOpenMe, onPlan, onChange }: Props) {
  const [tyres, setTyres] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const week = summariseWeek(data.rides, now);
  const { riderKg, tyreMinPsi, tyreMaxPsi } = data.profile;
  const psi =
    riderKg === null ? null : tyrePressurePsi({ riderKg, minPsi: tyreMinPsi, maxPsi: tyreMaxPsi, wet: false });
  const b = data.bike;

  useEffect(() => {
    if (!tyres) return;
    closeBtn.current?.focus();
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setTyres(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [tyres]);

  return (
    <main class="home screen">
      <div class="contours home-contours" aria-hidden="true" />
      <div class="home-glow" aria-hidden="true" />
      <header class="home-head">
        <div>
          <p class="home-place">Lincoln, {partOfDay(now.getHours())}</p>
          <p class="home-sub">Your bike</p>
        </div>
        <button class="glass round-btn press" aria-label="Me and settings" onClick={onOpenMe}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <circle cx="12" cy="12" r="8" stroke-dasharray="3 2.3" />
          </svg>
        </button>
      </header>
      <h1 class="home-title">Crossfire 2</h1>
      <p class="home-spec">
        Carrera hybrid, {b.front.length} × {b.rear.length} gears, {wheelName(b.wheelCircumferenceM)}c wheels
      </p>

      <div class="home-bike">
        <BikeArt class="rollin" />
        <span class="ink chip rise" style={{ animationDelay: '1.3s' }}>
          Brayford to the Cathedral: 59 m up
        </span>
      </div>

      <div class="bento">
        <section class="gloss tile rise" style={{ animationDelay: '0.5s' }} aria-label="Rides this week">
          <span class="tile-label">This week</span>
          <span class="tile-num num">
            {week.rides}
            <small>/{WEEK_GOALS.rides}</small>
          </span>
          <span class="tile-foot">
            rides, {week.minutes} of {WEEK_GOALS.minutes} min
          </span>
        </section>
        <section class="ink tile rise" style={{ animationDelay: '0.6s' }} aria-label="Climbed this week">
          <span class="tile-label">Climbed</span>
          <span class="tile-num num">
            {week.climbM}
            <small> m</small>
          </span>
          <span class="tile-foot tile-foot-muted">of {WEEK_GOALS.climbM} m</span>
        </section>
      </div>

      <button class="glass wide-tile press rise" style={{ animationDelay: '0.7s' }} onClick={() => setTyres(true)}>
        <span>
          <span class="wide-title">Tyres</span>
          <span class="wide-text">
            {psi === null ? 'Add your weight to get a pressure' : `Pump to ${psi} PSI before you go`}
          </span>
        </span>
        <span class="gloss go-dot" aria-hidden="true">
          ›
        </span>
      </button>

      <button class="glass wide-tile press rise" style={{ animationDelay: '0.8s' }} onClick={onPlan}>
        <span>
          <span class="wide-title">Plan a ride</span>
          <span class="wide-text">Search a place in Lincoln and pick the fastest or the easiest way there.</span>
        </span>
        <span class="gloss go-dot" aria-hidden="true">
          ›
        </span>
      </button>

      <div class="home-swipe">
        <SwipeToStart label="Swipe to start free ride" onStart={onStartRide} />
      </div>

      {tyres && (
        <>
          <div class="scrim fade" onClick={() => setTyres(false)} />
          <section class="glass tyre-sheet grow-in" role="dialog" aria-modal="true" aria-labelledby="tyre-sheet-title">
            <div class="row sheet-head">
              <h2 id="tyre-sheet-title" class="t-heading grow">
                Tyre check
              </h2>
              <button ref={closeBtn} class="glass round-btn press" aria-label="Close" onClick={() => setTyres(false)}>
                ×
              </button>
            </div>
            <TyreCheck data={data} onChange={onChange} title={false} />
          </section>
        </>
      )}
    </main>
  );
}
