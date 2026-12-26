import { DEFAULT_SPEAKER, type SpeakerId } from '../../../shared/voice';
import type { HouseholdSettings } from '../../../shared/settings';
import { sayings, type Sayings } from '../../sync/sayings';
import { deviceSound } from '../sound';
import { sentencesOf, type Line } from './lines';
import { recordingsOf } from './recordings';
import { stretch } from './stretch';

/**
 * Tock's voice on this screen.
 *
 * It only talks: nothing is ever listened to. Every sentence is a recording of the same voice, and it is looked for
 * in the nearest place first: among those that came with the app, then among those this screen has kept, and last
 * from HOMEBASE's own server, which makes it and forgets it. What this household's own words need is got ready in
 * the background, so that a child's name is there before anybody taps it.
 *
 * Everything he says is also on the screen in words, so a sentence that cannot be had in good time is left out
 * rather than waited for. He is quiet when the family has switched the voice off and during quiet hours, and he
 * never talks over himself: a new line replaces the one being said.
 */

export type VoiceSettings = HouseholdSettings['voice'];

/** How fast he speaks, beside how he was recorded: unhurried, at about 150 words a minute. */
const PACES: Record<VoiceSettings['pace'], number> = { slow: 0.84, steady: 1, quick: 1.16 };

/**
 * How long a line may take to begin before it is too late to be worth saying: for its sentences to be found, and for
 * the device's sound to start, which can take a moment the first time (and without a touch it never does).
 */
const PATIENCE_MS = 4_000;
/** The breath between one sentence and the next, in seconds, beside the little that is in the recordings. */
const BREATH = 0.12;
/** How many sentences are held ready to play. */
const READY = 40;

/** Between one sentence made in the background and the next: the server has other things to do. */
const BETWEEN_MS = 400;
/** Before trying the server again: when it has no voice, when it could not be reached, after one bad sentence. */
const NO_VOICE_MS = 60 * 60_000;
const NO_ANSWER_MS = 60_000;

export class NoSaying extends Error {
  constructor(
    /** `never`: this sentence. `later`: anything, for `ms`. */
    readonly when: 'never' | 'later',
    readonly ms = 0,
  ) {
    super(`no saying (${when})`);
  }
}

export interface Surroundings {
  /** The device's sound; null where there is none. Making it start is up to whoever asks. */
  audio(): AudioContext | null;
  recordings: typeof recordingsOf;
  kept: Sayings;
  /** One sentence from the server. Rejects with NoSaying. */
  ask(sentence: string, speaker: SpeakerId): Promise<ArrayBuffer>;
  /** Whether anybody can see the wall. While nobody can, he says nothing and gets nothing ready. */
  visible(): boolean;
  online(): boolean;
}

/** Where a sentence was found. */
export type Source = 'app' | 'screen' | 'server';

