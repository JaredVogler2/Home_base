import type { SpeakerId } from '../../../shared/voice';
import { asHeard } from './lines';

/**
 * The sentences that came with the app.
 *
 * Each speaker is two files: one MP3 with every sentence in it, one after another (it plays from end to end in
 * anything, for whoever wants to listen through it), and a list of where in it each sentence is. A sentence on its
 * own is a slice of that file. The wall fetches the file once and then has all of them, with or without a signal.
 */

/** Where each sentence is: how far in, how long (both in bytes), and which saying of it was chosen. */
export type RecordingIndex = Record<string, [from: number, length: number, seed: number]>;

const INDEXES = import.meta.glob<RecordingIndex>('../../assets/voice/*.json', { import: 'default' });
const FILES = import.meta.glob<string>('../../assets/voice/*.mp3', {
  query: '?url',
  import: 'default',
  eager: true,
});

interface Recordings {
  has(sentence: string): boolean;
  /** The sentence as an MP3; null when it is not one of these. */
  get(sentence: string): Promise<ArrayBuffer | null>;
}

const opened = new Map<SpeakerId, Promise<Recordings>>();

async function open(speaker: SpeakerId): Promise<Recordings> {
  const index = await INDEXES[`../../assets/voice/${speaker}.json`]?.();
  const file = FILES[`../../assets/voice/${speaker}.mp3`];
  if (!index || !file) throw new Error(`no recordings of ${speaker}`);
  const places = new Map(Object.entries(index).map(([sentence, place]) => [asHeard(sentence), place]));
  let whole: Promise<ArrayBuffer> | null = null;
  // Two megabytes or so: behind whatever the screen needs in order to be drawn.
  const fetched = () =>
    (whole ??= fetch(file, { priority: 'low' })
      .then((response) => {
        if (!response.ok) throw new Error(`recordings: ${response.status}`);
        return response.arrayBuffer();
      })
      .catch((error: unknown) => {
        whole = null;
        throw error;
      }));
  // On its way before anybody asks. If it does not come, the next sentence asked for tries again.
  void fetched().catch(() => undefined);
  return {
    has: (sentence) => places.has(asHeard(sentence)),
    get: async (sentence) => {
      const place = places.get(asHeard(sentence));
      return place ? (await fetched()).slice(place[0], place[0] + place[1]) : null;
    },
  };
}

export function recordingsOf(speaker: SpeakerId): Promise<Recordings> {
  let recordings = opened.get(speaker);
  if (!recordings) {
    recordings = open(speaker);
    recordings.catch(() => opened.delete(speaker));
    opened.set(speaker, recordings);
  }
  return recordings;
}
