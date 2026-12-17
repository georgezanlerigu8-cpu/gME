import { useEffect, useRef, useState } from 'preact/hooks';
import { type AppData, type RideRecord, defaultAppData } from '../core/appData';
import type { ElevationGrid } from '../core/elevation';
import type { Gear } from '../core/gears';
import { BEGINNER_SPEEDS_KMH } from '../core/slope';
import { loadData, saveData } from '../platform/storage';
import { loadElevation } from '../platform/elevationData';
import { loadRoads } from '../platform/roadsData';
import { type RoadIndex, indexRoads } from '../core/roadFollow';
import { Speaker } from '../platform/speech';
import { ScreenKeeper } from '../platform/wakeLock';
import { watchGps } from '../platform/gps';
import { RideSession, type RidePlan, type RideView } from './rideSession';
import { HomeIcon, RideIcon, RidesIcon, SpotsIcon, MeIcon } from '../design/icons';
import { Home } from './screens/Home';
import { ActiveRide, RideDone, RideReady } from './screens/Ride';
import { ComingSoon } from './screens/ComingSoon';
import { Me } from './screens/Me';
import { Plan } from './screens/Plan';
import { makePlanner, type Planner, type RouteOption } from '../core/planner';
import { loadPlaces } from '../platform/placesData';
import { currentPosition } from '../platform/gps';
import { toBNG, type GridPoint } from '../core/geo';
import { browserUpdater } from '../platform/appUpdate';

type Tab = 'home' | 'ride' | 'rides' | 'spots' | 'me';

const TABS: { id: Tab; label: string; Icon: typeof HomeIcon }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'ride', label: 'Ride', Icon: RideIcon },
  { id: 'rides', label: 'Rides', Icon: RidesIcon },
  { id: 'spots', label: 'Spots', Icon: SpotsIcon },
  { id: 'me', label: 'Me', Icon: MeIcon },
];

export function App() {
  const [tab, setTabState] = useState<Tab>('home');
  // Which way the new screen slides in: from the right when moving right along the tab bar.
  const [slide, setSlide] = useState('');
  const setTab = (next: Tab) => {
    const from = TABS.findIndex((t) => t.id === tab);
    const to = TABS.findIndex((t) => t.id === next);
    if (to !== from) setSlide(to > from ? 'slide-from-right' : 'slide-from-left');
    setTabState(next);
  };
  const [data, setData] = useState<AppData>(defaultAppData);
  const [grid, setGrid] = useState<ElevationGrid | null>(null);
  const [view, setView] = useState<RideView | null>(null);
  const [finished, setFinished] = useState<RideRecord | null>(null);
  // The route planner is open over the Home screen.
  const [planning, setPlanning] = useState(false);
  // The planner in use, kept for finding a new way mid-ride.
  const planner = useRef<Planner | null>(null);
  const session = useRef<RideSession | null>(null);
  // Lincoln's roads, ready for snapping to the road. Without them the coach looks straight ahead.
  const roads = useRef<RoadIndex | null>(null);

  useEffect(() => {
    void loadData().then(setData);
    loadElevation().then(setGrid, () => setGrid(null));
    loadRoads().then(
      (r) => (roads.current = indexRoads(r)),
      () => (roads.current = null),
    );
  }, []);

  // Switch to a newly published version, but never mid-ride, mid-plan or on the ride-saved screen.
  const safeToReload = useRef(true);
  safeToReload.current = session.current === null && view === null && finished === null && !planning;
  const updater = useRef(browserUpdater());
  useEffect(() => updater.current.start(() => safeToReload.current), []);
  useEffect(() => updater.current.applyIfSafe(), [view, finished, planning]);

  const update = (d: AppData) => {
    setData(d);
    void saveData(d);
  };

  // Runs inside the tap handler so iOS lets the app speak.
  const startRide = (plan: RidePlan | null = null) => {
    const s = new RideSession(
      { speaker: new Speaker(), keeper: new ScreenKeeper(), watch: (f, e) => watchGps(f, e), now: () => Date.now() },
      grid,
      data.bike,
      BEGINNER_SPEEDS_KMH,
      roads.current,
      plan,
    );
    s.onChange = setView;
    session.current = s;
    setFinished(null);
    setTab('ride');
    s.start();
    setView(s.view);
  };

  const endRide = () => {
    const s = session.current;
    if (!s) return;
    const ride = s.finish();
    session.current = null;
    setView(null);
    // Ignore accidental taps: rides under 30 s aren't saved.
    if (ride.durationS >= 30) {
      update({ ...data, rides: [...data.rides, ride] });
      setFinished(ride);
    }
  };

  const loadPlanner = async () => {
    const [r, places] = await Promise.all([loadRoads(), loadPlaces()]);
    const home = data.home ? toBNG(data.home.lat, data.home.lon) : null;
    const p = makePlanner(r, places, grid, data.bike, home);
    planner.current = p;
    return p;
  };
  const locate = async () => {
    const p = await currentPosition();
    return toBNG(p.lat, p.lon);
  };
  const startPlanned = (option: RouteOption, destination: string) => {
    const to = option.route.points[option.route.points.length - 1]!;
    const which = option.route.mode === 'fastest' ? 'fastest' : 'easiest';
    // Off the route: plan again from where you are, the same kind of route (Fastest or Easiest).
    const replan = (from: GridPoint) => planner.current?.plan(from, to, destination)?.[which] ?? null;
    setPlanning(false);
    startRide({ option, destination, replan });
  };

  const riding = view !== null;

  const tabIndex = TABS.findIndex((t) => t.id === tab);

  return (
    <>
      <div key={tab} class={riding ? '' : slide}>
      {tab === 'home' &&
        (planning ? (
          <Plan
            data={data}
            grid={grid}
            onStart={startPlanned}
            onClose={() => setPlanning(false)}
            loadPlanner={loadPlanner}
            locate={locate}
          />
        ) : (
          <Home
            data={data}
            now={new Date()}
            onStartRide={() => startRide()}
            onOpenMe={() => setTab('me')}
            onPlan={() => setPlanning(true)}
            onChange={update}
          />
        ))}
      {tab === 'ride' &&
        (riding ? (
          <ActiveRide
            view={view}
            bike={data.bike}
            grid={grid}
            batterySaver={data.settings.batterySaver}
            onGear={(g: Gear) => session.current?.setGear(g)}
            onEnd={endRide}
          />
        ) : finished ? (
          <RideDone ride={finished} onDone={() => { setFinished(null); setTab('home'); }} />
        ) : (
          <RideReady onStart={() => startRide()} hillDataReady={grid !== null} />
        ))}
      {tab === 'rides' && (
        <ComingSoon
          title="Rides"
          body="A ladder of Lincoln rides from your home, easiest first. Finish one comfortably to unlock the next."
        />
      )}
      {tab === 'spots' && (
        <ComingSoon
          title="Spots"
          body="The nicest places to cycle in Lincoln, like the Water Rail Way and the Fossdyke towpath, with what each is like to ride."
        />
      )}
      {tab === 'me' && <Me data={data} onChange={update} />}
      </div>

      {!riding && !(planning && tab === 'home') && (
        <nav class="tabbar glass" aria-label="Main" style={{ '--tab': tabIndex }}>
          <span class="tab-pill gloss" aria-hidden="true" />
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} class="tab press" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              <Icon filled={tab === id} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
