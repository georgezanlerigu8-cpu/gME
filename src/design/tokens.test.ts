import { describe, it, expect } from 'vitest';
import { LIGHT, DARK, tokenCss } from './tokens';
import { contrast, over, parseHex } from './contrast';

const AA = 4.5;
const AAA = 7;
const surfaceOver = (rgba: string, bg: string) => {
  const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(rgba)!;
  return over([+m[1]!, +m[2]!, +m[3]!], +m[4]!, parseHex(bg));
};

const textTokens = ['text', 'text-2', 'accent-text', 'climb-text', 'descent-text', 'flat-text', 'warn-text', 'danger-text'] as const;

describe.each([
  ['light', LIGHT],
  ['dark', DARK],
] as const)('%s theme', (_name, t) => {
  const backgrounds = { bg: parseHex(t.bg), solid: parseHex(t['surface-solid']), surface: surfaceOver(t.surface, t.bg) };

  it.each(textTokens)('%s meets AA on every background', (k) => {
    for (const b of Object.values(backgrounds)) expect(contrast(parseHex(t[k]), b)).toBeGreaterThanOrEqual(AA);
  });

  it('text on the accent button meets AA', () => {
    expect(contrast(parseHex(t['accent-ink']), parseHex(t.accent))).toBeGreaterThanOrEqual(AA);
  });
});

describe('ride screen (always dark) meets AAA', () => {
  it.each(['text', 'text-2', 'accent', 'climb', 'descent', 'flat', 'warn'] as const)('%s on the background', (k) => {
    expect(contrast(parseHex(DARK[k]), parseHex(DARK.bg))).toBeGreaterThanOrEqual(AAA);
  });
});

describe('tokenCss', () => {
  it('defines every token for both themes', () => {
    const css = tokenCss();
    for (const k of Object.keys(LIGHT)) expect(css).toContain(`--${k}:`);
    expect(css).toContain('prefers-color-scheme: dark');
    expect(css).toContain('--grad-hero:');
  });
});
