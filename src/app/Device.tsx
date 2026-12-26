import { useEffect, useState } from 'react';
import { DEFAULT_SPEAKER, spoken } from '../../shared/voice';
import { unlockSound } from '../wall/sound';
import { audition, findSaying, type Source } from '../wall/voice/voice';
import styles from './Studio.module.css';

/**
 * What this screen says about itself: its size, its sharpness, its browser, whether Tock can be heard on it. For
 * the day HOMEBASE is first opened on the real wall display — read it, write it down in docs/DEVICE-CHECKLIST.md.
 * Nothing here is sent anywhere; it is only shown.
 */

interface Facts {
  [name: string]: string;
}

function gather(): Facts {
  const nav = navigator as Navigator & { deviceMemory?: number; standalone?: boolean };
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    'The page is (CSS pixels)': `${window.innerWidth} × ${window.innerHeight}`,
    'Sharpness (device pixel ratio)': String(window.devicePixelRatio),
    'So the page draws at (real pixels)': `${Math.round(window.innerWidth * window.devicePixelRatio)} × ${Math.round(
      window.innerHeight * window.devicePixelRatio,
    )}`,
    'The whole screen is (CSS pixels)': `${window.screen.width} × ${window.screen.height}`,
    'Which way up': window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
    'Fingers it can feel at once': String(navigator.maxTouchPoints),
    'Memory it reports (GB)': nav.deviceMemory ? String(nav.deviceMemory) : 'does not say',
    'Processor threads': String(navigator.hardwareConcurrency ?? 'does not say'),
    'Opened as an installed app':
      window.matchMedia('(display-mode: standalone)').matches || nav.standalone ? 'yes' : 'no',
    'Asks for less motion': motion ? 'yes' : 'no',
    'Can keep the screen awake (wake lock)': 'wakeLock' in navigator ? 'yes' : 'no',
    'Can keep the app for offline use': 'serviceWorker' in navigator ? 'yes' : 'no',
    'Can play sound': 'AudioContext' in window ? 'yes' : 'no',
    'Is online, by its own account': navigator.onLine ? 'yes' : 'no',
    Browser: navigator.userAgent,
  };
}

const FOUND: Record<Source, string> = {
  app: 'came with the app',
  screen: 'kept on this screen',
  server: 'made just now by the server',
};

export function Device() {
  const [facts, setFacts] = useState<Facts>(() => gather());
  const [shell, setShell] = useState('looking…');
  const [frames, setFrames] = useState<string>('measuring…');
  const [covered, setCovered] = useState('not since this page was opened');
  const [heard, setHeard] = useState('not tried yet');

  useEffect(() => {
    const again = () => setFacts(gather());
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);

  useEffect(() => {
    let current = true;
    if (!('caches' in window)) {
      setShell('this browser keeps nothing');
      return;
    }
    void caches
      .keys()
      .then(async (names) => {
        const mine = names.filter((name) => name.startsWith('homebase-shell-'));
        const first = mine[0];
        const count = first ? (await (await caches.open(first)).keys()).length : 0;
        if (current)
          setShell(
            first
              ? `${count} files kept (${first})`
              : 'not installed (it is only installed from the built app, over https)',
          );
      })
      .catch(() => {
        if (current) setShell('could not look');
      });
    return () => {
      current = false;
    };
  }, []);

  // Whether this browser says so when something covers the page: the display's screen saver, its Calendar
  // Mode, another app. The house holds still and stops asking for news while it is told it is hidden, so it
  // matters whether this display tells it. Open this page, let the thing cover it, come back and read the line.
  useEffect(() => {
    let since: number | null = document.visibilityState === 'hidden' ? Date.now() : null;
    const look = () => {
      if (document.visibilityState === 'hidden') {
        since = Date.now();
      } else if (since !== null) {
        const seconds = Math.round((Date.now() - since) / 1000);
        const long = seconds < 90 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`;
        setCovered(`yes: for ${long}, until ${new Date().toLocaleTimeString()}`);
        since = null;
      }
    };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  // How evenly this screen can draw: sixty frames, timed.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const gaps: number[] = [];
    let handle = requestAnimationFrame(function tick(now) {
      gaps.push(now - last);
      last = now;
      frame += 1;
      if (frame < 90) handle = requestAnimationFrame(tick);
      else {
        const used = gaps.slice(10).sort((a, b) => a - b);
        const middle = used[Math.floor(used.length / 2)] ?? 0;
        const slow = used[Math.floor(used.length * 0.95)] ?? 0;
        setFrames(
          `${(1000 / middle).toFixed(0)} frames a second; slowest of twenty takes ${slow.toFixed(1)} ms`,
        );
      }
    });
    return () => cancelAnimationFrame(handle);
  }, []);

  /** Have Tock say something here, and say how it went: where the sentence came from and how long that took. */
  const speak = async (words: string) => {
    // Before anything is waited for, while this is still a tap.
    unlockSound();
    setHeard('…');
    const asked = performance.now();
    const found = await findSaying(spoken(words), DEFAULT_SPEAKER);
    const seconds = ((performance.now() - asked) / 1000).toFixed(1);
    if (!found) {
      setHeard(`“${words}” could not be had (${seconds} s)`);
      return;
    }
    const played = await audition(words, { speaker: DEFAULT_SPEAKER, pace: 'steady' });
    setHeard(
      `“${words}” ${FOUND[found.from]}, after ${seconds} s${played ? '' : ', but this browser would not play it'}`,
    );
  };

  return (
    <section className={styles.sheet} data-sheet="device">
      <h2>This screen</h2>
      <p>Nothing on this page is sent anywhere. Copy what you need into the device checklist.</p>
      <table className={styles.facts} data-testid="device-facts">
        <tbody>
          {Object.entries({
            ...facts,
            'Kept for offline use': shell,
            'Drawing speed, at rest': frames,
            'Hidden just now (told by the browser)': covered,
            'Tock’s voice': heard,
          }).map(([name, value]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 style={{ marginTop: 24 }}>Tock’s voice here</h2>
      <p>
        Press each and listen. The first comes with the app. The second is new every time, so the server has
        to make it, as it does for a child’s name; that needs this screen to be paired. The line above says
        how each went.
      </p>
      <p>
        <button
          type="button"
          className={styles.toggle}
          onClick={() => void speak('Shoes go in the basket.')}
          data-testid="voice-recorded"
        >
          Say something he knows
        </button>{' '}
        <button
          type="button"
          className={styles.toggle}
          onClick={() => {
            const now = new Date();
            void speak(`Now it is ${now.getMinutes()} minutes and ${now.getSeconds()} seconds past.`);
          }}
          data-testid="voice-made"
        >
          Say something new
        </button>
      </p>
      <p>
        To choose his voice: on your phone, <em>Family → The wall → Whose voice he has</em>.
      </p>
    </section>
  );
}
