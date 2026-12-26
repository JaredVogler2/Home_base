/**
 * Saying a sentence more slowly or more quickly without changing the voice.
 *
 * Playing a recording slowly makes the voice deeper as well. This keeps the voice as it is: the recording is cut
 * into short overlapping pieces, which are laid down further apart (slower) or closer together (quicker), each
 * moved by up to a few thousandths of a second so that its waves run on from the piece before it.
 */

/** A piece, and how far one may be moved to fit, in seconds. */
const PIECE = 0.03;
const SLACK = 0.008;

/** `pace` is how fast: 1 as recorded, 0.8 slower. */
export function stretch(samples: Float32Array, pace: number, sampleRate: number): Float32Array<ArrayBuffer> {
  const half = Math.round((PIECE * sampleRate) / 2);
  const piece = half * 2;
  if (pace === 1 || samples.length < piece * 2) return new Float32Array(samples);
  const slack = Math.round(SLACK * sampleRate);
  const length = Math.round(samples.length / pace);
  const made = new Float32Array(length + piece);
  // Two of these laid half over one another add up to one, so nothing gets louder or softer where pieces meet.
  const window = Float32Array.from({ length: piece }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / half));
  const at = (i: number) => samples[i] ?? 0;

  /** Where the piece before would have gone on to: the next piece should look as much like this as it can. */
  let follow = 0;
  for (let to = 0; to < length; to += half) {
    const wanted = Math.round(to * pace);
    let from = wanted;
    if (to > 0) {
      let best = -Infinity;
      for (let shift = -slack; shift <= slack; shift += 2) {
        const candidate = wanted + shift;
        if (candidate < 0) continue;
        let alike = 0;
        let size = 1e-6;
        // Every fourth sample is enough to tell which way the waves are going.
        for (let i = 0; i < half; i += 4) {
          alike += at(follow + i) * at(candidate + i);
          size += at(candidate + i) ** 2;
        }
        const score = alike / Math.sqrt(size);
        if (score > best) {
          best = score;
          from = candidate;
        }
      }
    }
    for (let i = 0; i < piece; i++) {
      // The very first half-piece has nothing under it to blend with.
      const weight = to === 0 && i < half ? 1 : (window[i] ?? 0);
      made[to + i] = (made[to + i] ?? 0) + at(from + i) * weight;
    }
    follow = from + half;
  }
  return made.slice(0, length);
}
