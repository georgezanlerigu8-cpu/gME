import { get, set } from 'idb-keyval';
import { type AppData, defaultAppData, importJson, exportJson } from '../core/appData';

/** Everything lives in IndexedDB on the phone, under one key. Nothing is ever sent anywhere. */
const KEY = 'lincoln-ride/app-data';

export async function loadData(): Promise<AppData> {
  const raw = await get<string>(KEY);
  if (!raw) return defaultAppData();
  try {
    return importJson(raw);
  } catch {
    return defaultAppData();
  }
}

export async function saveData(d: AppData): Promise<void> {
  await set(KEY, exportJson(d));
}
