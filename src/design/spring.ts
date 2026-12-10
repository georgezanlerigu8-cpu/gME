/**
 * Spring motion. Computes a damped spring (stiffness 300, damping 30, mass 1 by default)
 * and turns it into a CSS linear() easing, so animations stay on the GPU.
 */
export interface SpringOptions {
  stiffness?: number;
  damping?: number;
  mass?: number;
}

/** Position (0 → 1) of a spring released from 0 towards 1, at time t seconds. */
export function springAt(t: number, { stiffness = 300, damping = 30, mass = 1 }: SpringOptions = {}): number {
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

/** Time (s) for the spring to settle within 0.1% of its target. */
export function settleTime(opts: SpringOptions = {}): number {
  let last = 0;
  for (let t = 0; t < 5; t += 0.005) if (Math.abs(springAt(t, opts) - 1) > 0.001) last = t;
  return Math.max(0.05, last);
}

/** CSS linear() easing that follows the spring, and the duration to pair it with. */
export function springEasing(opts: SpringOptions = {}, points = 40): { easing: string; durationMs: number } {
  const total = settleTime(opts);
  const stops: string[] = [];
  for (let i = 0; i <= points; i++) {
    const v = i === points ? 1 : springAt((total * i) / points, opts);
    stops.push(String(Math.round(v * 10000) / 10000));
  }
  return { easing: `linear(${stops.join(', ')})`, durationMs: Math.round(total * 1000) };
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