export interface Voice {
  configure(next: VoiceSettings, quiet: boolean): void;
  /** Say a line now, in place of anything being said. */
  say(line: Line): void;
  /** Say a line whatever the settings are: for a grown-up choosing a voice, who has just asked to hear it. */
  audition(line: Line, how: Pick<VoiceSettings, 'speaker' | 'pace'>): Promise<boolean>;
  hush(): void;
  /** What this household may need. Whatever of it this screen does not have is got ready, a little at a time. */
  prepare(sentences: readonly string[]): void;
  /** Nobody is signed in on this screen any more. */
  forget(): void;
  /** A sentence and where it was found; null when it cannot be had. */
  find(sentence: string, speaker: SpeakerId): Promise<{ sound: ArrayBuffer; from: Source } | null>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createVoice(around: Surroundings): Voice {
  let settings: VoiceSettings = { enabled: true, speaker: DEFAULT_SPEAKER, pace: 'steady' };
  let quiet = false;
  /** Goes up with everything said, so that a line which was slow to come can tell that it is out of date. */
  let turn = 0;
  let playing: { source: AudioBufferSourceNode; volume: GainNode }[] = [];
  /** Sentences decoded and at the right pace, the one used longest ago first. */
  const ready = new Map<string, Promise<AudioBuffer | null>>();
  /** Sentences on their way from the server, so that none is asked for twice at once. */
  const coming = new Map<string, Promise<ArrayBuffer>>();
  /** Sentences the server could not make. */
  const hopeless = new Set<string>();
  /** The server is not asked for anything before this. */
  let restUntil = 0;

  const keyOf = (sentence: string, speaker: SpeakerId) => `${speaker}|${sentence}`;

  function made(sentence: string, speaker: SpeakerId): Promise<ArrayBuffer> {
    const key = keyOf(sentence, speaker);
    let promise = coming.get(key);
    if (!promise) {
      if (Date.now() < restUntil || hopeless.has(key)) return Promise.reject(new NoSaying('later'));
      const keep = around.kept.keeping(key);
      promise = around
        .ask(sentence, speaker)
        .then((sound) => {
          // Keeping it is a convenience: a browser that will not keep it still says it.
          void keep(sound).catch(() => undefined);
          return sound;
        })
        .catch((error: unknown) => {
          if (error instanceof NoSaying && error.when === 'never') hopeless.add(key);
          else restUntil = Date.now() + (error instanceof NoSaying ? error.ms : NO_ANSWER_MS);
          throw error;
        })
        .finally(() => coming.delete(key));
      coming.set(key, promise);
    }
    return promise;
  }

  const find: Voice['find'] = async (sentence, speaker) => {
    const recorded = await around
      .recordings(speaker)
      .then((recordings) => recordings.get(sentence))
      .catch(() => null);
    if (recorded) return { sound: recorded, from: 'app' };
    const kept = await around.kept.get(keyOf(sentence, speaker)).catch(() => null);
    if (kept) return { sound: kept, from: 'screen' };
    const sound = await made(sentence, speaker).catch(() => null);
    return sound && { sound, from: 'server' };
  };

  function soundFor(audio: AudioContext, sentence: string, speaker: SpeakerId, pace: number) {
    const key = `${pace}|${keyOf(sentence, speaker)}`;
    const have = ready.get(key);
    if (have) {
      ready.delete(key);
      ready.set(key, have);
      return have;
    }
    const promise = (async () => {
      const found = await find(sentence, speaker);
      if (!found) return null;
      // Decoding takes the bytes away with it, and somebody else may be about to keep them.
      const sound = await audio.decodeAudioData(found.sound.slice(0));
      if (pace === 1) return sound;
      const samples = stretch(sound.getChannelData(0), pace, sound.sampleRate);
      const paced = audio.createBuffer(1, samples.length, sound.sampleRate);
      paced.copyToChannel(samples, 0);
      return paced;
    })().catch(() => null);
    ready.set(key, promise);
    void promise.then((sound) => {
      if (!sound) ready.delete(key);
    });
    for (const oldest of ready.keys()) {
      if (ready.size <= READY) break;
      ready.delete(oldest);
    }
    return promise;
  }

  function hush(): void {
    turn++;
    for (const { source, volume } of playing) {
      const now = volume.context.currentTime;
      // Cut short, but not with a click.
      volume.gain.setTargetAtTime(0, now, 0.015);
      source.stop(now + 0.08);
    }
    playing = [];
  }

  async function speak(line: Line, { speaker, pace }: Pick<VoiceSettings, 'speaker' | 'pace'>) {
    const sentences = sentencesOf(line);
    if (sentences.length === 0) return false;
    hush();
    const mine = turn;
    const audio = around.audio();
    if (!audio) return false;
    // Asked for before anything is waited for: a browser only lets sound start from inside a touch.
    const running = audio.state === 'running' ? Promise.resolve() : audio.resume().catch(() => undefined);
    const rate = PACES[pace];
    const late = wait(PATIENCE_MS).then(() => null);
    const sounds = sentences.map((sentence) =>
      Promise.race([soundFor(audio, sentence, speaker, rate), late]),
    );
    await Promise.race([running, late]);
    if (audio.state !== 'running') return false;
    const said = (await Promise.all(sounds)).filter((sound) => sound !== null);
    if (mine !== turn || said.length === 0) return false;
    let at = audio.currentTime + 0.02;
    for (const sound of said) {
      const source = audio.createBufferSource();
      const volume = audio.createGain();
      source.buffer = sound;
      source.connect(volume).connect(audio.destination);
      source.start(at);
      at += sound.duration + BREATH / rate;
      const part = { source, volume };
      source.onended = () => {
        playing = playing.filter((other) => other !== part);
      };
      playing.push(part);
    }
    return true;
  }

  // --- getting ready -------------------------------------------------------------------------------------------------

  let needed: readonly string[] = [];
  let working = false;
  let again: ReturnType<typeof setTimeout> | null = null;

  async function firstMissing(speaker: SpeakerId): Promise<string | null> {
    const recordings = await around.recordings(speaker);
    const kept = new Set(await around.kept.keys().catch(() => []));
    const missing = needed.find((sentence) => {
      const key = keyOf(sentence, speaker);
      return !recordings.has(sentence) && !kept.has(key) && !hopeless.has(key);
    });
    return missing ?? null;
  }

  async function getReady(): Promise<void> {
    if (working) return;
    working = true;
    if (again) clearTimeout(again);
    again = null;
    let complete = false;
    try {
      while (settings.enabled && around.visible() && around.online() && Date.now() >= restUntil) {
        const { speaker } = settings;
        const missing = await firstMissing(speaker);
        if (missing === null) {
          complete = true;
          await around.kept.tidy(needed.map((sentence) => keyOf(sentence, speaker))).catch(() => undefined);
          break;
        }
        await made(missing, speaker).catch(() => undefined);
        await wait(BETWEEN_MS);
      }
    } catch {
      // The list of recordings did not come. It is asked for again below.
    } finally {
      working = false;
    }
    if (!complete && settings.enabled) again = setTimeout(() => void getReady(), NO_ANSWER_MS);
  }

  return {
    configure(next, isQuiet) {
      const other = next.speaker !== settings.speaker || (next.enabled && !settings.enabled);
      settings = next;
      quiet = isQuiet;
      if (quiet || !next.enabled) hush();
      if (other) void getReady();
    },
    say(line) {
      if (settings.enabled && !quiet && around.visible()) void speak(line, settings).catch(() => undefined);
    },
    audition: (line, how) => speak(line, how),
    hush,
    prepare(sentences) {
      needed = sentences;
      void getReady();
    },
    forget() {
      hush();
      needed = [];
      ready.clear();
      hopeless.clear();
      if (again) clearTimeout(again);
      again = null;
    },
    find,
  };
}

/** Asking HOMEBASE's own server to make one sentence. */
async function askServer(sentence: string, speaker: SpeakerId): Promise<ArrayBuffer> {
  const given = new AbortController();
  const timer = setTimeout(() => given.abort(), 30_000);
  try {
    const response = await fetch('/api/voice', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sentence, speaker }),
      cache: 'no-store',
      signal: given.signal,
    });
    if (response.ok) return await response.arrayBuffer();
    if (response.status === 503) throw new NoSaying('later', NO_VOICE_MS);
    if (response.status === 429) {
      throw new NoSaying('later', (Number(response.headers.get('retry-after')) || 60) * 1000);
    }
    if (response.status === 400 || response.status === 500) throw new NoSaying('never');
    throw new NoSaying('later', NO_ANSWER_MS);
  } finally {
    clearTimeout(timer);
  }
}

const voice = createVoice({
  audio: deviceSound,
  recordings: recordingsOf,
  kept: sayings,
  ask: askServer,
  visible: () => document.visibilityState !== 'hidden',
  online: () => navigator.onLine,
});

export const configureVoice = voice.configure;
export const say = voice.say;
export const audition = voice.audition;
export const hush = voice.hush;
export const prepareVoice = voice.prepare;
export const forgetVoice = voice.forget;
export const findSaying = voice.find;
