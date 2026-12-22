import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comingHome, setOff } from '../../src/wall/trip';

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
    expect(comingHome().home).toBe(true);
    expect(window.location.pathname + window.location.hash).toBe('/wall');
    expect(comingHome().home).toBe(false);
  });

  it('welcomes a child who came back by the browser’s own way back', () => {
    setOff('https://academy.example/');
    vi.advanceTimersByTime(30 * 60_000);
    expect(comingHome().home).toBe(true);
  });

  it('says nothing to a wall that is simply being opened, or opened again the next day', () => {
    expect(comingHome().home).toBe(false);
    setOff('https://academy.example/');
    vi.advanceTimersByTime(7 * 60 * 60_000);
    expect(comingHome().home).toBe(false);
  });

  const played = JSON.stringify({ v: 1, players: [] });
  const homeWith = (trip: string, report: string) =>
    window.history.replaceState(
      null,
      '',
      `/wall#${new URLSearchParams({ trip, played: report }).toString()}`,
    );

  it('hands on what the Academy sent home, once', () => {
    const trip = partsOf(setOff('https://academy.example/')).brought.get('trip')!;
    homeWith(trip, played);
    expect(comingHome()).toEqual({ home: true, report: { v: 1, players: [] } });
    expect(window.location.hash).toBe('');
    expect(comingHome()).toEqual({ home: false, report: null });
  });

  it('leaves unread whatever comes with a number this wall did not give out, or with no trip at all', () => {
    homeWith('somebody-elses-trip', played);
    expect(comingHome()).toEqual({ home: false, report: null });
    setOff('https://academy.example/');
    homeWith('somebody-elses-trip', played);
    expect(comingHome().report).toBeNull();
    expect(window.location.hash).toBe('');
  });

  it('is not troubled by an account that is not one, or is far too long', () => {
    for (const report of ['{"v":1', 'x'.repeat(100_000)]) {
      const trip = partsOf(setOff('https://academy.example/')).brought.get('trip')!;
      homeWith(trip, report);
      expect(comingHome()).toEqual({ home: true, report: null });
    }
  });
});
