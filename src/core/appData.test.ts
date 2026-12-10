import { describe, it, expect } from 'vitest';
import { defaultAppData, exportJson, importJson } from './appData';

describe('export / import', () => {
  it('exports with schemaVersion 1', () => {
    expect(JSON.parse(exportJson(defaultAppData())).schemaVersion).toBe(1);
  });

  it('round-trips the same data', () => {
    const d = defaultAppData();
    d.profile.riderKg = 80;
    d.home = { lat: 53.23, lon: -0.54 };
    d.rides.push({ id: 'a', startedAt: '2026-12-10T08:00:00Z', durationS: 900, distanceM: 4000, climbM: 60 });
    expect(importJson(exportJson(d))).toEqual(d);
  });

  it('rejects a different schema version', () => {
    const d = { ...defaultAppData(), schemaVersion: 2 };
    expect(() => importJson(JSON.stringify(d))).toThrow(/version/);
  });

  it('rejects junk', () => {
    expect(() => importJson('not json')).toThrow(/JSON/);
    expect(() => importJson('[]')).toThrow();
    expect(() => importJson(JSON.stringify({ ...defaultAppData(), bike: { front: [] } }))).toThrow(/bike/);
  });

  it('drops unknown fields', () => {
    const d = { ...defaultAppData(), secret: 'x' };
    expect(importJson(JSON.stringify(d))).not.toHaveProperty('secret');
  });
});
