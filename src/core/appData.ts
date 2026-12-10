import { type BikeSetup, DEFAULT_BIKE, withCassette } from './gears';

export const SCHEMA_VERSION = 1;

export interface Profile {
  /** Only used for tyre pressure. Null until the rider enters it. */
  riderKg: number | null;
  tyreMinPsi: number;
  tyreMaxPsi: number;
  /** True once the rider has read the range off their own tyre's sidewall. */
  tyreRangeChecked: boolean;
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

export interface Settings {
  /** Flat map that redraws less often, to make the battery last longer on long rides. */
  batterySaver: boolean;
}

export interface AppData {
  schemaVersion: typeof SCHEMA_VERSION;
  profile: Profile;
  settings: Settings;
  bike: BikeSetup;
  home: HomeLocation | null;
  rides: RideRecord[];
}

export function defaultAppData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    // Listed range for a Kenda 700×40c hybrid tyre — the rider should check their own sidewall.
    profile: { riderKg: null, tyreMinPsi: 40, tyreMaxPsi: 65, tyreRangeChecked: false },
    settings: { batterySaver: false },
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
  const { profile, bike, home, rides, settings } = raw;
  if (!isObj(profile) || !isNum(profile.tyreMinPsi) || !isNum(profile.tyreMaxPsi)) {
    throw new Error('The profile section is missing or broken.');
  }
  if (!(profile.riderKg === null || isNum(profile.riderKg))) throw new Error('Rider weight is broken.');
  if (!(profile.tyreRangeChecked === undefined || typeof profile.tyreRangeChecked === 'boolean')) {
    throw new Error('The tyre range setting is broken.');
  }
  // Files from before Stage 2 have no settings: read them as the defaults.
  if (!(settings === undefined || (isObj(settings) && typeof settings.batterySaver === 'boolean'))) {
    throw new Error('The battery saver setting is broken.');
  }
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
  return upgradeStage1Guesses({
    schemaVersion: SCHEMA_VERSION,
    profile: {
      riderKg: profile.riderKg,
      tyreMinPsi: profile.tyreMinPsi,
      tyreMaxPsi: profile.tyreMaxPsi,
      tyreRangeChecked: profile.tyreRangeChecked ?? false,
    },
    settings: { batterySaver: settings === undefined ? false : (settings.batterySaver as boolean) },
    bike: { front: bike.front, rear: bike.rear, wheelCircumferenceM: bike.wheelCircumferenceM, verified: bike.verified },
    home: home === null ? null : { lat: home.lat as number, lon: home.lon as number },
    rides: cleanRides,
  });
}

/** The guesses Stage 1 used before the Crossfire 2 spec was looked up. */
const STAGE1_REAR = '32,28,24,21,18,16,14,11';
const STAGE1_WHEEL_M = 2.18;
const STAGE1_MAX_PSI = 70;

/**
 * Swap Stage 1's untouched guesses for the Crossfire 2 spec. Anything the rider
 * has checked or typed in is left exactly as it is.
 */
function upgradeStage1Guesses(d: AppData): AppData {
  let { bike, profile } = d;
  if (!bike.verified) {
    if ([...bike.rear].sort((a, b) => b - a).join(',') === STAGE1_REAR) bike = withCassette(bike, DEFAULT_BIKE.rear);
    if (bike.wheelCircumferenceM === STAGE1_WHEEL_M) bike = { ...bike, wheelCircumferenceM: DEFAULT_BIKE.wheelCircumferenceM };
  }
  if (!profile.tyreRangeChecked && profile.tyreMinPsi === 40 && profile.tyreMaxPsi === STAGE1_MAX_PSI) {
    profile = { ...profile, tyreMaxPsi: 65 };
  }
  return { ...d, bike, profile };
}
