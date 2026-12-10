/**
 * "Lincoln Dusk" design tokens. Single source of truth: applied as CSS custom properties.
 * The *-text tokens are text-safe versions of the fill colours. In light mode the brief's
 * fill colours are too faint for text (under 4.5:1), so text uses deeper shades.
 */
export const LIGHT = {
  bg: '#F5F7FA',
  surface: 'rgba(255,255,255,0.72)',
  'surface-solid': '#FFFFFF',
  text: '#0B0F19',
  'text-2': '#5B6475',
  accent: '#00B386',
  'accent-ink': '#00140D',
  climb: '#FF6B3D',
  descent: '#3D8BFF',
  flat: '#8E7CFF',
  warn: '#FFB020',
  danger: '#FF3B5C',
  hairline: 'rgba(11,15,25,0.08)',
  'accent-text': '#00745A',
  'climb-text': '#B93A12',
  'descent-text': '#1F5FCC',
  'flat-text': '#5B47D6',
  'warn-text': '#8A5A00',
  'danger-text': '#C40F38',
} as const;

export const DARK: Record<keyof typeof LIGHT, string> = {
  bg: '#05070D',
  surface: 'rgba(22,26,38,0.72)',
  'surface-solid': '#11141D',
  text: '#F5F7FA',
  'text-2': '#9AA3B5',
  accent: '#2EE6A8',
  'accent-ink': '#00140D',
  climb: '#FF7A4D',
  descent: '#5AA0FF',
  flat: '#A596FF',
  warn: '#FFC247',
  danger: '#FF5470',
  hairline: 'rgba(255,255,255,0.08)',
  'accent-text': '#2EE6A8',
  'climb-text': '#FF7A4D',
  'descent-text': '#5AA0FF',
  'flat-text': '#A596FF',
  'warn-text': '#FFC247',
  'danger-text': '#FF5470',
};

export const GRADIENTS = {
  'grad-hero': 'linear-gradient(135deg, #0B1A3A 0%, #123C69 45%, #00B386 100%)',
  'grad-sunrise': 'linear-gradient(135deg, #FF7A4D 0%, #FFB020 50%, #FFD86B 100%)',
  'grad-climb': 'linear-gradient(180deg, #FF7A4D, #FF3B5C)',
} as const;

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
