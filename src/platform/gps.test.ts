import { describe, it, expect, vi } from 'vitest';
import { positionToFix, watchGps } from './gps';

const pos = (over: Partial<GeolocationCoordinates> = {}) =>
  ({
    timestamp: 1000,
    coords: { latitude: 53.23, longitude: -0.54, accuracy: 5, speed: 4, heading: 90, altitude: null, altitudeAccuracy: null, ...over },
  }) as unknown as GeolocationPosition;

describe('positionToFix', () => {
  it('copies the reading', () => {
    expect(positionToFix(pos())).toEqual({ t: 1000, lat: 53.23, lon: -0.54, accuracyM: 5, speedMps: 4, headingDeg: 90 });
  });
  it('turns missing or NaN speed and heading into null', () => {
    const f = positionToFix(pos({ speed: null, heading: Number.NaN }));
    expect(f.speedMps).toBeNull();
    expect(f.headingDeg).toBeNull();
  });
});

describe('watchGps', () => {
  it('reports unsupported with no geolocation', () => {
    const err = vi.fn();
    watchGps(vi.fn(), err, null);
    expect(err).toHaveBeenCalledWith('unsupported');
  });

  it('passes fixes through and stops watching', () => {
    const clearWatch = vi.fn();
    const geo = {
      watchPosition: (ok: PositionCallback) => {
        ok(pos());
        return 7;
      },
      clearWatch,
    };
    const onFix = vi.fn();
    const stop = watchGps(onFix, vi.fn(), geo);
    expect(onFix).toHaveBeenCalledOnce();
    stop();
    expect(clearWatch).toHaveBeenCalledWith(7);
  });

  it('reports permission denied', () => {
    const err = vi.fn();
    watchGps(vi.fn(), err, {
      watchPosition: (_ok, bad) => {
        bad?.({ code: 1 } as GeolocationPositionError);
        return 1;
      },
      clearWatch: vi.fn(),
    });
    expect(err).toHaveBeenCalledWith('denied');
  });
});
