import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ElevationGrid } from '../../core/elevation';
import type { BikeSetup } from '../../core/gears';
import type { RideRecord } from '../../core/appData';
import type { RideView, RouteView } from '../rideSession';
import type { StepKind } from '../../core/directions';
import { NOW_THRESHOLD_M, roundToTen } from '../../core/phrases';
import { rideBanners, rideStatusLine } from '../rideBanners';
import { Banner } from '../components/Banner';
import { RideMap, type RideMapProps } from '../components/RideMap';
import { GearSheet } from '../components/GearSheet';
import { type Gear, leverMoves, leverText, sameGear } from '../../core/gears';
import { hillStrip } from '../../core/hillStrip';
import { LOOKAHEAD_M, type ProfileSample } from '../../core/lookahead';
import { BikeArt, Wheel } from '../components/BikeArt';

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
  grid: ElevationGrid | null;
  batterySaver?: boolean;
  onGear: (g: Gear) => void;
  onEnd: () => void;
  /** For tests: draw something simple instead of the real map. */
  renderMap?: (p: RideMapProps) => JSX.Element;
}

const realMap = (p: RideMapProps) => <RideMap {...p} />;

/** "L2 · R4", with the letters small so the numbers can be big. A lever to move shows its new number in amber: "R 4 → 1". */
function GearReadout({ gear, target, label }: { gear: Gear; target: Gear | null; label: string }) {
  const side = (lever: 'left' | 'right') => {
    const to = target && target[lever] !== gear[lever] ? target[lever] : null;
    return (
      <>
        <span class={`gear-side${lever === 'right' ? ' gear-side-r' : ''}`} aria-hidden="true">
          {lever === 'left' ? 'L' : 'R'}
        </span>
        {/* A new key on each change replays the bounce, so a gear change is felt as well as seen. */}
        <span key={`${lever}${gear[lever]}`} class={`gear-digit${to ? ' from' : ''}`} aria-hidden="true">
          {gear[lever]}
        </span>
        {to !== null && (
          <span class="gear-to" aria-hidden="true">
            <span class="gear-arrow">→</span>
            <span data-testid={`target-${lever}`}>{to}</span>
          </span>
        )}
      </>
    );
  };
  return (
    <p class="gear-readout num" aria-label={label}>
      {side('left')}
      {side('right')}
      <span class="sr-only">{`L${gear.left} · R${gear.right}`}</span>
    </p>
  );
}

/** Bars for each chainring and cog, sized by teeth: the one you're in is blue, the one to change to glows amber. */
function GearBars({ bike, gear, target }: { bike: BikeSetup; gear: Gear; target: Gear | null }) {
  const bar = (which: 'left' | 'right', teeth: number[], scale: number) =>
    teeth.map((t, i) => {
      const n = i + 1;
      const cls = gear[which] === n ? ' on' : target?.[which] === n ? ' target' : '';
      return <span key={n} class={`gear-bar${cls}`} style={{ height: `${Math.round(t * scale)}px` }} />;
    });
  return (
    <div class="gear-bars" aria-hidden="true">
      <div class="gear-bars-set">{bar('left', bike.front, 0.75)}</div>
      <div class="gear-bars-set">{bar('right', bike.rear, 1.1)}</div>
    </div>
  );
}

const STRIP_W = 320;
const STRIP_H = 56;

/** Side view of the next 250 m, coloured by steepness, with you at the left. */
function HillStrip({ profile }: { profile: ProfileSample[] | undefined }) {
  const s = hillStrip(profile ?? [], STRIP_W, STRIP_H);
  return (
    <div class="strip" aria-hidden="true">
      <div class="strip-box">
        {s.shapes.length > 0 ? (
          <svg viewBox={`0 0 ${STRIP_W} ${STRIP_H}`} preserveAspectRatio="none">
            {s.shapes.map((sh, i) => (
              <path key={i} class="strip-shape" d={sh.d} fill={sh.colour} />
            ))}
          </svg>
        ) : (
          <span class="strip-empty">The hill ahead shows here once you're moving</span>
        )}
        {s.shapes.length > 0 && <span class="strip-you" style={{ top: `${(s.riderY / STRIP_H) * 100}%` }} />}
      </div>
      <div class="strip-scale">
        <span>You</span>
        <span>{LOOKAHEAD_M / 2} m</span>
        <span>{LOOKAHEAD_M} m ahead</span>
      </div>
    </div>
  );
}

/** Spinning wheel with GPS rings, while the phone finds where you are. */
function FindingGps() {
  return (
    <div class="finding fade">
      <div class="finding-art" aria-hidden="true">
        <span class="gps-ring" />
        <span class="gps-ring" style={{ animationDelay: '0.6s' }} />
        <span class="gps-ring" style={{ animationDelay: '1.2s' }} />
        <svg class="loader" viewBox="20 130 140 140">
          <Wheel x={90} />
        </svg>
      </div>
      <p class="finding-title">Finding your GPS…</p>
      <p class="finding-text">Keep the phone where it can see the sky</p>
    </div>
  );
}

const TURN_ANGLE: Partial<Record<StepKind, number>> = {
  straight: 0,
  depart: 0,
  slightLeft: -45,
  left: -90,
  sharpLeft: -135,
  slightRight: 45,
  right: 90,
  sharpRight: 135,
};

