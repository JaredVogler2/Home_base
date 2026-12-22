import { useEffect, useRef } from 'react';
import { useWall } from './context';

/**
 * Opening the display's own calendar.
 *
 * A web page cannot start another app by itself. Fully Kiosk can do it for one: with its "Open Other URL Schemes"
 * switched on, a link that begins `intent:` and names an app opens that app. That is all that is used here. Fully
 * also has a way for a page to give it orders directly, but it hands the whole device to every page Fully shows,
 * and one button is not worth that.
 *
 * Nothing tells the page whether the link was understood. If the wall is still in front a few seconds later, it was
 * not, and the wall says so.
 */

const STILL_HERE_MS = 3_000;

export function calendarLink(app: string): string {
  return `intent:#Intent;component=${app};end`;
}

/** What opens the family's calendar on this display; null where no grown-up has said which app it is. */
export function useFamilyCalendar(): (() => void) | null {
  const wall = useWall();
  const app = wall.view.household.settings.wall.calendarApp;
  const stopWatching = useRef<(() => void) | null>(null);
  useEffect(() => () => stopWatching.current?.(), []);
  if (!app) return null;

  return () => {
    // Asked for already, and still on its way.
    if (stopWatching.current) return;
    wall.sound('open');
    stopWatching.current = watchForLeaving((left) => {
      stopWatching.current = null;
      if (!left) wall.tell('The calendar did not open. A grown-up can open it by hand.', 'sleep');
    });
    window.location.assign(calendarLink(app));
  };
}

/** Whether something else came to the front. Either sign is enough: which of them a display gives is its own affair. */
function watchForLeaving(done: (left: boolean) => void): () => void {
  let left = false;
  const leave = () => {
    left = true;
  };
  window.addEventListener('blur', leave);
  document.addEventListener('visibilitychange', leave);
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener('blur', leave);
    document.removeEventListener('visibilitychange', leave);
  };
  const timer = window.setTimeout(() => {
    stop();
    done(left || document.visibilityState === 'hidden' || !document.hasFocus());
  }, STILL_HERE_MS);
  return stop;
}
