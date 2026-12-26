import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import type { Model } from 'phonon-tts/raw';
import type { SpeakerId } from '../../shared/voice.js';
import { afterPause, finish, SAMPLE_RATE, toWav } from './sound.js';
import { spelt } from './spelling.js';

/**
 * Making a sentence out loud, on this server.
 *
 * The voice is Phonon 31M: a small open model (Apache-2.0) that runs in WebAssembly on an ordinary processor, in
 * less time than the sentence takes to say. Its files are in ./model, so nothing is downloaded and no words leave
 * the server. It is loaded when the first sentence is asked for and then kept: about a second, and about 400 MB.
 *
 * It makes one sentence at a time. Asked for several, it takes them in turn.
 */

export interface VoiceMaker {
  /** A sentence (see `spoken` in shared/voice.ts) as a WAV file of somebody saying it. */
  make(sentence: string, speaker: SpeakerId): Promise<Uint8Array<ArrayBuffer>>;
}

/** Unhurried: about 150 words a minute, where the voice's own habit is about 190. */
const UNHURRIED = 'duration_delta=0.4';
/** How much one saying of a sentence may differ from the next. */
const LIVELY = 0.3;
/** Where the first try at any sentence starts from. The same start gives the same saying. */
export const FIRST_SEED = 1;
const TRIES = 3;
/**
 * Said before a word or two, and cut away again. Quite alone, some words come out as others however often they are
 * said: "Eggs." was heard as "Eggheads." With a sentence before it, it is right the first time.
 */
const LEAD_IN = 'Here is the next one.';
const isShort = (sentence: string) => sentence.split(' ').length <= 2;

const FOLDER = new URL('./model/', import.meta.url);
const resolve = createRequire(import.meta.url).resolve;

interface Loaded {
  model: Model;
  speakers: Map<SpeakerId, number>;
}

const HOLDER = Symbol.for('homebase.voice');
/** Kept for the life of the process, whatever the development server reloads around it. */
type Holder = { [HOLDER]?: { loaded: Promise<Loaded> | null; turn: Promise<unknown> } };
const kept = ((globalThis as Holder)[HOLDER] ??= { loaded: null, turn: Promise.resolve() });

async function load(): Promise<Loaded> {
  const phonon = await import('phonon-tts/raw');
  const [weights, tokenizer, config] = await Promise.all(
    ['model.q8.gguf', 'tokenizer.json', 'config.json'].map((name) => readFile(new URL(name, FOLDER))),
  );
  // Two builds of the same thing: the first is quicker, on processors and versions of Node that can run it.
  const compiled = await WebAssembly.compile(
    await readFile(resolve('phonon-tts/wasm/phonon_tts_bg.wasm')),
  ).catch(async () =>
    WebAssembly.compile(await readFile(resolve('phonon-tts/wasm/phonon_tts_simd_bg.wasm'))),
  );
  await phonon.default({ module_or_path: compiled });
  const model = await phonon.Model.load(
    weights!,
    tokenizer!,
    config!,
    'q8',
    'en',
    undefined,
    [UNHURRIED],
    'cpu',
  );
  return { model, speakers: new Map() };
}

function loaded(): Promise<Loaded> {
  kept.loaded ??= load().catch((error: unknown) => {
    kept.loaded = null;
    throw error;
  });
  return kept.loaded;
}

/** The model holds one sentence at a time: everything that uses it waits for whatever is using it now. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = kept.turn.then(work);
  kept.turn = mine.catch(() => undefined);
  return mine;
}

/** How long a sentence should take to say, more or less: the shortest and the longest that can be right. */
export function boundsFor(sentence: string): { least: number; most: number } {
  const letters = sentence.replace(/[^\p{L}\p{N}]/gu, '').length;
  return { least: 0.12 + letters * 0.03, most: 1.4 + letters * 0.16 };
}

/** One saying of a sentence, just as the model gives it. */
async function take({ model, speakers }: Loaded, sentence: string, speaker: SpeakerId, seed: number) {
  let voice = speakers.get(speaker);
  if (voice === undefined) {
    voice = model.add_voice(await readFile(new URL(`voices/${speaker}.safetensors`, FOLDER)));
    speakers.set(speaker, voice);
  }
  const most = (boundsFor(sentence).most + 2) * SAMPLE_RATE;
  const frames: Float32Array[] = [];
  let length = 0;
  model.start_generation(voice, sentence, LIVELY, BigInt(seed));
  while (length < most && model.next_chunk() !== undefined) {
    while (length < most) {
      const frame = (await model.generation_step()) as Float32Array | undefined;
      if (!frame) break;
      frames.push(frame);
      length += frame.length;
    }
  }
  model.stop_generation();
  const samples = new Float32Array(length);
  let at = 0;
  for (const frame of frames) {
    samples.set(frame, at);
    at += frame.length;
  }
  return samples;
}

/** One saying of a sentence, finished. Null when it cannot be right: silent, cut short, or running on and on. */
export function sayOnce(sentence: string, speaker: SpeakerId, seed: number): Promise<Float32Array | null> {
  return inTurn(async () => {
    const short = isShort(sentence);
    const words = spelt(sentence, speaker);
    const whole = await take(await loaded(), short ? `${LEAD_IN} ${words}` : words, speaker, seed);
    const part = short ? afterPause(whole) : whole;
    const said = part && finish(part);
    const seconds = (said?.length ?? 0) / SAMPLE_RATE;
    const { least, most } = boundsFor(sentence);
    return seconds >= least && seconds <= most ? said : null;
  });
}

export const phonon: VoiceMaker = {
  async make(sentence, speaker) {
    for (let seed = FIRST_SEED; seed < FIRST_SEED + TRIES; seed++) {
      const said = await sayOnce(sentence, speaker, seed);
      if (said) return toWav(said);
    }
    throw new Error('the voice could not say that');
  },
};
