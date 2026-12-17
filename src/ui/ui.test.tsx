import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { GearSheet } from './components/GearSheet';
import { GearDial } from './components/GearDial';
import { TyreGauge } from './components/TyreGauge';
import { ActiveRide, RideDone, formatDuration } from './screens/Ride';
import { Me } from './screens/Me';
import { rideBanners } from './rideBanners';
import type { RideView } from './rideSession';
import { DEFAULT_BIKE } from '../core/gears';
import { defaultAppData } from '../core/appData';

afterEach(cleanup);

const noMap = () => <div data-testid="map" />;

const baseView: RideView = {
  gear: { left: 2, right: 4 },
  output: null,
  lastSaid: null,
  wake: 'on',
  speechOk: true,
  gpsError: null,
  hillDataOk: true,
  elapsedS: 0,
  distanceM: 0,
  climbM: 0,
  route: null,
};

describe('ride banners', () => {
  it('shows nothing when everything works', () => {
    expect(rideBanners(baseView)).toEqual([]);
  });

  it('tells the rider to set Auto-Lock to Never when wake lock fails', () => {
    for (const wake of ['failed', 'unsupported'] as const) {
      expect(rideBanners({ ...baseView, wake })[0]).toMatch(/Auto-Lock to Never.*Display & Brightness/);
    }
  });

  it('warns when speech is unavailable but keeps the gear card', () => {
    render(<ActiveRide view={{ ...baseView, speechOk: false }} bike={DEFAULT_BIKE} grid={null} onGear={vi.fn()} onEnd={vi.fn()} renderMap={noMap} />);
    expect(screen.getByRole('status').textContent).toMatch(/Spoken tips aren't available/);
    expect(screen.getByLabelText(/Current gear left 2, right 4/)).toBeTruthy();
  });

  it('warns when off the Lincoln map, location is denied, or hill data is missing', () => {
    const b = rideBanners({
      ...baseView,
      gpsError: 'denied',
      hillDataOk: false,
      output: { status: 'offMap' },
    });
    expect(b.join(' ')).toMatch(/Location is off/);
    expect(b.join(' ')).toMatch(/Hill data didn't load/);
    expect(b.join(' ')).toMatch(/outside the Lincoln map/);
  });
});

describe('ride screen with map', () => {
  const props = { bike: DEFAULT_BIKE, grid: null, onGear: vi.fn(), onEnd: vi.fn(), renderMap: noMap };

  it('shows the next direction on a planned route', () => {
    const route = { destination: 'Lincoln Cathedral', next: 'Turn left onto Pottergate', nextKind: 'left' as const, distanceM: 124, offRoute: false, arrived: false };
    render(<ActiveRide view={{ ...baseView, route }} {...props} />);
    const nav = screen.getByRole('region', { name: 'Directions' });
    expect(nav.textContent).toMatch(/120 m/);
    expect(nav.textContent).toMatch(/Turn left onto Pottergate/);
  });

  it('says when you are off the route, and when you have arrived', () => {
    const route = { destination: 'Lincoln Cathedral', next: null, nextKind: null, distanceM: null, offRoute: true, arrived: false };
    const { unmount } = render(<ActiveRide view={{ ...baseView, route }} {...props} />);
    expect(screen.getByText(/Off the route/)).toBeTruthy();
    unmount();
    render(<ActiveRide view={{ ...baseView, route: { ...route, offRoute: false, arrived: true } }} {...props} />);
    expect(screen.getByText(/You've arrived at Lincoln Cathedral/)).toBeTruthy();
  });

  it('shows no directions on a free ride', () => {
    render(<ActiveRide view={baseView} {...props} />);
    expect(screen.queryByRole('region', { name: 'Directions' })).toBeNull();
  });

  it('puts the map behind a gear card showing the gear as "L2 · R4"', () => {
    render(<ActiveRide view={baseView} {...props} />);
    expect(screen.getByTestId('map')).toBeTruthy();
    expect(screen.getByText('L2 · R4')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Current gear/ })).toBeNull(); // the old dial is gone
  });

  it('says what is coming and which gear to change to', () => {
    const view: RideView = {
      ...baseView,
      gear: { left: 2, right: 4 },
      output: { status: 'ok', upcoming: { gear: { left: 1, right: 1 }, distanceM: 64, kind: 'climb' } },
    };
    render(<ActiveRide view={view} {...props} />);
    expect(screen.getByText('Hill in 60 m: change left to 1, then right to 1')).toBeTruthy();
    expect(screen.getByLabelText('Current gear left 2, right 4')).toBeTruthy();
  });

  it('names only the lever you need to move, and shows the new number', () => {
    const view: RideView = {
      ...baseView,
      gear: { left: 2, right: 4 },
      output: { status: 'ok', upcoming: { gear: { left: 2, right: 1 }, distanceM: 64, kind: 'climb' } },
    };
    render(<ActiveRide view={view} {...props} />);
    expect(screen.getByText('Hill in 60 m: change right to 1')).toBeTruthy();
    expect(screen.getByTestId('target-right').textContent).toBe('1');
    expect(screen.queryByTestId('target-left')).toBeNull();
  });

  it('never tells you to change to the gear you are already in', () => {
    const inGear = (kind: 'climb' | 'downhill' | 'easier', distanceM: number): RideView => ({
      ...baseView,
      gear: { left: 2, right: 1 },
      output: { status: 'ok', upcoming: { gear: { left: 2, right: 1 }, distanceM, kind } },
    });
    render(<ActiveRide view={inGear('climb', 64)} {...props} />);
    expect(screen.getByText("Hill in 60 m. You're in the right gear")).toBeTruthy();
    cleanup();
    render(<ActiveRide view={inGear('climb', 10)} {...props} />);
    expect(screen.getByText("You're in the right gear")).toBeTruthy();
    expect(screen.queryByText(/Change now/)).toBeNull();
    cleanup();
    render(<ActiveRide view={inGear('downhill', 120)} {...props} />);
    expect(screen.getByText("Downhill in 120 m. You're in the right gear")).toBeTruthy();
  });

  it('keeps both ride buttons and shows the map credits', () => {
    render(<ActiveRide view={baseView} {...props} />);
    expect(screen.getByRole('button', { name: "I'm in a different gear" })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End ride' })).toBeTruthy();
    expect(screen.getByText(/© OpenStreetMap contributors/)).toBeTruthy();
    expect(screen.getByText(/Contains OS data © Crown copyright and database right/)).toBeTruthy();
  });
});

describe('ride screen look', () => {
  const props = { bike: DEFAULT_BIKE, grid: null, onGear: vi.fn(), onEnd: vi.fn(), renderMap: noMap };
  const p = { e: 497000, n: 371000 };

  it('shows a spinning-wheel loader while it finds GPS', () => {
    render(<ActiveRide view={baseView} {...props} />);
    expect(screen.getByText('Finding your GPS…')).toBeTruthy();
    cleanup();
    render(<ActiveRide view={{ ...baseView, output: { status: 'noHeading', point: p } }} {...props} />);
    expect(screen.queryByText('Finding your GPS…')).toBeNull();
  });

  it('makes "Change now" stand out', () => {
    const view: RideView = {
      ...baseView,
      output: { status: 'ok', point: p, upcoming: { gear: { left: 1, right: 1 }, distanceM: 10, kind: 'climb' } },
    };
    render(<ActiveRide view={view} {...props} />);
    expect(screen.getByText('Change now: left to 1, then right to 1').className).toMatch(/change-now/);
  });

  it('draws the next 250 m of hill on the card', () => {
    const profile = [0, 125, 250].map((d) => ({ d, h: 10 + d / 25, slopePct: 4, p }));
    render(<ActiveRide view={{ ...baseView, output: { status: 'ok', point: p, profile } }} {...props} />);
    expect(screen.getByText('250 m ahead')).toBeTruthy();
    expect(document.querySelectorAll('.strip-shape')).toHaveLength(2);
  });
});

describe('ride saved', () => {
  it('shows the ride and goes back home', () => {
    const onDone = vi.fn();
    const ride = { id: 'r1', startedAt: '2026-12-15T09:00:00Z', durationS: 754, distanceM: 4200, climbM: 46 };
    render(<RideDone ride={ride} onDone={onDone} />);
    expect(screen.getByRole('heading', { name: 'Ride saved' })).toBeTruthy();
    expect(screen.getByText('4.2')).toBeTruthy();
    expect(screen.getByText('12:34')).toBeTruthy();
    expect(screen.getByText('46 m')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe('battery saver', () => {
  it('is a switch on the Me screen that saves the choice', () => {
    const onChange = vi.fn();
    render(<Me data={defaultAppData()} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: /Battery saver/ });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ settings: { batterySaver: true } }));
  });

  it('is handed to the ride map', () => {
    const seen: boolean[] = [];
    render(
      <ActiveRide
        view={baseView}
        bike={DEFAULT_BIKE}
        grid={null}
        batterySaver
        onGear={vi.fn()}
        onEnd={vi.fn()}
        renderMap={(m) => {
          seen.push(m.batterySaver);
          return <div />;
        }}
      />,
    );
    expect(seen.at(-1)).toBe(true);
  });
});

describe('gear sheet', () => {
  const open = (current = { left: 2, right: 4 }) => {
    const pick = vi.fn();
    render(<GearSheet bike={DEFAULT_BIKE} current={current} onPick={pick} onClose={vi.fn()} />);
    return pick;
  };

  it('has a row for each lever with the current gear picked', () => {
    open();
    for (const n of [1, 2, 3]) expect(screen.getByRole('button', { name: `Left ${n}` })).toBeTruthy();
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) expect(screen.getByRole('button', { name: `Right ${n}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Left 2', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Right 4', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Set left 2, right 4' })).toBeTruthy();
  });

  it('changes either lever and only saves when you tap Set', () => {
    const pick = open();
    fireEvent.click(screen.getByRole('button', { name: 'Left 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Right 3' }));
    expect(pick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Set left 1, right 3' }));
    expect(pick).toHaveBeenCalledWith({ left: 1, right: 3 });
  });

  it('locks right gears that would cross the chain with the left you picked', () => {
    open();
    expect(screen.queryAllByRole('button', { name: /chain is crossed/ })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Left 1' }));
    const locked = screen.getAllByRole('button', { name: /chain is crossed/ });
    expect(locked.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Right 7: avoid with left 1, chain is crossed',
      'Right 8: avoid with left 1, chain is crossed',
    ]);
    for (const b of locked) expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it('explains a crossed pair instead of saving it', () => {
    const pick = open({ left: 2, right: 8 });
    fireEvent.click(screen.getByRole('button', { name: 'Left 1' }));
    expect(screen.getByText(/Left 1 with right 8 crosses the chain/)).toBeTruthy();
    const set = screen.getByRole('button', { name: 'Set left 1, right 8' }) as HTMLButtonElement;
    expect(set.disabled).toBe(true);
    fireEvent.click(set);
    expect(pick).not.toHaveBeenCalled();
  });
});

describe('gear dial', () => {
  it('describes the current and coming gear for VoiceOver', () => {
    render(<GearDial gear={{ left: 2, right: 5 }} rearCount={8} frontCount={3} target={{ gear: { left: 1, right: 3 }, kind: 'climb' }} />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Current gear left 2, right 5. Coming up: left 1, right 3.',
    );
  });
});

describe('tyre check', () => {
  it('shows the gauge result', () => {
    render(<TyreGauge psi={55} minPsi={40} maxPsi={70} />);
    expect(screen.getByText('Pump to 55 PSI')).toBeTruthy();
  });

  it('works out 55 PSI dry and 50 PSI wet for an 80 kg rider on the Me screen', () => {
    const data = defaultAppData();
    data.profile.riderKg = 80;
    data.profile.tyreMaxPsi = 70;
    render(<Me data={data} onChange={vi.fn()} />);
    expect(screen.getByText('Pump to 55 PSI')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /wet/i }));
    expect(screen.getByText('Pump to 50 PSI')).toBeTruthy();
  });

  it('asks for weight before giving a pressure', () => {
    render(<Me data={defaultAppData()} onChange={vi.fn()} />);
    expect(screen.getByText('Enter your weight to see a pressure')).toBeTruthy();
  });
});

describe('bike setup', () => {
  it('shows the typical-values warning until checked', () => {
    const onChange = vi.fn();
    render(<Me data={defaultAppData()} onChange={onChange} />);
    expect(screen.getByText('Crossfire 2 shop spec — please check')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: "I've checked these numbers" }));
    expect(onChange.mock.calls[0]![0].bike.verified).toBe(true);
  });

  it('flips the rear numbering when right 8 is the easy end', () => {
    const onChange = vi.fn();
    render(<Me data={defaultAppData()} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Right 8' }));
    expect(onChange.mock.calls[0]![0].bike.rear).toEqual([11, 13, 15, 18, 21, 24, 28, 34]);
  });
});

describe('tyre range check', () => {
  it('asks the rider to check the sidewall until they confirm', () => {
    const onChange = vi.fn();
    render(<Me data={defaultAppData()} onChange={onChange} />);
    expect(screen.getByText('Check your tyre sidewall')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'My tyre says this' }));
    expect(onChange.mock.calls[0]![0].profile.tyreRangeChecked).toBe(true);
  });
});

describe('Crossfire 2 check', () => {
  it('switches to the 11–32 cassette when the biggest cog says 32', () => {
    const onChange = vi.fn();
    render(<Me data={defaultAppData()} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'It says 32' }));
    expect(onChange.mock.calls[0]![0].bike.rear).toEqual([32, 28, 24, 21, 18, 15, 13, 11]);
  });

  it('sets the wheel size from the tyre size', () => {
    const onChange = vi.fn();
    render(<Me data={defaultAppData()} onChange={onChange} />);
    const select = screen.getByLabelText('Tyre size') as HTMLSelectElement;
    expect(select.value).toBe('700×40c');
    fireEvent.change(select, { target: { value: '700×42c' } });
    expect(onChange.mock.calls[0]![0].bike.wheelCircumferenceM).toBe(2.224);
  });
});

describe('gear guide', () => {
  it('lists every allowed gear with its speed at a comfortable pedalling pace', () => {
    render(<Me data={defaultAppData()} onChange={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Gear guide' })).toBeTruthy();
    expect(screen.getByText('L1 · R1')).toBeTruthy();
    expect(screen.getByText('7.6 km/h')).toBeTruthy();
    expect(screen.getAllByRole('listitem', { name: /^Left \d, right \d/ })).toHaveLength(20);
  });
});

describe('About', () => {
  it('shows the OS and OpenStreetMap attributions', () => {
    render(<Me data={defaultAppData()} onChange={vi.fn()} />);
    expect(screen.getByText(/Contains OS data © Crown copyright and database right/)).toBeTruthy();
    expect(screen.getByText('© OpenStreetMap contributors')).toBeTruthy();
  });
});

describe('formatDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});
