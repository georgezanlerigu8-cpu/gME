import { describe, it, expect, vi } from 'vitest';
import { Speaker, pickVoice } from './speech';

const voice = (lang: string, name: string, localService = true) =>
  ({ lang, name, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

describe('pickVoice', () => {
  it('prefers an en-GB voice', () => {
    expect(pickVoice([voice('en-US', 'Sam'), voice('en-GB', 'Daniel')])?.name).toBe('Daniel');
  });
  it('falls back to any English voice', () => {
    expect(pickVoice([voice('fr-FR', 'Amélie'), voice('en-US', 'Sam')])?.name).toBe('Sam');
  });
  it('returns null with no voices', () => {
    expect(pickVoice([])).toBeNull();
  });
});

describe('Speaker', () => {
  it('speaks in en-GB and cancels older speech first', () => {
    const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [voice('en-GB', 'Daniel')] };
    const s = new Speaker(synth, (text) => ({ text }) as SpeechSynthesisUtterance);
    expect(s.available).toBe(true);
    expect(s.say('Set left 2, right 4.')).toBe(true);
    expect(synth.cancel).toHaveBeenCalled();
    const u = synth.speak.mock.calls[0]![0];
    expect(u.text).toBe('Set left 2, right 4.');
    expect(u.lang).toBe('en-GB');
    expect(u.voice.name).toBe('Daniel');
  });

  it('reports unavailable when the browser has no speech', () => {
    const s = new Speaker(null, null);
    expect(s.available).toBe(false);
    expect(s.say('hello')).toBe(false);
  });
});