/** "Now" under 30 m, then to the nearest 10 m, then km. */
export function navDistance(m: number): string {
  if (m < NOW_THRESHOLD_M) return 'Now';
  if (m < 1000) return `${roundToTen(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

/** The next direction on a planned route, at the top of the ride screen. */
function RouteNav({ route }: { route: RouteView }) {
  let big: string | null = null;
  let text: string;
  let angle: number | null = null;
  if (route.arrived) text = `You've arrived at ${route.destination}`;
  else if (route.offRoute) text = 'Off the route. Looking for a new way…';
  else if (route.next) {
    big = route.distanceM === null ? null : navDistance(route.distanceM);
    text = route.next;
    angle = route.nextKind ? (TURN_ANGLE[route.nextKind] ?? null) : null;
  } else text = `Riding to ${route.destination}`;
  return (
    <section class={`ink ride-nav${route.offRoute ? ' off' : ''}`} aria-label="Directions">
      {angle !== null && (
        <svg class="ride-nav-arrow" viewBox="-12 -12 24 24" aria-hidden="true">
          <g transform={`rotate(${angle})`}>
            <path d="M0 9 V-7 M-6 -1 L0 -7 L6 -1" />
          </g>
        </svg>
      )}
      <span class="ride-nav-words">
        {big && <span class="ride-nav-dist num">{big}</span>}
        <span class="ride-nav-text">{text}</span>
      </span>
    </section>
  );
}

export function ActiveRide({ view, bike, grid, batterySaver = false, onGear, onEnd, renderMap = realMap }: ActiveProps) {
  const [sheet, setSheet] = useState(false);
  const card = useRef<HTMLElement>(null);
  const [cardHeight, setCardHeight] = useState(320);
  useEffect(() => {
    const measure = () => card.current && setCardHeight(card.current.offsetHeight);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const banners = rideBanners(view);
  const o = view.output;
  const speed = o?.speedKmh ?? 0;
  const upcoming = o?.upcoming;
  const changeTo = upcoming && !sameGear(upcoming.gear, view.gear) ? upcoming.gear : null;
  const line = rideStatusLine(view);
  const moves = changeTo ? leverText(leverMoves(view.gear, changeTo)) : '';
  // "Hill in 60 m: change right to 1"; "Change now: right to 1".
  const status = line + (moves ? (line === 'Change now' ? `: ${moves}` : `: change ${moves}`) : '');
  const tone = line === 'Change now' ? 'change-now' : o?.status === 'ok' && upcoming ? upcoming.kind : 'steady';
  const finding = o === null && view.gpsError === null;
  return (
    <main class="ride theme-dark">
      {renderMap({ grid, point: o?.point, bearingDeg: o?.bearingDeg, profile: o?.profile, batterySaver, cardHeight })}

      <div class="ride-top">
        {banners.map((b) => (
          <Banner key={b}>{b}</Banner>
        ))}
        <div class="ride-stats">
          <div class="ink ride-pill">
            <span class="ride-speed num">{speed < 1 ? '0' : speed.toFixed(0)}</span>
            <span class="ride-unit">km/h</span>
          </div>
          <div class="ink ride-pill ride-side num">
            <span>{formatDuration(view.elapsedS)}</span>
            <span>{(view.distanceM / 1000).toFixed(1)} km</span>
          </div>
        </div>
        {view.route && <RouteNav route={view.route} />}
      </div>
      {finding && <FindingGps />}

      <section class="ride-card ink" ref={card} aria-label="Gear">
        <p class={`ride-status ${tone}`} aria-live="polite">
          {status}
        </p>
        <div class="ride-gear-row">
          <GearReadout gear={view.gear} target={changeTo} label={`Current gear left ${view.gear.left}, right ${view.gear.right}`} />
          <GearBars bike={bike} gear={view.gear} target={changeTo} />
        </div>
        <HillStrip profile={o?.profile} />
        <div class="ride-actions">
          <button class="btn ride-btn ride-other" onClick={() => setSheet(true)}>
            I'm in a different gear
          </button>
          <button class="btn ride-btn ride-end" onClick={onEnd}>
            End ride
          </button>
        </div>
        <p class="ride-credits">© OpenStreetMap contributors. Contains OS data © Crown copyright and database right</p>
      </section>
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

const CONFETTI_COLOURS = ['#2F7FE0', '#B8BDC3', '#FFB547', '#7FB6F5'];

/** Little cogs that burst out when a ride is saved. */
function CogConfetti() {
  return (
    <div class="confetti" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 + 0.3;
        const r = 120 + (i % 3) * 40;
        const size = 18 + (i % 4) * 6;
        return (
          <svg
            key={i}
            class="cogbit"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            style={{
              '--dx': `${Math.round(Math.cos(a) * r)}px`,
              '--dy': `${Math.round(Math.sin(a) * r - 40)}px`,
              '--rot': `${i % 2 ? 300 : -260}deg`,
              animationDelay: `${(i % 5) * 40}ms`,
            }}
          >
            <circle cx="12" cy="12" r="8" fill="none" stroke={CONFETTI_COLOURS[i % 4]} stroke-width="5" stroke-dasharray="3 2.3" />
          </svg>
        );
      })}
    </div>
  );
}

export function RideDone({ ride, onDone }: { ride: RideRecord; onDone: () => void }) {
  return (
    <main class="screen done">
      <div class="contours done-contours" aria-hidden="true" />
      <CogConfetti />
      <p class="done-kicker">Nice riding</p>
      <h1 class="t-title done-title rise">Ride saved</h1>
      <div class="wheelie">
        <BikeArt />
      </div>
      <dl class="glass done-stats rise" style={{ animationDelay: '0.5s' }}>
        <div>
          <dt>Time</dt>
          <dd class="num">{formatDuration(ride.durationS)}</dd>
        </div>
        <div>
          <dt>Kilometres</dt>
          <dd class="num">{(ride.distanceM / 1000).toFixed(1)}</dd>
        </div>
        <div>
          <dt>Climbed</dt>
          <dd class="num">{ride.climbM} m</dd>
        </div>
      </dl>
      <button class="btn btn-primary btn-big btn-block press" onClick={onDone}>
        Back to home
      </button>
    </main>
  );
}
