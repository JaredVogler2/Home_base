import { describe, expect, it } from 'vitest';
import { afterPause, finish, heardIn, SAMPLE_RATE } from '../../server/voice/sound';

/** Somebody humming at this level for this long: [seconds, level], one after another. */
function hum(...parts: [seconds: number, level: number][]): Float32Array {
  const samples = parts.flatMap(([seconds, level]) =>
    Array.from(
      { length: seconds * SAMPLE_RATE },
      (_, i) => level * Math.sin((i * 2 * Math.PI * 200) / SAMPLE_RATE),
    ),
  );
  return Float32Array.from(samples);
}
/** What the voice leaves between one sentence and the next: not quite nothing. */
const HUSH = 0.0002;
const seconds = (samples: { length: number }) => samples.length / SAMPLE_RATE;

describe('finishing what the voice has said', () => {
  it('keeps a soft beginning and a soft end: “fish” is not “ish”', () => {
    // An f, forty-five decibels under the vowel after it, and the same again at the end.
    const heard = heardIn(hum([0.5, HUSH], [0.1, 0.002], [0.4, 0.35], [0.15, 0.002], [0.5, HUSH]))!;
    expect(heard.from / SAMPLE_RATE).toBeCloseTo(0.5, 1);
    expect(heard.to / SAMPLE_RATE).toBeCloseTo(1.15, 1);
  });

  it('takes the silence off both ends, and a click is silence', () => {
    const sentence = finish(hum([0.3, HUSH], [0.01, 0.1], [0.7, HUSH], [1, 0.3], [1.5, HUSH]))!;
    expect(seconds(sentence)).toBeCloseTo(1.15, 1);
  });

  it('makes a quiet sentence and a loud one the same', () => {
    const loudness = (samples: Float32Array) => heardIn(samples)!.level;
    const [quiet, loud] = [finish(hum([1, 0.05]))!, finish(hum([1, 0.6]))!];
    expect(loudness(quiet)).toBeCloseTo(loudness(loud), 2);
  });

  it('finds nothing to keep where nothing was said', () => {
    expect(finish(hum([1, HUSH]))).toBeNull();
    expect(finish(new Float32Array(SAMPLE_RATE))).toBeNull();
  });

  it('cuts at the pause between two sentences, and not at the hush inside a word', () => {
    const said = hum([1, 0.3], [0.4, HUSH], [0.2, 0.3], [0.1, HUSH], [0.2, 0.3], [0.5, HUSH]);
    expect(seconds(finish(afterPause(said)!)!)).toBeCloseTo(0.65, 1);
    expect(afterPause(hum([1, 0.3], [0.1, HUSH], [0.2, 0.3], [0.5, HUSH])), 'one sentence').toBeNull();
  });
});
