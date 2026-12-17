import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AppData } from '../../core/appData';
import type { ElevationGrid } from '../../core/elevation';
import { type GridPoint, inLincoln, toBNG } from '../../core/geo';
import { gearLabel } from '../../core/gears';
import { hillStrip } from '../../core/hillStrip';
import { easiestReasons, type Planner, type PlanOptions, type RouteOption, routeSummary } from '../../core/planner';
import type { Route } from '../../core/routing';
import type { SearchItem } from '../../core/search';
import { PlanMap, type PlanMapProps } from '../components/PlanMap';

export interface PlanProps {
  data: AppData;
  grid: ElevationGrid | null;
  onStart: (option: RouteOption, destination: string) => void;
  onClose: () => void;
  loadPlanner: () => Promise<Planner>;
  /** Where you are now, on the grid. */
  locate: () => Promise<GridPoint>;
  /** For tests: something simple instead of the real map. */
  renderMap?: (p: PlanMapProps) => JSX.Element;
}

const KIND_LABEL: Record<SearchItem['kind'], string> = {
  home: 'Home',
  landmark: 'Landmark',
  park: 'Park',
  school: 'School',
  shop: 'Shop',
  food: 'Food and drink',
  station: 'Station',
  sport: 'Sport',
  health: 'Health',
  community: 'Community',
  area: 'Area',
  street: 'Street',
};

const realMap = (p: PlanMapProps) => <PlanMap {...p} />;

const PROFILE_W = 320;
const PROFILE_H = 64;

function RouteProfile({ option }: { option: RouteOption }) {
  const { profile, route } = option;
  if (!profile || profile.length < 2) return null;
  const s = hillStrip(profile, PROFILE_W, PROFILE_H, profile[profile.length - 1]!.d);
  return (
    <figure class="plan-profile">
      <figcaption class="t-caption">Hills on the way</figcaption>
      <div class="strip-box">
        <svg viewBox={`0 0 ${PROFILE_W} ${PROFILE_H}`} preserveAspectRatio="none" aria-hidden="true">
          {s.shapes.map((sh, i) => (
            <path key={i} d={sh.d} fill={sh.colour} />
          ))}
        </svg>
      </div>
      <div class="strip-scale">
        <span>Start</span>
        <span>{(route.lengthM / 1000).toFixed(1)} km</span>
      </div>
    </figure>
  );
}

/** "0.4 km on main roads", or nothing for under 100 m. */
const busyNote = (r: Route) => (r.busyM >= 100 ? `${(r.busyM / 1000).toFixed(1)} km on main roads` : null);

const sentence = (parts: string[]) => {
  if (parts.length === 0) return '';
  const s = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return s[0]!.toUpperCase() + s.slice(1);
};

function easiestBlurb(easy: Route, fast: Route): string {
  return sentence(easiestReasons(easy, fast)) || 'Quieter roads and cycle paths';
}

function fastestBlurb(fast: Route, easy: Route): string {
  return Math.round(fast.steepestPct) > Math.round(easy.steepestPct) ? 'Quickest, but steeper' : 'Quickest way';
}

function RouteCard({ title, blurb, option, on, onPick }: { title: string; blurb: string; option: RouteOption; on: boolean; onPick: () => void }) {
  const s = routeSummary(option.route);
  const busy = busyNote(option.route);
  return (
    <button class={`glass route-card press${on ? ' on' : ''}`} aria-pressed={on} onClick={onPick}>
      <span class="route-title">{title}</span>
      <span class="route-time num">
        {s.minutes}
        <small> min</small>
      </span>
      <span class="route-facts">
        {s.km} km · {s.climbM} m up
      </span>
      <span class="route-facts">Steepest {s.steepestPct}%</span>
      <span class="route-blurb">{blurb}</span>
      {busy && <span class="route-blurb">{busy}</span>}
    </button>
  );
}

type Where = { state: 'idle' } | { state: 'finding' } | { state: 'failed'; message: string } | { state: 'found'; at: GridPoint };

