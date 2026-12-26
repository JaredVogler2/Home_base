import { openDB, type IDBPDatabase } from 'idb';

/**
 * The sentences the server made for this household — a child's name, a mission somebody typed — kept on the screen
 * that asked for them, so that each is made once and is there with no signal. They are the family's own words, so
 * they are wiped with everything else the moment the screen is unpaired or signed out (see ./store).
 *
 * They have a database of their own beside the one in ./cache: they can all be thrown away at any time and come
 * back by themselves.
 */

const DAY = 24 * 60 * 60 * 1000;
/** A sentence nobody has needed for this long is let go. A mission for Saturdays is needed again on Saturday. */
const KEEP_FOR = 30 * DAY;

export interface Sayings {
  keys(): Promise<string[]>;
  get(key: string): Promise<ArrayBuffer | null>;
  /**
   * The way to keep a sentence that is about to be asked for. Take it before asking: if the screen is wiped while
   * the sentence is on its way, the sentence is not kept.
   */
  keeping(key: string): (sound: ArrayBuffer) => Promise<void>;
  /** These are needed now; let go of any that have not been for a long time. */
  tidy(needed: readonly string[]): Promise<void>;
  wipe(): Promise<void>;
}

export function openSayings(now: () => number = Date.now): Sayings {
  let handle: Promise<IDBPDatabase> | null = null;
  const db = () =>
    (handle ??= openDB('homebase-voice', 1, {
      upgrade(database) {
        database.createObjectStore('sounds');
        // When each was last needed, apart from the sounds so that looking does not read them all.
        database.createObjectStore('needed');
      },
    }));
  const both = ['sounds', 'needed'];
  let wipes = 0;
  return {
    async keys() {
      return (await (await db()).getAllKeys('sounds')) as string[];
    },
    async get(key) {
      return ((await (await db()).get('sounds', key)) as ArrayBuffer | undefined) ?? null;
    },
    keeping(key) {
      const before = wipes;
      return async (sound) => {
        const database = await db();
        if (wipes !== before) return;
        const tx = database.transaction(both, 'readwrite');
        await Promise.all([
          tx.objectStore('sounds').put(sound, key),
          tx.objectStore('needed').put(now(), key),
          tx.done,
        ]);
      };
    },
    async tidy(needed) {
      const tx = (await db()).transaction(both, 'readwrite');
      const sounds = tx.objectStore('sounds');
      const times = tx.objectStore('needed');
      const wanted = new Set(needed);
      const [keys, values] = await Promise.all([times.getAllKeys(), times.getAll()]);
      const changes: Promise<unknown>[] = [];
      keys.forEach((key, i) => {
        const since = now() - (values[i] as number);
        if (wanted.has(key as string)) {
          if (since > DAY) changes.push(times.put(now(), key));
        } else if (since > KEEP_FOR) {
          changes.push(sounds.delete(key), times.delete(key));
        }
      });
      await Promise.all([...changes, tx.done]);
    },
    async wipe() {
      wipes++;
      const tx = (await db()).transaction(both, 'readwrite');
      await Promise.all([tx.objectStore('sounds').clear(), tx.objectStore('needed').clear(), tx.done]);
    },
  };
}

/** For a browser that keeps nothing: each sentence is kept until the page is closed. */
export function memorySayings(): Sayings {
  let sounds = new Map<string, ArrayBuffer>();
  return {
    keys: async () => [...sounds.keys()],
    get: async (key) => sounds.get(key) ?? null,
    keeping(key) {
      const these = sounds;
      return async (sound) => {
        these.set(key, sound);
      };
    },
    tidy: async () => undefined,
    wipe: async () => {
      sounds = new Map();
    },
  };
}

/** This screen's own. */
export const sayings: Sayings = typeof indexedDB === 'undefined' ? memorySayings() : openSayings();
