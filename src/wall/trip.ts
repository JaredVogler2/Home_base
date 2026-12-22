import { MAX_REPORT_CHARS } from '../../shared/academy';
import { newId } from '../../shared/ids';
import { api } from '../sync/api';
import { store } from '../sync/store';

/**
 * A trip to the Training Academy and back.
 *
 * The Academy is another site. The only thing two sites can hand each other as a screen goes from one to the
 * other, without either of them talking to a server about it, is what stands after the `#` of an address: a
 * browser never sends that part anywhere. Going there, HOMEBASE puts two things in it: where the wall is, so that
 * the Academy can show a house to tap, and a number made up for this trip. Nothing about the child is in it.
 * Coming back, the Academy returns the number and, where a grown-up has switched that on in the Academy, a short
 * account of what was played there. A homecoming whose number is not the one this wall gave out is not from a trip
 * this wall sent anyone on, and whatever came with it is left unread.
 */

const TRIP_KEY = 'homebase.academy-trip';
/** A trip is over, whoever comes back from it, after this long. */
const LONGEST_MS = 6 * 60 * 60 * 1000;

interface Trip {
  id: string;
  left: number;
}

function rememberedTrip(): Trip | null {
  try {
    // Kept for the browser and not for the tab: an app on a home screen may open another site beside itself, and
    // a kiosk may start again while somebody is away.
    const trip = JSON.parse(window.localStorage.getItem(TRIP_KEY) ?? 'null') as Partial<Trip> | null;
    return typeof trip?.id === 'string' && typeof trip.left === 'number'
      ? { id: trip.id, left: trip.left }
      : null;
  } catch {
    return null;
  }
}

/** Set off: where to send the screen, with the way back in it. `url` has already been checked. */
export function setOff(url: string): string {
  const trip: Trip = { id: newId(), left: Date.now() };
  try {
    window.localStorage.setItem(TRIP_KEY, JSON.stringify(trip));
  } catch {
    // No storage: the welcome back is skipped, nothing else changes.
  }
  const way = new URLSearchParams({ back: `${window.location.origin}/wall`, trip: trip.id });
  return `${url}#${way.toString()}`;
}

export interface Homecoming {
  /** Somebody is just back from the Academy: by its house, or by the browser's own way back. */
  home: boolean;
  /** What the Academy sent home with them, as it came; null if nothing. The server says what of it is any use. */
  report: unknown;
}

/** Who is just home, and with what. It says so once: the next time it is asked, nobody is. */
export function comingHome(): Homecoming {
  const trip = rememberedTrip();
  try {
    window.localStorage.removeItem(TRIP_KEY);
  } catch {
    // Nothing was remembered.
  }
  const brought = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (brought.has('trip')) {
    // Read once, and not left standing in the address.
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', pathname + search);
  }
  const home = trip !== null && Date.now() - trip.left < LONGEST_MS;
  return { home, report: home && brought.get('trip') === trip.id ? readReport(brought.get('played')) : null };
}

function readReport(played: string | null): unknown {
  if (played === null || played.length > MAX_REPORT_CHARS) return null;
  try {
    return JSON.parse(played) as unknown;
  } catch {
    return null;
  }
}

/**
 * Hand what came home to the server. If it does not get through, nothing is said and nothing is kept: the Academy
 * sends the last two weeks every time, so the next homecoming brings it again.
 */
export async function handIn(report: unknown): Promise<void> {
  try {
    await api('POST', '/academy/arrive', { report });
    await store.sync();
  } catch {
    // The next trip brings it again.
  }
}
