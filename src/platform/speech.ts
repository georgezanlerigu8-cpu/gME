/**
 * Spoken coaching via the browser's built-in speech (free, works offline on iPhone).
 * iOS only allows speech after a tap, so the first speak() must happen inside a tap handler.
 */
export interface SpeechLike {
  speak(u: SpeechSynthesisUtterance): void;
  cancel(): void;
  getVoices(): SpeechSynthesisVoice[];
}

type UtteranceFactory = (text: string) => SpeechSynthesisUtterance;

export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const gb = voices.filter((v) => v.lang.replace('_', '-').toLowerCase() === 'en-gb');
  return gb.find((v) => v.localService) ?? gb[0] ?? voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;
}

export class Speaker {
  readonly available: boolean;
  private synth: SpeechLike | null;
  private make: UtteranceFactory;

  constructor(
    synth: SpeechLike | null = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null,
    make: UtteranceFactory | null = typeof SpeechSynthesisUtterance !== 'undefined'
      ? (t) => new SpeechSynthesisUtterance(t)
      : null,
  ) {
    this.synth = synth && make ? synth : null;
    this.make = make ?? ((t) => ({ text: t }) as SpeechSynthesisUtterance);
    this.available = this.synth !== null;
  }

  /** Speak now, cutting off anything older (a stale instruction is worse than none). */
  say(text: string): boolean {
    if (!this.synth) return false;
    const u = this.make(text);
    u.lang = 'en-GB';
    const voice = pickVoice(this.synth.getVoices());
    if (voice) u.voice = voice;
    u.rate = 1;
    this.synth.cancel();
    this.synth.speak(u);
    return true;
  }

  stop(): void {
    this.synth?.cancel();
  }
}
