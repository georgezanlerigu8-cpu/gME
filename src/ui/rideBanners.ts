import type { RideView } from './rideSession';
import { sameGear } from '../core/gears';

/** Plain-English warnings for the ride screen. The gear card keeps working whatever these say. */
export function rideBanners(v: RideView): string[] {
  const out: string[] = [];
  if (v.wake === 'unsupported' || v.wake === 'failed') {
    out.push('Your screen may lock and stop GPS. Set Auto-Lock to Never while riding (Settings → Display & Brightness).');
  }
  if (!v.speechOk) out.push("Spoken tips aren't available on this phone. Glance at the gear card instead.");
  if (v.gpsError === 'denied') {
    out.push('Location is off for this app. Turn it on in Settings → Privacy & Security → Location Services → Safari Websites.');
  } else if (v.gpsError === 'unsupported') {
    out.push("This browser can't use GPS, so gear tips can't run.");
  } else if (v.gpsError === 'unavailable') {
    out.push('Looking for GPS. Make sure you can see the sky.');
  }
  if (!v.hillDataOk) out.push("Hill data didn't load, so gear tips are off. Open the app once with internet to download it.");
  if (v.output?.status === 'offMap') out.push("You're outside the Lincoln map. Gear tips paused.");
  return out;
}

export function rideStatusLine(v: RideView): string {
  const o = v.output;
  if (!o) return 'Waiting for GPS…';
  switch (o.status) {
    case 'badFix':
      return 'GPS is weak, holding last tip';
    case 'offMap':
      return 'Outside the Lincoln map';
    case 'noHeading':
      return 'Start moving to see the hill ahead';
    case 'noData':
      return 'No hill data here';
    case 'stopped':
      return 'Stopped. Tips resume when you move';
    case 'ok': {
      const u = o.upcoming;
      if (!u) return 'Steady. You’re in the right gear';
      // Already changed (the coach assumes you did as it said): don't ask again.
      const ready = sameGear(u.gear, v.gear);
      if (u.distanceM < 30 || (ready && u.kind === 'easier')) return ready ? "You're in the right gear" : 'Change now';
      const d = Math.round(u.distanceM / 10) * 10;
      const what = u.kind === 'climb' ? `Hill in ${d} m` : u.kind === 'downhill' ? `Downhill in ${d} m` : `Easier in ${d} m`;
      return ready ? `${what}. You're in the right gear` : what;
    }
  }
}
