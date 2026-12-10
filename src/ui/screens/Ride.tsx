import { useState } from 'preact/hooks';
import type { BikeSetup } from '../../core/gears';
import type { RideRecord } from '../../core/appData';
import type { RideView } from '../rideSession';
import { rideBanners, rideStatusLine } from '../rideBanners';
import { Banner } from '../components/Banner';
import { GearDial } from '../components/GearDial';
import { HillAhead } from '../components/HillAhead';
import { GearSheet } from '../components/GearSheet';
import type { Gear } from '../../core/gears';

export function formatDuration(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return h ? `${h}:${mm}:${String(sec).padStart(2, '0')}` : `${mm}:${String(sec).padStart(2, '0')}`;
}

interface ActiveProps {
  view: RideView;
  bike: BikeSetup;
  onGear: (g: Gear) => void;
  onEnd: () => void;
}

export function ActiveRide({ view, bike, onGear, onEnd }: ActiveProps) {
  const [sheet, setSheet] = useState(false);
  const banners = rideBanners(view);
  const o = view.output;
  const speed = o?.speedKmh ?? 0;
  const status = rideStatusLine(view);
  const upcoming = o?.upcoming;
  return (
    <main class="ride theme-dark">
      <div class="ride-top">
        {banners.map((b) => (
          <Banner key={b}>{b}</Banner>
        ))}
        <div class="ride-stats">
          <div>
            <span class="ride-speed num">{speed < 1 ? '0' : speed.toFixed(0)}</span>
            <span class="ride-unit">km/h</span>
          </div>
          <div class="ride-side num">
            <span>{formatDuration(view.elapsedS)}</span>
            <span>{(view.distanceM / 1000).toFixed(1)} km</span>
          </div>
        </div>
        <p class={`ride-status ${upcoming?.kind ?? ''}`} aria-live="polite">
          {status}
        </p>
      </div>

      <GearDial
        gear={view.gear}
        rearCount={bike.rear.length}
        frontCount={bike.front.length}
        target={upcoming ? { gear: upcoming.gear, kind: upcoming.kind } : undefined}
      />

      <div class="ride-bottom">
        <HillAhead profile={o?.profile} />
        <div class="ride-actions">
          <button class="btn ride-btn btn-secondary" onClick={() => setSheet(true)}>
            I'm in a different gear
          </button>
          <button class="btn ride-btn ride-end" onClick={onEnd}>
            End ride
          </button>
        </div>
      </div>
      <p class="sr-only" aria-live="assertive">
        {view.lastSaid}
      </p>

      {sheet && (
        <GearSheet
          bike={bike}
          current={view.gear}
          onClose={() => setSheet(false)}
          onPick={(g) => {
            onGear(g);
            setSheet(false);
          }}
        />
      )}
    </main>
  );
}

export function RideReady({ onStart, hillDataReady }: { onStart: () => void; hillDataReady: boolean }) {
  return (
    <main class="screen stack">
      <h1 class="t-title">Free ride</h1>
      <section class="glass card stack">
        <h2 class="t-heading">Before you go</h2>
        <ul class="checklist">
          <li>Phone in the handlebar mount, never in your hand</li>
          <li>One earbud in, so you can still hear traffic</li>
          <li>Tyres pumped (see Me → Tyre check)</li>
        </ul>
        <p class="t-caption" style={{ margin: 0 }}>
          The screen stays on during the ride so GPS keeps working.
          {hillDataReady ? '' : ' Hill data is still loading.'}
        </p>
      </section>
      <button class="btn btn-primary btn-big btn-block" onClick={onStart}>
        Start ride
      </button>
    </main>
  );
}

export function RideDone({ ride, onDone }: { ride: RideRecord; onDone: () => void }) {
  return (
    <main class="screen stack">
      <section class="done-card card stack">
        <h1 class="t-title">Ride saved</h1>
        <dl class="done-stats num">
          <div>
            <dt>Distance</dt>
            <dd>{(ride.distanceM / 1000).toFixed(1)} km</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{formatDuration(ride.durationS)}</dd>
          </div>
          <div>
            <dt>Climbed</dt>
            <dd>{ride.climbM} m</dd>
          </div>
        </dl>
      </section>
      <button class="btn btn-primary btn-big btn-block" onClick={onDone}>
        Done
      </button>
    </main>
  );
}
