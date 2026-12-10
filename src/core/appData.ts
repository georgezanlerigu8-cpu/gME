import { type BikeSetup, DEFAULT_BIKE } from './gears';

export const SCHEMA_VERSION = 1;

export interface Profile {
  /** Only used for tyre pressure. Null until the rider enters it. */
  riderKg: number | null;
  tyreMinPsi: number;
  tyreMaxPsi: number;
}

export interface HomeLocation {
  lat: number;
  lon: number;
}

export interface RideRecord {
  id: string;
  /** ISO date-time. */
  startedAt: string;
  durationS: number;
  distanceM: number;
  climbM: number;
}

export interface AppData {
  schemaVersion: typeof SCHEMA_VERSION;
  profile: Profile;
  bike: BikeSetup;
  home: HomeLocation | null;
  rides: RideRecord[];
}

export function defaultAppData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    // Typical hybrid tyre range — the rider should check the tyre sidewall.
    profile: { riderKg: null, tyreMinPsi: 40, tyreMaxPsi: 70 },
    bike: structuredClone(DEFAULT_BIKE),
    home: null,
    rides: [],
  };
}

export function exportJson(data: AppData): string {
  return JSON.stringify(data, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumArray = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.every(isNum);

/** Read an exported file. Throws a plain-English error if it isn't valid. */
export function importJson(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  if (!isObj(raw)) throw new Error("That file isn't a Lincoln Ride export.");
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`Unsupported export version: ${String(raw.schemaVersion)}.`);
  }
  const { profile, bike, home, rides } = raw;
  if (!isObj(profile) || !isNum(profile.tyreMinPsi) || !isNum(profile.tyreMaxPsi)) {
    throw new Error('The profile section is missing or broken.');
  }
  if (!(profile.riderKg === null || isNum(profile.riderKg))) throw new Error('Rider weight is broken.');
  if (
    !isObj(bike) ||
    !isNumArray(bike.front) ||
    !isNumArray(bike.rear) ||
    !isNum(bike.wheelCircumferenceM) ||
    typeof bike.verified !== 'boolean'
  ) {
    throw new Error('The bike section is missing or broken.');
  }
  if (!(home === null || (isObj(home) && isNum(home.lat) && isNum(home.lon)))) {
    throw new Error('The home location is broken.');
  }
  if (!Array.isArray(rides)) throw new Error('The rides list is broken.');
  const cleanRides: RideRecord[] = rides.map((r) => {
    if (
      !isObj(r) ||
      typeof r.id !== 'string' ||
      typeof r.startedAt !== 'string' ||
      !isNum(r.durationS) ||
      !isNum(r.distanceM) ||
      !isNum(r.climbM)
    ) {
      throw new Error('A ride in the file is broken.');
    }
    return { id: r.id, startedAt: r.startedAt, durationS: r.durationS, distanceM: r.distanceM, climbM: r.climbM };
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: { riderKg: profile.riderKg, tyreMinPsi: profile.tyreMinPsi, tyreMaxPsi: profile.tyreMaxPsi },
    bike: { front: bike.front, rear: bike.rear, wheelCircumferenceM: bike.wheelCircumferenceM, verified: bike.verified },
    home: home === null ? null : { lat: home.lat as number, lon: home.lon as number },
    rides: cleanRides,
  };
}
