import { Map as MlMap, addProtocol, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { ElevationGrid } from '../../core/elevation';
import { DEM_TILE_SIZE, demTile } from '../../core/demTiles';
import { type GridPoint, fromBNG } from '../../core/geo';
import type { ProfileSample } from '../../core/lookahead';
import { aheadGeoJSON, roadsGeoJSON, trueBearing } from '../../core/mapFeatures';
import type { Roads } from '../../core/roadData';
import { RIDE_MAP_SOURCES, rideMapStyle } from './mapStyle';

/**
 * The 3D ride map. Loaded only when a ride starts, so the rest of the app stays small.
 * Everything it draws comes from files shipped with the app: no map server, no tracking.
 */

export interface RideMapView {
  point: GridPoint;
  /** Direction of travel on the grid, degrees. Missing until you start moving. */
  bearingDeg?: number;
  profile?: ProfileSample[];
  /** Jump instead of glide (Reduce Motion is on). */
  reducedMotion: boolean;
  /** Flat map and fewer redraws, to save battery. */
  batterySaver: boolean;
  /** Space taken by the gear card, so the rider dot sits above it. */
  padding: { top: number; bottom: number };
}

export interface RideMapHandle {
  show(v: RideMapView): void;
  resize(): void;
  destroy(): void;
}

export interface RideMapOptions {
  grid: ElevationGrid | null;
  roads: Roads;
  onError: (message: string) => void;
}

const CATHEDRAL: GridPoint = { e: 497807, n: 371807 };
const PITCH_3D = 60;
const ZOOM = 16.6;
const SAVER_GAP_MS = 2000;

let demGrid: ElevationGrid | null = null;
let protocolReady = false;

function registerDemProtocol(): void {
  if (protocolReady) return;
  protocolReady = true;
  setWorkerUrl(workerUrl);
  addProtocol('lrdem', async (params) => {
    const m = /^lrdem:\/\/(\d+)\/(\d+)\/(\d+)/.exec(params.url);
    if (!m || !demGrid) throw new Error('No hill data for this tile');
    const px = demTile(demGrid, Number(m[1]), Number(m[2]), Number(m[3]));
    const bitmap = await createImageBitmap(new ImageData(px, DEM_TILE_SIZE, DEM_TILE_SIZE));
    return { data: bitmap };
  });
}

const lonLat = (p: GridPoint): [number, number] => {
  const { lon, lat } = fromBNG(p);
  return [lon, lat];
};

export function createRideMap(container: HTMLElement, opts: RideMapOptions): RideMapHandle {
  demGrid = opts.grid;
  registerDemProtocol();
  const style = rideMapStyle();
  if (!opts.grid) delete style.terrain;

  const map = new MlMap({
    container,
    style,
    center: lonLat(CATHEDRAL),
    zoom: ZOOM,
    pitch: PITCH_3D,
    interactive: false,
    attributionControl: false,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    fadeDuration: 0,
    maxPitch: 70,
  });
  map.on('error', (e) => opts.onError(e.error?.message ?? 'Map problem'));

  let loaded = false;
  let pending: RideMapView | null = null;
  let saver = false;
  let lastMoveAt = -Infinity;

  const source = (id: string) => map.getSource(id) as GeoJSONSource | undefined;

  const apply = (v: RideMapView) => {
    if (v.batterySaver !== saver) {
      saver = v.batterySaver;
      map.setTerrain(saver || !opts.grid ? null : { source: RIDE_MAP_SOURCES.dem, exaggeration: style.terrain?.exaggeration ?? 2.5 });
    }
    source(RIDE_MAP_SOURCES.rider)?.setData({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: lonLat(v.point) } }],
    });
    const ahead = v.profile?.length ? aheadGeoJSON(v.profile) : { type: 'FeatureCollection' as const, features: [] };
    source(RIDE_MAP_SOURCES.ahead)?.setData(ahead);
    const bearing = v.bearingDeg !== undefined ? trueBearing(v.point, v.bearingDeg) : map.getBearing();
    map.easeTo({
      center: lonLat(v.point),
      bearing,
      pitch: saver ? 0 : PITCH_3D,
      zoom: ZOOM,
      padding: { top: v.padding.top, bottom: v.padding.bottom, left: 0, right: 0 },
      duration: v.reducedMotion || saver ? 0 : 900,
      easing: (t) => t,
      essential: true,
    });
  };

  map.on('load', () => {
    const shapes = roadsGeoJSON(opts.roads);
    source(RIDE_MAP_SOURCES.roads)?.setData(shapes.roads);
    source(RIDE_MAP_SOURCES.areas)?.setData(shapes.areas);
    source(RIDE_MAP_SOURCES.rivers)?.setData(shapes.rivers);
    loaded = true;
    if (pending) apply(pending);
    pending = null;
  });

  return {
    show(v) {
      if (!loaded) {
        pending = v;
        return;
      }
      // Battery saver: move the map at most every 2 s (GPS sends about one reading a second).
      const now = performance.now();
      if (v.batterySaver && v.batterySaver === saver && now - lastMoveAt < SAVER_GAP_MS) return;
      lastMoveAt = now;
      apply(v);
    },
    resize() {
      map.resize();
    },
    destroy() {
      map.remove();
    },
  };
}
