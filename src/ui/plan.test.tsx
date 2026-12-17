import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { Plan } from './screens/Plan';
import { defaultAppData } from '../core/appData';
import type { Planner, PlanOptions, RouteOption } from '../core/planner';
import type { SearchItem } from '../core/search';
import { CLASS } from '../core/roadData';

afterEach(cleanup);

const at = (e: number, n: number) => ({ e, n });
const cathedral: SearchItem = { name: 'Lincoln Cathedral', kind: 'landmark', at: at(497807, 371807) };

const option = (minutes: number, km: number, climbM: number, steepestPct: number, first: string, busyM = 0): RouteOption => ({
  route: {
    mode: 'fastest',
    points: [at(497000, 371000), at(497807, 371807)],
    legs: [{ name: first, cls: CLASS.minor, lengthM: km * 1000, start: 0 }],
    lengthM: km * 1000,
    timeS: minutes * 60,
    easyCost: 0,
    hillCost: 0,
    busyM,
    climbM,
    steepestPct,
  },
  steps: [
    { atM: 0, kind: 'depart', text: `Head along ${first}` },
    { atM: km * 1000, kind: 'arrive', text: 'Arrive at Lincoln Cathedral' },
  ],
  profile: null,
  startGear: { left: 2, right: 3 },
});

const twoWays: PlanOptions = {
  fastest: option(9, 1.6, 61, 13, 'Lindum Road', 800),
  easiest: option(16, 3.4, 58, 9, 'Yarborough Road', 0),
  same: false,
};

function fakePlanner(plan: PlanOptions | null = twoWays): Planner {
  return {
    search: (q) => ('cathedral'.startsWith(q.toLowerCase()) && q.length > 0 ? [cathedral] : []),
    plan: vi.fn(() => plan),
  };
}

const noMap = () => <div data-testid="plan-map" />;
const setup = (opts: { plan?: PlanOptions | null; locate?: () => Promise<{ e: number; n: number }>; home?: boolean } = {}) => {
  const onStart = vi.fn();
  const onClose = vi.fn();
  const planner = fakePlanner(opts.plan === undefined ? twoWays : opts.plan);
  const data = opts.home ? { ...defaultAppData(), home: { lat: 53.23, lon: -0.54 } } : defaultAppData();
  render(
    <Plan
      data={data}
      grid={null}
      onStart={onStart}
      onClose={onClose}
      loadPlanner={() => Promise.resolve(planner)}
      locate={opts.locate ?? (() => Promise.resolve(at(497200, 371100)))}
      renderMap={noMap}
    />,
  );
  return { onStart, onClose, planner };
};

const pickCathedral = async () => {
  fireEvent.input(await screen.findByLabelText('Where to?'), { target: { value: 'cath' } });
  fireEvent.click(await screen.findByRole('button', { name: /Lincoln Cathedral/ }));
};

describe('Plan screen', () => {
  it('searches as you type', async () => {
    setup();
    fireEvent.input(await screen.findByLabelText('Where to?'), { target: { value: 'cath' } });
    expect(await screen.findByRole('button', { name: /Lincoln Cathedral/ })).toBeTruthy();
  });

  it('says so when nothing matches', async () => {
    setup();
    fireEvent.input(await screen.findByLabelText('Where to?'), { target: { value: 'zzz' } });
    expect(await screen.findByText(/Nothing in Lincoln matches “zzz”/)).toBeTruthy();
  });

  it('shows both routes with time, distance, climb and steepest bit, Easiest picked first', async () => {
    setup();
    await pickCathedral();
    const easy = await screen.findByRole('button', { name: /Easiest/ });
    const fast = screen.getByRole('button', { name: /Fastest/ });
    expect(easy.getAttribute('aria-pressed')).toBe('true');
    expect(easy.textContent).toMatch(/16 min/);
    expect(easy.textContent).toMatch(/3\.4 km/);
    expect(easy.textContent).toMatch(/58 m up/);
    expect(easy.textContent).toMatch(/Steepest 9%/);
    expect(easy.textContent).toMatch(/Gentler hills and fewer main roads/);
    expect(fast.textContent).toMatch(/9 min/);
    expect(fast.textContent).toMatch(/0\.8 km on main roads/);
    expect(screen.getByText('Start in left 2, right 3')).toBeTruthy();
    expect(screen.getByTestId('plan-map')).toBeTruthy();
  });

  it('switches route, and starts the chosen one', async () => {
    const { onStart } = setup();
    await pickCathedral();
    fireEvent.click(await screen.findByRole('button', { name: /Fastest/ }));
    expect(screen.getByRole('button', { name: /Fastest/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Head along Lindum Road')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start this ride' }));
    expect(onStart).toHaveBeenCalledWith(twoWays.fastest, 'Lincoln Cathedral');
  });

  it('shows one card when both ways are the same', async () => {
    setup({ plan: { ...twoWays, easiest: twoWays.fastest, same: true } });
    await pickCathedral();
    expect(await screen.findByText(/This is both the fastest and the easiest way/)).toBeTruthy();
    expect(screen.getByText(/0\.8 km on main roads/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Fastest/ })).toBeNull();
  });

  it('offers to start from home when GPS fails', async () => {
    setup({ locate: () => Promise.reject(new Error('no GPS')), home: true });
    await pickCathedral();
    fireEvent.click(await screen.findByRole('button', { name: 'Start from home instead' }));
    expect(await screen.findByRole('button', { name: /Easiest/ })).toBeTruthy();
  });

  it('explains when there is no way to get there', async () => {
    setup({ plan: null });
    await pickCathedral();
    expect(await screen.findByText(/Couldn't find a way to ride there/)).toBeTruthy();
  });

  it('goes back', async () => {
    const { onClose } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalled();
  });
});
