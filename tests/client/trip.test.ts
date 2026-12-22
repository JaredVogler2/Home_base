import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cameHome, setOff } from '../../src/wall/trip';

/** The boat trip to the Academy: what it takes with it, and who is welcomed home. */
describe('a trip to the Academy', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/wall');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-03T16:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  const partsOf = (address: string) => {
    const url = new URL(address);
    return { page: url.origin + url.pathname + url.search, brought: new URLSearchParams(url.hash.slice(1)) };
  };

  it('takes the way back and a made-up number, after the # where no server is sent it, and nothing else', () => {
    const { page, brought } = partsOf(setOff('https://academy.example/'));
    expect(page).toBe('https://academy.example/');
    expect([...brought.keys()].sort()).toEqual(['back', 'trip']);
    expect(brought.get('back')).toBe(`${window.location.origin}/wall`);
    expect(partsOf(setOff('https://academy.example/')).brought.get('trip')).not.toBe(brought.get('trip'));
  });

  it('welcomes a child home once, and leaves nothing in the address', () => {
    const trip = partsOf(setOff('https://academy.example/')).brought.get('trip')!;
    window.history.replaceState(null, '', `/wall#trip=${trip}`);
    expect(cameHome()).toBe(true);
    expect(window.location.pathname + window.location.hash).toBe('/wall');
    expect(cameHome()).toBe(false);
  });

  it('welcomes a child who came back by the browser’s own way back', () => {
    setOff('https://academy.example/');
    vi.advanceTimersByTime(30 * 60_000);
    expect(cameHome()).toBe(true);
  });

  it('says nothing to a wall that is simply being opened, or opened again the next day', () => {
    expect(cameHome()).toBe(false);
    setOff('https://academy.example/');
    vi.advanceTimersByTime(7 * 60 * 60_000);
    expect(cameHome()).toBe(false);
  });
});
