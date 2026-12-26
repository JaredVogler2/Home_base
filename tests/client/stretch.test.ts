import { describe, expect, it } from 'vitest';
import { stretch } from '../../src/wall/voice/stretch';

/** A second of a steady note. */
const RATE = 24_000;
const note = (hertz: number) =>
  Float32Array.from({ length: RATE }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hertz * i) / RATE));

/** How high a note is: how often it crosses zero on the way up, in a second. */
function heightOf(samples: Float32Array): number {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1]! < 0 && samples[i]! >= 0) crossings++;
  return crossings / (samples.length / RATE);
}

/** The loudest and the quietest twentieth of a second in it, away from its two ends. */
function levelsOf(samples: Float32Array): { least: number; most: number } {
  const size = RATE / 20;
  const levels: number[] = [];
  for (let at = size; at + 2 * size < samples.length; at += size) {
    const part = samples.subarray(at, at + size);
    levels.push(Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / size));
  }
  return { least: Math.min(...levels), most: Math.max(...levels) };
}

describe('saying a sentence more slowly or more quickly', () => {
  it.each([0.84, 1.16])('takes as long as it should at %s, in the same voice', (pace) => {
    for (const hertz of [110, 220, 441]) {
      const said = stretch(note(hertz), pace, RATE);
      expect(said.length / RATE).toBeCloseTo(1 / pace, 2);
      expect(heightOf(said)).toBeGreaterThan(hertz * 0.97);
      expect(heightOf(said)).toBeLessThan(hertz * 1.03);
      // No dips or bumps where the pieces meet.
      const { least, most } = levelsOf(said);
      expect(least).toBeGreaterThan(0.5 * Math.SQRT1_2 * 0.93);
      expect(most).toBeLessThan(0.5 * Math.SQRT1_2 * 1.07);
    }
  });

  it('leaves a sentence alone at its own pace', () => {
    const said = note(220);
    expect(stretch(said, 1, RATE)).toEqual(said);
  });
});
