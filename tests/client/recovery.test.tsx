import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { badgeInfo } from '../../shared/badges';
import { actionInfo, dayInfo } from '../../shared/pictures';
import { Boundary } from '../../src/app/Boundary';
import { Recovery, waitBefore } from '../../src/app/Recovery';
import { ActionPicture, DayPicture } from '../../src/art/pictures';
import { store } from '../../src/sync/store';

/**
 * A wall has nobody standing by to reload it. One thing it cannot draw must cost that thing and no more; and a
 * page it cannot draw at all must start again by itself, less and less often, without losing what was asked for.
 */

let broken = true;
function Fragile() {
  if (broken) throw new Error('cannot be drawn');
  return <p>drawn</p>;
}

const reload = vi.fn();

describe('when something cannot be drawn', () => {
  beforeEach(() => {
    broken = true;
    reload.mockReset();
    window.sessionStorage.clear();
    // React says every caught failure out loud; that is right in a browser and only noise here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(window.location, 'reload').mockImplementation(reload);
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 200 })));
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('loses that part only, says so, and tries it again when there is something new', () => {
    const onCatch = vi.fn();
    const house = (rev: number) => (
      <>
        <p>the rest of the house</p>
        <Boundary onCatch={onCatch} resetKey={rev}>
          <Fragile />
        </Boundary>
      </>
    );
    const { rerender } = render(house(1));
    expect(screen.getByText('the rest of the house')).toBeTruthy();
    expect(onCatch).toHaveBeenCalledTimes(1);
    broken = false;
    rerender(house(1));
    expect(screen.queryByText('drawn'), 'the same news is not tried twice').toBeNull();
    rerender(house(2));
    expect(screen.getByText('drawn')).toBeTruthy();
  });

  it('starts the whole page again by itself, after longer each time, and lets go of the kept copy', async () => {
    const forget = vi.spyOn(store, 'forgetSnapshot').mockResolvedValue(undefined);
    for (const fall of [1, 2, 3]) {
      reload.mockReset();
      render(
        <Recovery>
          <Fragile />
        </Recovery>,
      );
      expect(screen.getByTestId('resting').textContent).toContain('having a little rest');
      await pass(waitBefore(fall) - 100);
      expect(reload, `not yet, the ${fall}th time`).not.toHaveBeenCalled();
      await pass(200);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(forget).toHaveBeenCalledTimes(fall - 1);
      cleanup();
    }
    expect(waitBefore(2)).toBeGreaterThan(waitBefore(1));
    expect(waitBefore(99), 'and never less than every quarter of an hour').toBe(15 * 60_000);
  });

  it('does not leave the page while there is nowhere to go, and goes when there is', async () => {
    let up = false;
    vi.stubGlobal('fetch', () =>
      up ? Promise.resolve(new Response('', { status: 200 })) : Promise.reject(new TypeError('no signal')),
    );
    render(
      <Recovery>
        <Fragile />
      </Recovery>,
    );
    await pass(60_000);
    expect(reload).not.toHaveBeenCalled();
    up = true;
    await pass(31_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('begins the count again once a page has stood for two minutes', async () => {
    window.sessionStorage.setItem('homebase.falls', '4');
    broken = false;
    render(
      <Recovery>
        <Fragile />
      </Recovery>,
    );
    await pass(60_000);
    expect(window.sessionStorage.getItem('homebase.falls')).toBe('4');
    await pass(61_000);
    expect(window.sessionStorage.getItem('homebase.falls')).toBeNull();
  });
});

describe('a name this copy of the app has not heard of', () => {
  it('has a stand-in to draw and nothing that throws', () => {
    expect(dayInfo('moon-landing')).toEqual({ label: 'A picture', say: '' });
    // A name every object answers to is still not one of ours.
    expect(actionInfo('constructor').say).toBe('');
    expect(badgeInfo('badge-of-2030').say).toBe('A new badge!');
    render(
      <>
        <DayPicture id={'moon-landing' as never} labelled />
        <ActionPicture id={'juggle' as never} labelled />
      </>,
    );
    expect(document.querySelectorAll('svg')).toHaveLength(2);
  });
});
