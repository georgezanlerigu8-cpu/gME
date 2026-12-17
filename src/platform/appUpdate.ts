/**
 * Moves the app onto a newly published version.
 *
 * The service worker (the part that keeps the app working offline) downloads a
 * new version in the background and takes over at once. But an iPhone home-screen
 * app is usually resumed, not reloaded, so the screen keeps showing the old
 * version. This reloads the page once the new version has taken over, but only
 * when it is safe: never during a ride, a plan or the ride-saved screen.
 */

interface SwLike {
  controller: unknown;
  addEventListener(type: 'controllerchange', f: () => void): void;
  getRegistration(): Promise<{ update(): Promise<unknown> } | undefined>;
}

interface DocLike {
  visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', f: () => void): void;
}

export interface UpdaterDeps {
  sw: SwLike | undefined;
  doc: DocLike;
  reload: () => void;
}

export class AppUpdater {
  private pending = false;
  private reloading = false;
  private isSafe: () => boolean = () => false;

  constructor(private readonly deps: UpdaterDeps) {}

  start(isSafe: () => boolean): void {
    this.isSafe = isSafe;
    const { sw, doc } = this.deps;
    if (!sw) return;
    // With no version in charge yet, the first takeover is the first install, which needs no reload.
    let hasController = sw.controller !== null && sw.controller !== undefined;
    sw.addEventListener('controllerchange', () => {
      if (!hasController) {
        hasController = true;
        return;
      }
      this.pending = true;
      this.applyIfSafe();
    });
    // Look for a new version each time the app comes back on screen.
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState !== 'visible') return;
      sw.getRegistration().then(
        (r) => r?.update().catch(() => undefined),
        () => undefined,
      );
    });
  }

  /** Reloads into the new version if one is waiting and nothing would be lost. */
  applyIfSafe(): void {
    if (!this.pending || this.reloading || !this.isSafe()) return;
    this.reloading = true;
    this.deps.reload();
  }
}

export function browserUpdater(): AppUpdater {
  return new AppUpdater({
    sw: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
    doc: document,
    reload: () => location.reload(),
  });
}
