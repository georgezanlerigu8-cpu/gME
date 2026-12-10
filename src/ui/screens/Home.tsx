import { greeting } from '../../core/greeting';
import { summariseWeek } from '../../core/rideStats';
import { tyrePressurePsi } from '../../core/tyre';
import type { AppData } from '../../core/appData';
import { WeeklyRings } from '../components/WeeklyRings';

interface Props {
  data: AppData;
  now: Date;
  onStartRide: () => void;
  onOpenMe: () => void;
}

export function Home({ data, now, onStartRide, onOpenMe }: Props) {
  const week = summariseWeek(data.rides, now);
  const { riderKg, tyreMinPsi, tyreMaxPsi } = data.profile;
  const psi =
    riderKg === null ? null : tyrePressurePsi({ riderKg, minPsi: tyreMinPsi, maxPsi: tyreMaxPsi, wet: false });
  return (
    <main class="home">
      <header class="hero">
        <p class="hero-place">Lincoln</p>
        <h1 class="t-title">{greeting(now.getHours())}</h1>
      </header>
      <div class="screen home-body stack">
        <button class="btn btn-primary btn-big btn-block" onClick={onStartRide}>
          Start Free Ride
        </button>
        <button class="btn btn-secondary btn-block" disabled aria-describedby="plan-note">
          Plan a ride
        </button>
        <p id="plan-note" class="t-caption home-note">
          Route planning arrives in a later update.
        </p>
        <WeeklyRings week={week} />
        <button class="glass card tyre-row" onClick={onOpenMe}>
          <span class="grow">
            <span class="t-heading">Tyres</span>
            <span class="t-secondary tyre-row-text">
              {psi === null ? 'Add your weight to get a pressure' : `Pump to ${psi} PSI before you go`}
            </span>
          </span>
          <svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">
            <path d="m11 7 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </main>
  );
}
