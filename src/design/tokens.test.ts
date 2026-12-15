import { describe, it, expect } from 'vitest';
import { LIGHT, DARK, GRADIENTS, BIKE, RIDE_CARD, tokenCss } from './tokens';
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
  it.each(['text', 'text-2', 'accent-text', 'climb-text', 'descent-text', 'flat-text', 'warn-text'] as const)('%s on the background', (k) => {
    expect(contrast(parseHex(DARK[k]), parseHex(DARK.bg))).toBeGreaterThanOrEqual(AAA);
  });
});

describe('ride card tags', () => {
  // Worst case: the card over the brightest road colour on the map.
  const card = over([...RIDE_CARD.rgb], RIDE_CARD.alpha, parseHex(RIDE_CARD.brightestMap));
  it.each([
    ['climb', 'climb-text'],
    ['descent', 'descent-text'],
  ] as const)('%s tag text meets AAA on its tinted background', (fill, text) => {
    const tag = over(parseHex(DARK[fill]), RIDE_CARD.tagTint, card);
    expect(contrast(parseHex(DARK[text]), tag)).toBeGreaterThanOrEqual(AAA);
  });
});

describe("the bike's own colours", () => {
  it('uses the Crossfire 2 charcoal for text and its blue stripe for the accent', () => {
    expect(LIGHT.text).toBe(BIKE.charcoal);
    expect(LIGHT.accent).toBe(BIKE.blue);
  });
  it('white text on the glossy blue meets AA at its lightest point', () => {
    const top = /#[0-9A-F]{6}/i.exec(GRADIENTS['grad-hero'])![0];
    expect(contrast(parseHex('#FFFFFF'), parseHex(top))).toBeGreaterThanOrEqual(AA);
  });
  it('light grey text on the dark ink tiles meets AA', () => {
    expect(contrast(parseHex(DARK['text-2']), parseHex(BIKE.ink))).toBeGreaterThanOrEqual(AA);
  });
});

describe('tokenCss', () => {
  it('defines every token for both themes', () => {
    const css = tokenCss();
    for (const k of Object.keys(LIGHT)) expect(css).toContain(`--${k}:`);
    expect(css).toContain('prefers-color-scheme: dark');
    expect(css).toContain('--grad-hero:');
    expect(css).toContain('--font-num:');
  });
});
