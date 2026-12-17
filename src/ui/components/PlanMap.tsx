import { useEffect, useRef, useState } from 'preact/hooks';
import type { ElevationGrid } from '../../core/elevation';
import type { GridPoint } from '../../core/geo';
import type { ProfileSample } from '../../core/lookahead';
import type { Roads } from '../../core/roadData';
import { prefersReducedMotion } from '../../design/spring';
import { loadRoads } from '../../platform/roadsData';
import type { PlanMapHandle, RideMapOptions } from '../map/mapEngine';

export interface PlanMapProps {
  grid: ElevationGrid | null;
  chosen: ProfileSample[] | GridPoint[];
  other: GridPoint[] | null;
}

const defaultEngine = () => import('../map/mapEngine').then((m) => m.createPlanMap);

/** The two planned routes on a flat map: the chosen one coloured by steepness, the other dashed. */
export function PlanMap({
  grid,
  chosen,
  other,
  loadEngine = defaultEngine,
  loadRoadData = loadRoads,
}: PlanMapProps & {
  loadEngine?: () => Promise<(el: HTMLElement, o: RideMapOptions) => PlanMapHandle>;
  loadRoadData?: () => Promise<Roads>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<PlanMapHandle | null>(null);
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
  }, []);

  useEffect(() => {
    if (state === 'ready') handle.current?.show({ chosen, other, reducedMotion: prefersReducedMotion() });
  }, [state, chosen, other]);

  return (
    <div class="plan-map" role="img" aria-label="Map of the route, coloured by steepness">
      <div ref={box} class="plan-map-canvas" />
      {state === 'loading' && <p class="ride-map-note">Loading map…</p>}
      {state === 'failed' && <p class="ride-map-note">Map unavailable. The route still works.</p>}
    </div>
  );
}
