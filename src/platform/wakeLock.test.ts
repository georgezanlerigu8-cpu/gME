import { describe, it, expect, vi } from 'vitest';
import { ScreenKeeper } from './wakeLock';

describe('ScreenKeeper', () => {
  it('turns on when the browser grants the lock', async () => {
    const sentinel = { released: false, release: vi.fn(async () => {}) };
    const k = new ScreenKeeper({ request: async () => sentinel }, null);
    expect(await k.keepOn()).toBe('on');
    await k.letSleep();
    expect(sentinel.release).toHaveBeenCalled();
    expect(k.status).toBe('off');
  });

  it('reports unsupported when there is no Wake Lock API', async () => {
    expect(await new ScreenKeeper(null, null).keepOn()).toBe('unsupported');
  });

  it('reports failed when the request is refused', async () => {
    const k = new ScreenKeeper({ request: async () => Promise.reject(new Error('no')) }, null);
    expect(await k.keepOn()).toBe('failed');
  });

  it('asks again when the app comes back into view', async () => {
    const request = vi.fn(async () => ({ released: true, release: async () => {} }));
    const k = new ScreenKeeper({ request }, document);
    await k.keepOn();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(request).toHaveBeenCalledTimes(2);
  });
});
