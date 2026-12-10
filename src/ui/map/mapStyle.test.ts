import { describe, it, expect } from 'vitest';
import { rideMapStyle, RIDE_MAP_SOURCES } from './mapStyle';

describe('ride map style', () => {
  const style = rideMapStyle();

  it('never points at anything outside the app (no map companies, no tracking)', () => {
    const json = JSON.stringify(style);
    expect(json).not.toMatch(/https?:/);
    expect(style.glyphs).toBeUndefined();
    expect(style.sprite).toBeUndefined();
  });

  it('draws water and parks under the roads, and the hill-ahead line and rider on top', () => {
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf('water')).toBeLessThan(ids.indexOf('roads'));
    expect(ids.indexOf('roads')).toBeLessThan(ids.indexOf('ahead'));
    expect(ids[ids.length - 1]).toBe('rider');
  });

  it('uses 3D hills from the on-phone height tiles, 2.5× taller so Lincoln’s gentle slopes show', () => {
    expect(style.terrain).toEqual({ source: RIDE_MAP_SOURCES.dem, exaggeration: 2.5 });
    expect(style.sources[RIDE_MAP_SOURCES.dem]).toMatchObject({ type: 'raster-dem', encoding: 'mapbox', tiles: ['lrdem://{z}/{x}/{y}'] });
  });

  it('shades hills from its own copy of the height tiles, as MapLibre asks', () => {
    const shade = style.layers.find((l) => l.id === 'hillshade');
    expect(shade && 'source' in shade ? shade.source : null).toBe(RIDE_MAP_SOURCES.shade);
    expect(style.sources[RIDE_MAP_SOURCES.shade]).toEqual(style.sources[RIDE_MAP_SOURCES.dem]);
  });

  it('colours the hill-ahead line from each piece’s own colour', () => {
    const ahead = style.layers.find((l) => l.id === 'ahead');
    expect(JSON.stringify(ahead)).toContain('"colour"');
  });
});
