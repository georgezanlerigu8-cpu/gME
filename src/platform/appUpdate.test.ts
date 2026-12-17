import { describe, expect, it, vi } from 'vitest';
import { AppUpdater } from './appUpdate';

/** A stand-in for the browser's service worker and page visibility. */
function fakeBrowser(hasController: boolean) {
  const swListeners: (() => void)[] = [];
  const docListeners: (() => void)[] = [];
  const update = vi.fn(() => Promise.resolve());
  const doc = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_: string, f: () => void) => docListeners.push(f),
  };
  const sw = {
    controller: hasController ? {} : null,
    addEventListener: (_: string, f: () => void) => swListeners.push(f),
    getRegistration: () => Promise.resolve({ update }),
  };
  return {
    sw,
    doc,
    update,
    newVersionTakesOver: () => swListeners.forEach((f) => f()),
    comeBackToApp: () => docListeners.forEach((f) => f()),
  };
}

describe('AppUpdater', () => {
  it('reloads into the new version straight away when it is safe', () => {
    const b = fakeBrowser(true);
    const reload = vi.fn();
    const u = new AppUpdater({ sw: b.sw, doc: b.doc, reload });
    u.start(() => true);
    b.newVersionTakesOver();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('waits until the ride is over before reloading', () => {
    const b = fakeBrowser(true);
    const reload = vi.fn();
    let riding = true;
    const u = new AppUpdater({ sw: b.sw, doc: b.doc, reload });
    u.start(() => !riding);
    b.newVersionTakesOver();
    expect(reload).not.toHaveBeenCalled();
    u.applyIfSafe();
    expect(reload).not.toHaveBeenCalled();
    riding = false;
    u.applyIfSafe();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload on the very first install', () => {
    const b = fakeBrowser(false);
    const reload = vi.fn();
    const u = new AppUpdater({ sw: b.sw, doc: b.doc, reload });
    u.start(() => true);
    b.newVersionTakesOver();
    u.applyIfSafe();
    expect(reload).not.toHaveBeenCalled();
  });

  it('after a first install, still reloads for a later new version', () => {
    const b = fakeBrowser(false);
    const reload = vi.fn();
    const u = new AppUpdater({ sw: b.sw, doc: b.doc, reload });
    u.start(() => true);
    b.newVersionTakesOver(); // the first install
    expect(reload).not.toHaveBeenCalled();
    b.newVersionTakesOver(); // a real update
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads only once', () => {
    const b = fakeBrowser(true);
    const reload = vi.fn();
    const u = new AppUpdater({ sw: b.sw, doc: b.doc, reload });
    u.start(() => true);
    b.newVersionTakesOver();
    b.newVersionTakesOver();
    u.applyIfSafe();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('checks for a new version when the app is opened again', async () => {
    const b = fakeBrowser(true);
    const u = new AppUpdater({ sw: b.sw, doc: b.doc, reload: vi.fn() });
    u.start(() => true);
    b.comeBackToApp();
    await Promise.resolve();
    await Promise.resolve();
    expect(b.update).toHaveBeenCalledTimes(1);
  });

  it('does nothing in a browser without service workers', () => {
    const reload = vi.fn();
    const u = new AppUpdater({ sw: undefined, doc: { visibilityState: 'visible', addEventListener: vi.fn() }, reload });
    expect(() => u.start(() => true)).not.toThrow();
    u.applyIfSafe();
    expect(reload).not.toHaveBeenCalled();
  });
});