/** Plan mode: pick where to go, compare the Fastest and Easiest ways, then ride it. */
export function Plan({ data, grid, onStart, onClose, loadPlanner, locate, renderMap = realMap }: PlanProps) {
  const [planner, setPlanner] = useState<Planner | 'loading' | 'failed'>('loading');
  const [query, setQuery] = useState('');
  const [dest, setDest] = useState<SearchItem | null>(null);
  const [from, setFrom] = useState<Where>({ state: 'idle' });
  const [pick, setPick] = useState<'easiest' | 'fastest'>('easiest');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    loadPlanner().then(
      (p) => alive && setPlanner(p),
      () => alive && setPlanner('failed'),
    );
    return () => {
      alive = false;
    };
  }, []);

  const home = data.home ? toBNG(data.home.lat, data.home.lon) : null;
  const results = typeof planner === 'object' && query.trim() ? planner.search(query) : [];
  const homeItem: SearchItem | null = home ? { name: 'Home', kind: 'home', at: home } : null;

  const findMe = () => {
    setFrom({ state: 'finding' });
    locate().then(
      (at) =>
        setFrom(
          inLincoln(at)
            ? { state: 'found', at }
            : { state: 'failed', message: "You're outside the Lincoln map, so the route can't start from here." },
        ),
      () => setFrom({ state: 'failed', message: "Couldn't find where you are. Check Location Services is on for Safari." }),
    );
  };

  const choose = (item: SearchItem) => {
    setDest(item);
    setPick('easiest');
    findMe();
  };

  const plan: PlanOptions | null | undefined = useMemo(() => {
    if (typeof planner !== 'object' || !dest || from.state !== 'found') return undefined;
    return planner.plan(from.at, dest.at, dest.name);
  }, [planner, dest, from]);

  const header = (
    <div class="row plan-head">
      <button class="glass round-btn press" aria-label="Back" onClick={dest ? () => setDest(null) : onClose}>
        ‹
      </button>
      <h1 class="t-heading grow">{dest ? `To ${dest.name}` : 'Plan a ride'}</h1>
    </div>
  );

  if (!dest) {
    return (
      <main class="screen stack plan">
        {header}
        <label class="plan-label" for="plan-q">
          Where to?
        </label>
        <input
          ref={input}
          id="plan-q"
          class="plan-input"
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder="A place or street in Lincoln"
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        />
        {planner === 'loading' && <p class="t-caption">Getting Lincoln's map ready…</p>}
        {planner === 'failed' && <p class="plan-note">The map files didn't load. Open the app once with internet so it can save them.</p>}
        <ul class="plan-results" aria-label="Places">
          {(query.trim() ? results : homeItem ? [homeItem] : []).map((item) => (
            <li key={`${item.name}-${item.at.e}-${item.at.n}`}>
              <button class="plan-result press" onClick={() => choose(item)}>
                <span class="plan-result-name">{item.name}</span>
                <span class="plan-result-kind">{KIND_LABEL[item.kind]}</span>
              </button>
            </li>
          ))}
        </ul>
        {typeof planner === 'object' && query.trim() !== '' && results.length === 0 && (
          <p class="plan-note">Nothing in Lincoln matches “{query.trim()}”. Try a street name or a landmark nearby.</p>
        )}
        {!query.trim() && <p class="t-caption">Try “Cathedral”, “Boultham Park” or a street name.</p>}
      </main>
    );
  }

  if (from.state === 'finding' || from.state === 'idle') {
    return (
      <main class="screen stack plan">
        {header}
        <p class="plan-note" role="status">
          Finding where you are…
        </p>
      </main>
    );
  }

  if (from.state === 'failed') {
    return (
      <main class="screen stack plan">
        {header}
        <p class="plan-note" role="alert">
          {from.message}
        </p>
        {home && inLincoln(home) && (
          <button class="btn btn-primary" onClick={() => setFrom({ state: 'found', at: home })}>
            Start from home instead
          </button>
        )}
        <button class="btn btn-secondary" onClick={findMe}>
          Try again
        </button>
      </main>
    );
  }

  if (!plan) {
    return (
      <main class="screen stack plan">
        {header}
        <p class="plan-note" role="alert">
          Couldn't find a way to ride there on roads and paths where cycling is allowed. Try somewhere nearby.
        </p>
      </main>
    );
  }

  const chosen = plan.same ? plan.fastest : plan[pick];
  const other = plan.same ? null : plan[pick === 'easiest' ? 'fastest' : 'easiest'];
  return (
    <main class="screen stack plan">
      {header}
      {renderMap({ grid, chosen: chosen.profile ?? chosen.route.points, other: other?.route.points ?? null })}
      {plan.same ? (
        <div class="route-cards one">
          <RouteCard title="Your route" blurb="This is both the fastest and the easiest way." option={plan.fastest} on onPick={() => {}} />
        </div>
      ) : (
        <div class="route-cards">
          <RouteCard
            title="Easiest"
            blurb={easiestBlurb(plan.easiest.route, plan.fastest.route)}
            option={plan.easiest}
            on={pick === 'easiest'}
            onPick={() => setPick('easiest')}
          />
          <RouteCard
            title="Fastest"
            blurb={fastestBlurb(plan.fastest.route, plan.easiest.route)}
            option={plan.fastest} on={pick === 'fastest'} onPick={() => setPick('fastest')} />
        </div>
      )}
      <RouteProfile option={chosen} />
      <p class="plan-gear">{`Start in ${gearLabel(chosen.startGear)}`}</p>
      <details class="plan-steps">
        <summary>Turn-by-turn ({chosen.steps.length} steps)</summary>
        <ol>
          {chosen.steps.map((s, i) => (
            <li key={i}>
              <span class="plan-step">
                <span>{s.text}</span>
                <span class="num plan-step-at">{s.atM < 1000 ? `${s.atM} m` : `${(s.atM / 1000).toFixed(1)} km`}</span>
              </span>
            </li>
          ))}
        </ol>
      </details>
      <button class="btn btn-primary plan-go" onClick={() => onStart(chosen, dest.name)}>
        Start this ride
      </button>
      <p class="ride-credits">© OpenStreetMap contributors. Contains OS data © Crown copyright and database right</p>
    </main>
  );
}
