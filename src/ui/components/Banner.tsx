import type { ComponentChildren } from 'preact';

export function Banner({ children }: { children: ComponentChildren }) {
  return (
    <div class="banner" role="status">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }}>
        <path d="M10 2 1 18h18z" fill="var(--warn)" />
        <path d="M10 8v4M10 14.5v.5" stroke="#00140D" stroke-width="2" stroke-linecap="round" />
      </svg>
      <span>{children}</span>
    </div>
  );
}
