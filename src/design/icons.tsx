import type { SVGAttributes } from 'preact';

/** Outline icons in an SF Symbols-like style; `filled` for the active tab. */
type IconProps = { filled?: boolean; title?: string } & SVGAttributes<SVGSVGElement>;

const base = (filled: boolean | undefined) => ({
  viewBox: '0 0 28 28',
  fill: filled ? 'currentColor' : 'none',
  stroke: 'currentColor',
  'stroke-width': 1.8,
  'stroke-linecap': 'round' as const,
  'stroke-linejoin': 'round' as const,
  'aria-hidden': true,
});

export const HomeIcon = ({ filled, ...p }: IconProps) => (
  <svg {...base(filled)} {...p}>
    <path d="M4.5 12.5 14 4.5l9.5 8V23a1.5 1.5 0 0 1-1.5 1.5h-5v-7h-6v7H6A1.5 1.5 0 0 1 4.5 23z" />
  </svg>
);

export const RideIcon = ({ filled, ...p }: IconProps) => (
  <svg {...base(false)} {...p}>
    <circle cx="7" cy="18" r="5" fill={filled ? 'currentColor' : 'none'} fill-opacity={filled ? 0.25 : 0} />
    <circle cx="21" cy="18" r="5" fill={filled ? 'currentColor' : 'none'} fill-opacity={filled ? 0.25 : 0} />
    <path d="M7 18l4.5-8h7L21 18M11.5 10 14 18h-7M9.5 7h4M18.5 10l-1-3h2.5" />
  </svg>
);

export const RidesIcon = ({ filled, ...p }: IconProps) => (
  <svg {...base(false)} {...p}>
    <path d="M6 24c0-5 16-4 16-9S8 11 8 7" />
    <circle cx="8" cy="5" r="2.5" fill={filled ? 'currentColor' : 'none'} />
    <circle cx="6" cy="24" r="2.5" fill={filled ? 'currentColor' : 'none'} />
  </svg>
);

export const SpotsIcon = ({ filled, ...p }: IconProps) => (
  <svg {...base(filled)} {...p}>
    <path d="M14 25s-8-7.2-8-13a8 8 0 0 1 16 0c0 5.8-8 13-8 13z" />
    <circle cx="14" cy="12" r="3" fill={filled ? 'var(--bg)' : 'none'} stroke={filled ? 'var(--bg)' : 'currentColor'} />
  </svg>
);

export const MeIcon = ({ filled, ...p }: IconProps) => (
  <svg {...base(filled)} {...p}>
    <circle cx="14" cy="9.5" r="4.5" />
    <path d="M5 24c.8-5 4.4-7.5 9-7.5s8.2 2.5 9 7.5z" />
  </svg>
);

export const ChevronIcon = (p: IconProps) => (
  <svg {...base(false)} {...p}>
    <path d="m11 7 7 7-7 7" />
  </svg>
);
