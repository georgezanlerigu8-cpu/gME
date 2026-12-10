import type { Fix } from '../core/coach';

export interface GeoLike {
  watchPosition(ok: PositionCallback, err?: PositionErrorCallback | null, opts?: PositionOptions): number;
  clearWatch(id: number): void;
}

export type GpsError = 'denied' | 'unavailable' | 'unsupported';

export function positionToFix(p: GeolocationPosition): Fix {
  const { latitude, longitude, accuracy, speed, heading } = p.coords;
  return {
    t: p.timestamp,
    lat: latitude,
    lon: longitude,
    accuracyM: accuracy,
    speedMps: speed === null || Number.isNaN(speed) || speed < 0 ? null : speed,
    headingDeg: heading === null || Number.isNaN(heading) ? null : heading,
  };
}

/** Start watching GPS. Returns a stop function. */
export function watchGps(
  onFix: (f: Fix) => void,
  onError: (e: GpsError) => void,
  geo: GeoLike | null = typeof navigator !== 'undefined' && navigator.geolocation ? navigator.geolocation : null,
): () => void {
  if (!geo) {
    onError('unsupported');
    return () => {};
  }
  const id = geo.watchPosition(
    (p) => onFix(positionToFix(p)),
    (e) => onError(e.code === 1 ? 'denied' : 'unavailable'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
  );
  return () => geo.clearWatch(id);
}

/** One-off position, e.g. for setting home. */
export function currentPosition(
  geo: GeoLike & { getCurrentPosition(ok: PositionCallback, err?: PositionErrorCallback | null, o?: PositionOptions): void } | null =
    typeof navigator !== 'undefined' && navigator.geolocation ? navigator.geolocation : null,
): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!geo) return reject(new Error('Location is not available on this device.'));
    geo.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => reject(new Error('Could not get your location. Check Location Services is on for Safari.')),
      { enableHighAccuracy: true, timeout: 20000 },
    );
  });
}
