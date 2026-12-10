import { describe, it, expect } from 'vitest';
import { defaultAppData, exportJson, importJson } from './appData';
import { DEFAULT_BIKE } from './gears';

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

describe('Crossfire 2 defaults', () => {
  it('starts with a 40–65 PSI tyre range that still needs checking', () => {
    const d = defaultAppData();
    expect(d.profile.tyreMinPsi).toBe(40);
    expect(d.profile.tyreMaxPsi).toBe(65);
    expect(d.profile.tyreRangeChecked).toBe(false);
  });

  it('reads older files with no tyre-range flag as unchecked', () => {
    const raw = JSON.parse(exportJson(defaultAppData()));
    delete raw.profile.tyreRangeChecked;
    expect(importJson(JSON.stringify(raw)).profile.tyreRangeChecked).toBe(false);
  });

  /** What Stage 1 saved before the Crossfire 2 specs were checked. */
  const stage1 = () => {
    const raw = JSON.parse(exportJson(defaultAppData()));
    delete raw.profile.tyreRangeChecked;
    raw.profile.tyreMaxPsi = 70;
    raw.bike = { front: [28, 38, 48], rear: [32, 28, 24, 21, 18, 16, 14, 11], wheelCircumferenceM: 2.18, verified: false };
    return raw;
  };

  it('upgrades untouched Stage 1 guesses to the Crossfire 2 specs', () => {
    const d = importJson(JSON.stringify(stage1()));
    expect(d.bike).toEqual(DEFAULT_BIKE);
    expect(d.profile.tyreMaxPsi).toBe(65);
  });

  it('keeps the shifter numbering the rider chose when upgrading', () => {
    const raw = stage1();
    raw.bike.rear.reverse();
    expect(importJson(JSON.stringify(raw)).bike.rear).toEqual([11, 13, 15, 18, 21, 24, 28, 34]);
  });

  it('never changes numbers the rider has checked or typed', () => {
    const checked = stage1();
    checked.bike.verified = true;
    expect(importJson(JSON.stringify(checked)).bike.rear).toEqual([32, 28, 24, 21, 18, 16, 14, 11]);
    const typed = stage1();
    typed.bike.rear[0] = 30;
    typed.bike.wheelCircumferenceM = 2.1;
    typed.profile.tyreMaxPsi = 80;
    const d = importJson(JSON.stringify(typed));
    expect(d.bike.rear[0]).toBe(30);
    expect(d.bike.wheelCircumferenceM).toBe(2.1);
    expect(d.profile.tyreMaxPsi).toBe(80);
  });
});

describe('ride settings', () => {
  it('starts with battery saver off', () => {
    expect(defaultAppData().settings).toEqual({ batterySaver: false });
  });

  it('round-trips battery saver', () => {
    const d = defaultAppData();
    d.settings.batterySaver = true;
    expect(importJson(exportJson(d)).settings.batterySaver).toBe(true);
  });

  it('reads older files with no settings as battery saver off', () => {
    const raw = JSON.parse(exportJson(defaultAppData()));
    delete raw.settings;
    expect(importJson(JSON.stringify(raw)).settings).toEqual({ batterySaver: false });
  });

  it('rejects a broken battery saver setting', () => {
    const raw = JSON.parse(exportJson(defaultAppData()));
    raw.settings = { batterySaver: 'yes' };
    expect(() => importJson(JSON.stringify(raw))).toThrow(/battery/i);
  });
});
