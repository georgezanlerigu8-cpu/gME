/**
 * "Crossfire 2" design tokens, taken from the rider's own bike: matte charcoal frame,
 * silver lettering and the blue stripes on the rims and fork.
 * Single source of truth: applied as CSS custom properties.
 * The *-text tokens are text-safe versions of the fill colours (fills like the hill strip
 * colours are too faint for text on light backgrounds).
 */
export const BIKE = {
  charcoal: '#24272B',
  blue: '#1A62BD',
  blueBright: '#2F7FE0',
  silver: '#B8BDC3',
  ink: '#24272B',
} as const;

export const LIGHT = {
  bg: '#E3E7EC',
  surface: 'rgba(255,255,255,0.58)',
  'surface-solid': '#FFFFFF',
  text: BIKE.charcoal,
  'text-2': '#4F555C',
  accent: BIKE.blue,
  'accent-ink': '#FFFFFF',
  climb: '#FF5A4A',
  descent: '#7FB6F5',
  flat: BIKE.blueBright,
  warn: '#FFB547',
  danger: '#E0342A',
  hairline: 'rgba(36,39,43,0.12)',
  'accent-text': BIKE.blue,
  'climb-text': '#B93A12',
  'descent-text': '#1F5FCC',
  'flat-text': BIKE.blue,
  'warn-text': '#8A5A00',
  'danger-text': '#C40F38',
  /** Glass edges: a bright inner rim and a faint outer line so panels stand out on any background. */
  edge: 'rgba(255,255,255,0.9)',
  'edge-outer': 'rgba(36,39,43,0.14)',
  /** Dark "ink" tiles, used in both themes. */
  ink: 'rgba(36,39,43,0.88)',
  frame: '#2B2E32',
  /** Height lines in the background. */
  contour: '#9AA3AD',
  tyre: '#1A1C1F',
} as const;

export const DARK: Record<keyof typeof LIGHT, string> = {
  bg: '#15171A',
  surface: 'rgba(42,45,49,0.62)',
  'surface-solid': '#23262A',
  text: '#ECEEF0',
  'text-2': '#AEB4BB',
  accent: '#1F6FD1',
  'accent-ink': '#FFFFFF',
  climb: '#FF5A4A',
  descent: '#7FB6F5',
  flat: BIKE.blueBright,
  warn: '#FFB547',
  danger: '#FF5A4A',
  hairline: 'rgba(255,255,255,0.12)',
  'accent-text': '#6FAEFF',
  'climb-text': '#FFA27E',
  'descent-text': '#9CCBFA',
  'flat-text': '#6FAEFF',
  'warn-text': '#FFC247',
  'danger-text': '#FF6B80',
  edge: 'rgba(255,255,255,0.16)',
  'edge-outer': 'rgba(0,0,0,0.4)',
  ink: 'rgba(10,11,13,0.84)',
  frame: '#5A6068',
  contour: '#4A5058',
  tyre: '#C3C7CC',
};

export const GRADIENTS = {
  /** Glossy blue, like the stripe on the rims. */
  'grad-hero': 'linear-gradient(180deg, #2570D4 0%, #1A62BD 100%)',
  'grad-sunrise': 'linear-gradient(135deg, #FFB547 0%, #FF5A4A 100%)',
  'grad-climb': 'linear-gradient(90deg, #FFB547, #FF5A4A)',
} as const;

export const FONTS = {
  'font-num': "'Barlow Condensed', 'Arial Narrow', sans-serif",
  'font-text': "Outfit, -apple-system, system-ui, sans-serif",
} as const;

/** The ride card: near-black glass over the map. Tags on it are tinted with their colour. */
export const RIDE_CARD = { rgb: [12, 13, 15] as const, alpha: 0.92, tagTint: 0.16, brightestMap: '#6B727A' };

export const SPACE = [4, 8, 12, 16, 20, 24, 32, 40, 56] as const;
export const RADIUS = { card: 24, button: 16, pill: 999 } as const;
export const TAP = { min: 56, ride: 72 } as const;
export const DURATION = { micro: 120, standard: 240, large: 400 } as const;

function vars(t: Record<string, string>): string {
  return Object.entries(t)
    .map(([k, v]) => `--${k}:${v};`)
    .join('');
}

/** CSS for :root in light and dark, plus a forced-dark scope for the ride screen. */
export function tokenCss(): string {
  const shared =
    vars(GRADIENTS) +
    vars(FONTS) +
    SPACE.map((s, i) => `--s${i}:${s}px;`).join('') +
    `--r-card:${RADIUS.card}px;--r-button:${RADIUS.button}px;--r-pill:${RADIUS.pill}px;` +
    `--tap:${TAP.min}px;--tap-ride:${TAP.ride}px;` +
    `--d-micro:${DURATION.micro}ms;--d-standard:${DURATION.standard}ms;--d-large:${DURATION.large}ms;`;
  return (
    `:root{${shared}${vars(LIGHT)}color-scheme:light;}` +
    `@media (prefers-color-scheme: dark){:root{${vars(DARK)}color-scheme:dark;}}` +
    `.theme-dark{${vars(DARK)}color-scheme:dark;}`
  );
}
