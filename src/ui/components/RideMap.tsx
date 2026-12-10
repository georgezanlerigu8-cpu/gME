import { useEffect, useRef, useState } from 'preact/hooks';
import type { ElevationGrid } from '../../core/elevation';
import type { GridPoint } from '../../core/geo';
import type { ProfileSample } from '../../core/lookahead';
import type { Roads } from '../../core/roadData';
import { prefersReducedMotion } from '../../design/spring';
import { loadRoads } from '../../platform/roadsData';
import type { RideMapHandle, RideMapOptions } from '../map/mapEngine';

type CreateMap = (el: HTMLElement, opts: RideMapOptions) => RideMapHandle;

export interface RideMapProps {
  grid: ElevationGrid | null;
  point?: GridPoint;
  bearingDeg?: number;
  profile?: ProfileSample[];
  batterySaver: boolean;
  /** Height of the gear card over the bottom of the map, in pixels. */
  cardHeight: number;
  /** For tests: swap the map library and road file for fakes. */
  loadEngine?: () => Promise<CreateMap>;
  loadRoadData?: () => Promise<Roads>;
}

const defaultEngine = () => import('../map/mapEngine').then((m) => m.createRideMap);

/** Puts the rider about a third of the way up the space above the card, so you see more road ahead. */
export function riderPadding(height: number, cardHeight: number): { top: number; bottom: number } {
  const free = Math.max(0, height - cardHeight);
  const riderFromTop = free - Math.min(120, free * 0.25);
  return { top: Math.max(0, 2 * riderFromTop - free), bottom: cardHeight };
}

export function RideMap({ grid, point, bearingDeg, profile, batterySaver, cardHeight, loadEngine = defaultEngine, loadRoadData = loadRoads }: RideMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<RideMapHandle | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let alive = true;
    Promise.all([loadEngine(), loadRoadData()])
      .then(([create, roads]) => {
        if (!alive || !box.current) return;
        handle.current = create(box.current, { grid, roads, onError: () => setState('failed') });
        setState('ready');
      })
      .catch(() => alive && setState('failed'));
    const onResize = () => handle.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      alive = false;
      window.removeEventListener('resize', onResize);
      handle.current?.destroy();
      handle.current = null;
    };
    // The map is made once per ride; later changes go through show().
  }, []);

  useEffect(() => {
    if (state !== 'ready' || !point || !handle.current) return;
    const h = box.current?.clientHeight ?? window.innerHeight;
    handle.current.show({
      point,
      bearingDeg,
      profile,
      reducedMotion: prefersReducedMotion(),
      batterySaver,
      padding: riderPadding(h, cardHeight),
    });
  }, [state, point?.e, point?.n, bearingDeg, profile, batterySaver, cardHeight]);

  return (
    <div class="ride-map" role="img" aria-label="Map of the road ahead, coloured by steepness">
      <div ref={box} class="ride-map-canvas" />
      {state === 'loading' && <p class="ride-map-note">Loading map…</p>}
      {state === 'failed' && <p class="ride-map-note">Map unavailable. Gear tips still work.</p>}
      {state === 'ready' && !point && <p class="ride-map-note">Waiting for GPS…</p>}
    </div>
  );
}
