import { useEffect, useState, type ReactNode } from 'react';
import { Tock } from '../art/guide/Tock';
import { store } from '../sync/store';
import { Boundary } from './Boundary';
import styles from './Recovery.module.css';

/**
 * What happens when a page cannot be drawn at all.
 *
 * A wall has nobody standing by to reload it, so it does that itself: Tock has a little sleep on a plain page,
 * and the app starts again — after a few seconds the first time, and less and less often while it keeps
 * happening, so that a fault only the server's next version can mend does not have the screen flashing all day.
 * From the second time on it also lets go of its kept copy of the household, in case that is what it cannot draw;
 * anything a child has asked for that has not been sent yet is kept. Once a page has stood for two minutes, the
 * count begins again.
 */

const FALLS_KEY = 'homebase.falls';
const WAITS_MS = [3_000, 15_000, 60_000, 5 * 60_000, 15 * 60_000];
const FORGET_FROM = 2;
const STEADY_MS = 2 * 60_000;
/** With no kept shell to start from, the page is only left once the server can be reached. */
const LOOK_AGAIN_MS = 30_000;

function falls(): number {
  try {
    return Number(window.sessionStorage.getItem(FALLS_KEY)) || 0;
  } catch {
    return 0;
  }
}

function setFalls(count: number): void {
  try {
    if (count === 0) window.sessionStorage.removeItem(FALLS_KEY);
    else window.sessionStorage.setItem(FALLS_KEY, String(count));
  } catch {
    // No storage: the waits do not grow, and everything else is as it was.
  }
}

/** How long to wait before starting again, the `count`th time in a row. */
export function waitBefore(count: number): number {
  return WAITS_MS[Math.min(Math.max(count, 1), WAITS_MS.length) - 1] ?? 60_000;
}

/** Whether starting again would find anything: a reload with no signal and no kept shell is a dead page. */
async function canStart(): Promise<boolean> {
  if (navigator.serviceWorker?.controller) return true;
  try {
    return (await fetch('/', { cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

async function startAgain(): Promise<boolean> {
  if (!(await canStart())) return false;
  if (falls() >= FORGET_FROM) await store.forgetSnapshot();
  window.location.reload();
  return true;
}

function Resting() {
  const [round, setRound] = useState(0);
  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(
      () => {
        void startAgain().then((started) => {
          if (!started && current) setRound((value) => value + 1);
        });
      },
      round === 0 ? waitBefore(falls()) : LOOK_AGAIN_MS,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [round]);

  const onWall = window.location.pathname.startsWith('/wall');
  return (
    <main className={styles.page} data-testid="resting">
      <div className={styles.tock} aria-hidden="true">
        <Tock pose="sleep" />
      </div>
      <h1>HOMEBASE is having a little rest</h1>
      <p>It starts again by itself in a moment. Nothing is lost.</p>
      <button type="button" onClick={() => void startAgain()} data-testid="start-again">
        Start again now
      </button>
      {!onWall && <a href="/">Back to the front door</a>}
    </main>
  );
}

function Steady({ children }: { children: ReactNode }) {
  useEffect(() => {
    const timer = window.setTimeout(() => setFalls(0), STEADY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return children;
}

export function Recovery({ children }: { children: ReactNode }) {
  return (
    <Boundary fallback={<Resting />} onCatch={() => setFalls(falls() + 1)}>
      <Steady>{children}</Steady>
    </Boundary>
  );
}
