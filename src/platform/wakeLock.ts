/**
 * Keeps the screen on during a ride. iOS stops GPS for web apps when the screen locks.
 * The lock is dropped when the app is hidden, so it is asked for again on return.
 */
export interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}
export interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export type WakeStatus = 'on' | 'unsupported' | 'failed' | 'off';

export class ScreenKeeper {
  private api: WakeLockLike | null;
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private doc: Document | null;
  status: WakeStatus = 'off';
  onChange: (s: WakeStatus) => void = () => {};

  constructor(
    api: WakeLockLike | null = typeof navigator !== 'undefined' && 'wakeLock' in navigator
      ? (navigator.wakeLock as WakeLockLike)
      : null,
    doc: Document | null = typeof document !== 'undefined' ? document : null,
  ) {
    this.api = api;
    this.doc = doc;
    doc?.addEventListener('visibilitychange', this.onVisible);
  }

  private set(s: WakeStatus): void {
    this.status = s;
    this.onChange(s);
  }

  async keepOn(): Promise<WakeStatus> {
    this.wanted = true;
    if (!this.api) {
      this.set('unsupported');
      return this.status;
    }
    try {
      this.sentinel = await this.api.request('screen');
      this.set('on');
    } catch {
      this.set('failed');
    }
    return this.status;
  }

  async letSleep(): Promise<void> {
    this.wanted = false;
    const s = this.sentinel;
    this.sentinel = null;
    if (s && !s.released) await s.release();
    this.set('off');
  }

  private onVisible = (): void => {
    if (this.wanted && this.doc?.visibilityState === 'visible' && (!this.sentinel || this.sentinel.released)) {
      void this.keepOn();
    }
  };
}
