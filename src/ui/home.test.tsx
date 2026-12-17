import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { SwipeToStart } from './components/SwipeToStart';
import { Home } from './screens/Home';
import { defaultAppData } from '../core/appData';

afterEach(cleanup);

const knob = () => screen.getByRole('button', { name: 'Start free ride' });
const drag = (to: number) => {
  fireEvent.pointerDown(knob(), { clientX: 10, pointerId: 1, pointerType: 'mouse' });
  fireEvent.pointerMove(knob(), { clientX: 10 + to, pointerId: 1, pointerType: 'mouse' });
  fireEvent.pointerUp(knob(), { clientX: 10 + to, pointerId: 1, pointerType: 'mouse' });
};

describe('SwipeToStart', () => {
  it('starts when tapped, so VoiceOver and keyboard users can start too', () => {
    const onStart = vi.fn();
    render(<SwipeToStart label="Swipe to start free ride" onStart={onStart} />);
    fireEvent.click(knob());
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('starts when the wheel is dragged most of the way', () => {
    const onStart = vi.fn();
    render(<SwipeToStart label="Swipe to start free ride" onStart={onStart} />);
    drag(400);
    expect(onStart).toHaveBeenCalledOnce();
    // The click that follows a drag must not start a second ride.
    fireEvent.click(knob());
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('springs back without starting after a short drag', () => {
    const onStart = vi.fn();
    render(<SwipeToStart label="Swipe to start free ride" onStart={onStart} />);
    drag(60);
    fireEvent.click(knob());
    expect(onStart).not.toHaveBeenCalled();
  });

  it('shows the hint text', () => {
    render(<SwipeToStart label="Swipe to start free ride" onStart={() => {}} />);
    expect(screen.getByText('Swipe to start free ride')).toBeTruthy();
  });
});

describe('Home', () => {
  const now = new Date('2026-12-15T08:00:00');
  const props = { now, onStartRide: () => {}, onOpenMe: () => {}, onPlan: () => {}, onChange: () => {} };

  it('names the bike and its gears', () => {
    render(<Home data={defaultAppData()} {...props} />);
    expect(screen.getByRole('heading', { name: 'Crossfire 2' })).toBeTruthy();
    expect(screen.getByText(/3 × 8 gears/)).toBeTruthy();
    expect(screen.getByText('Lincoln, this morning')).toBeTruthy();
  });

  it('asks for a weight before giving a tyre pressure', () => {
    render(<Home data={defaultAppData()} {...props} />);
    expect(screen.getByText('Add your weight to get a pressure')).toBeTruthy();
  });

  it('opens the tyre check from the Tyres tile and closes it again', () => {
    const d = defaultAppData();
    render(<Home data={{ ...d, profile: { ...d.profile, riderKg: 70 } }} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Tyres/ }));
    expect(screen.getByRole('dialog', { name: 'Tyre check' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('starts a free ride from the swipe control', () => {
    const onStartRide = vi.fn();
    render(<Home data={defaultAppData()} {...props} onStartRide={onStartRide} />);
    fireEvent.click(knob());
    expect(onStartRide).toHaveBeenCalledOnce();
  });

  it('opens the route planner from the Plan a ride tile', () => {
    const onPlan = vi.fn();
    render(<Home data={defaultAppData()} {...props} onPlan={onPlan} />);
    fireEvent.click(screen.getByRole('button', { name: /Plan a ride/ }));
    expect(onPlan).toHaveBeenCalledOnce();
    expect(screen.queryByText(/later update/)).toBeNull();
  });
});
