import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WallContext, type Wall } from '../../src/wall/context';
import { useFamilyCalendar } from '../../src/wall/familyCalendar';

/** The button that opens the display's own calendar: what it asks for, and what is said when nothing comes. */

const LINK = 'intent:#Intent;component=com.example.calendar/.Main;end';
const go = vi.fn();
const tell = vi.fn();

function Button() {
  const open = useFamilyCalendar();
  return open ? <button onClick={open}>calendar</button> : <p>no button</p>;
}

function wallWith(calendarApp: string | null) {
  const wall = { view: { household: { settings: { wall: { calendarApp } } } }, sound: vi.fn(), tell };
  return render(
    <WallContext.Provider value={wall as unknown as Wall}>
      <Button />
    </WallContext.Provider>,
  );
}

describe('the button to the family’s own calendar', () => {
  beforeEach(() => {
    go.mockReset();
    tell.mockReset();
    vi.useFakeTimers();
    vi.spyOn(window.location, 'assign').mockImplementation(go);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const tap = () => fireEvent.click(screen.getByRole('button'));
  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('is not there until a grown-up has said which app it is', () => {
    wallWith(null);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks the display for that app and nothing else, once however often it is tapped', () => {
    wallWith('com.example.calendar/.Main');
    tap();
    tap();
    expect(go.mock.calls).toEqual([[LINK]]);
  });

  it('says so when nothing opened, and can be tapped again', async () => {
    wallWith('com.example.calendar/.Main');
    tap();
    await pass(5_000);
    expect(tell.mock.calls).toEqual([
      ['The calendar did not open. A grown-up can open it by hand.', 'sleep'],
    ]);
    tap();
    expect(go).toHaveBeenCalledTimes(2);
  });

  it('says nothing behind a calendar that did open, whichever sign of it the display gives', async () => {
    wallWith('com.example.calendar/.Main');
    tap();
    fireEvent.blur(window);
    await pass(5_000);
    tap();
    fireEvent(document, new Event('visibilitychange'));
    await pass(5_000);
    tap();
    vi.mocked(document.hasFocus).mockReturnValue(false);
    await pass(5_000);
    expect(go).toHaveBeenCalledTimes(3);
    expect(tell).not.toHaveBeenCalled();
  });

  it('says nothing about it once the wall has gone on to something else', async () => {
    const wall = wallWith('com.example.calendar/.Main');
    tap();
    wall.unmount();
    await pass(5_000);
    expect(tell).not.toHaveBeenCalled();
  });
});
