/**
 * Finishing a sentence the voice has made: the silence around it taken off, its loudness brought to the same level
 * as every other sentence, its ends softened so that it does not click, and the whole of it put in a WAV file.
 */

/** Samples a second in everything the voice makes. */
export const SAMPLE_RATE = 24_000;

/** How loud speech is made, as the average level of its loud parts, and the most any one moment may reach. */
const LEVEL = 0.1;
const MOST = 0.85;

/** Silence kept before the first sound and after the last, in seconds. */
const LEAD = 0.03;
const TAIL = 0.12;

const FRAME = SAMPLE_RATE / 100;
/**
 * How much quieter than the loudest moment is no longer speech: fifty decibels. A soft "f" or "th" is forty-five
 * under, and is lost by asking for more; what the voice leaves between sentences is more than sixty under.
 */
const QUIET = 1 / 316;
/** A recording in which nothing is louder than this has nothing in it. */
const NOTHING = 0.0005;
/** Hundredths of a second that have to be louder than that, one after another, to be more than a click. */
const LASTING = 3;
/** The shortest silence that can be the end of one sentence and the beginning of another, in seconds. */
const PAUSE = 0.15;

/** The loudness of each hundredth of a second. */
function envelope(samples: Float32Array): Float32Array {
  const frames = new Float32Array(Math.ceil(samples.length / FRAME));
  for (let frame = 0; frame < frames.length; frame++) {
    let sum = 0;
    const from = frame * FRAME;
    const to = Math.min(from + FRAME, samples.length);
    for (let i = from; i < to; i++) sum += (samples[i] ?? 0) ** 2;
    frames[frame] = Math.sqrt(sum / (to - from));
  }
  return frames;
}

/** The spells of sound in a recording: where each begins and ends, in hundredths of a second. */
function spells(frames: Float32Array): [from: number, to: number][] {
  const floor = Math.max(NOTHING, frames.reduce((loudest, level) => Math.max(loudest, level), 0) * QUIET);
  const found: [number, number][] = [];
  let from = 0;
  for (let at = 0; at <= frames.length; at++) {
    if ((frames[at] ?? 0) >= floor) continue;
    if (at - from >= LASTING) found.push([from, at]);
    from = at + 1;
  }
  return found;
}

export interface Heard {
  /** Where speech begins and ends, in samples. */
  from: number;
  to: number;
  /** The average level of the loud parts. */
  level: number;
}

/** Where in a recording somebody is speaking; null when nobody is. */
export function heardIn(samples: Float32Array): Heard | null {
  const frames = envelope(samples);
  const heard = spells(frames);
  const [first, last] = [heard[0], heard.at(-1)];
  if (!first || !last) return null;
  const loudest = Math.max(...frames);
  const loud = frames.filter((level) => level >= loudest / 10);
  return {
    from: first[0] * FRAME,
    to: Math.min(last[1] * FRAME, samples.length),
    level: Math.sqrt(loud.reduce((sum, level) => sum + level ** 2, 0) / loud.length),
  };
}

/** What is said after the longest silence in a recording; null when none is long enough to be between sentences. */
export function afterPause(samples: Float32Array): Float32Array | null {
  const heard = spells(envelope(samples));
  let longest = PAUSE;
  let from: number | null = null;
  for (const [i, [began]] of heard.entries()) {
    const silence = (began - (heard[i - 1]?.[1] ?? began)) / 100;
    if (silence < longest) continue;
    longest = silence;
    from = began * FRAME;
  }
  return from === null ? null : samples.subarray(from - LEAD * SAMPLE_RATE);
}

/** A sentence ready to be played beside any other; null when there is nothing in it to hear. */
export function finish(samples: Float32Array): Float32Array | null {
  const heard = heardIn(samples);
  if (!heard) return null;
  const from = Math.max(0, heard.from - LEAD * SAMPLE_RATE);
  const to = Math.min(samples.length, heard.to + TAIL * SAMPLE_RATE);
  let peak = 0;
  for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(samples[i] ?? 0));
  const gain = Math.min(LEVEL / heard.level, MOST / peak);
  const sentence = new Float32Array(to - from);
  const fadeIn = SAMPLE_RATE * 0.005;
  const fadeOut = SAMPLE_RATE * 0.04;
  for (let i = 0; i < sentence.length; i++) {
    const ends = Math.min(1, i / fadeIn, (sentence.length - 1 - i) / fadeOut);
    sentence[i] = (samples[from + i] ?? 0) * gain * ends;
  }
  return sentence;
}

/** One channel of 16-bit sound, as a WAV file. */
export function toWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, letters: string) => {
    for (let i = 0; i < letters.length; i++) bytes[at + i] = letters.charCodeAt(i);
  };
  word(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, Math.round(sample * 32_767), true);
  }
  return bytes;
}
