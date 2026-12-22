import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { awayMs, stayAwake, touched } from '../../src/lib/presence';
import { GentleTimer } from '../../src/wall/scenes/GentleTimer';

/**
 * Whether anybody is here. The wall goes home after a minute and a half untouched; two minutes of teeth are two
 * minutes untouched. A timer that is running has to count as somebody.
 */
describe('whether anybody is here', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-03T08:00:00Z'));
    touched();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));

  it('counts from the last touch', () => {
    pass(30);
    expect(awayMs()).toBe(30_000);
    touched();
    expect(awayMs()).toBe(0);
  });

  it('counts nobody as away while something holds the wall, and from its end after that', () => {
    const release = stayAwake(120_000);
    pass(119);
    expect(awayMs()).toBe(0);
    pass(31);
    expect(awayMs()).toBe(30_000);
    release();
    expect(awayMs(), 'letting go late changes nothing').toBe(30_000);
  });

  it('counts from the moment something was let go of early, once', () => {
    const release = stayAwake(120_000);
    pass(20);
    release();
    pass(10);
    expect(awayMs()).toBe(10_000);
    release();
    expect(awayMs()).toBe(10_000);
  });

  it('a running mission timer holds the wall until it is full, and lets go when its sheet is closed', () => {
    const { unmount } = render(<GentleTimer seconds={120} onDone={() => undefined} />);
    pass(60);
    expect(awayMs(), 'a timer nobody has started holds nothing').toBe(60_000);

    fireEvent.click(screen.getByTestId('mission-timer'));
    pass(110);
    expect(awayMs()).toBe(0);
    pass(40);
    expect(screen.getByTestId('mission-timer').getAttribute('data-state')).toBe('full');
    expect(awayMs(), 'counted from the end of the timer').toBe(30_000);

    fireEvent.click(screen.getByTestId('mission-timer'));
    pass(10);
    unmount();
    pass(15);
    expect(awayMs()).toBe(15_000);
  });
});
