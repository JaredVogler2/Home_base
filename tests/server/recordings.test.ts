import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { sentencesToRecord } from '../../scripts/voice/sentences';
import { SPEAKER_IDS } from '../../shared/voice';
import { asHeard } from '../../src/wall/voice/lines';
import type { RecordingIndex } from '../../src/wall/voice/recordings';

/**
 * What came with the app. A line that somebody changes, or a picture that somebody adds, has to be recorded before
 * it can be said; until then this fails, and says which. (`npm run voice` records whatever is missing.)
 */

let wanted: string[];
beforeAll(async () => {
  wanted = await sentencesToRecord();
});

describe.each(SPEAKER_IDS)('the recordings of %s', (speaker) => {
  const index = JSON.parse(readFileSync(`src/assets/voice/${speaker}.json`, 'utf8')) as RecordingIndex;
  const file = readFileSync(`src/assets/voice/${speaker}.mp3`);

  it('are of everything any house can hear, and everything the demo’s family does, and of nothing else', () => {
    const recorded = new Set(Object.keys(index).map(asHeard));
    expect(wanted.filter((sentence) => !recorded.has(asHeard(sentence)))).toEqual([]);
    const said = new Set(wanted.map(asHeard));
    expect(Object.keys(index).filter((sentence) => !said.has(asHeard(sentence)))).toEqual([]);
  });

  it('are where the list says they are, one after another, each whole', () => {
    let end = 0;
    for (const [sentence, [from, length]] of Object.entries(index)) {
      expect(from, sentence).toBe(end);
      // Every sentence begins with the mark that begins a piece of an MP3, so it can be played on its own.
      expect(file[from], sentence).toBe(0xff);
      expect(file[from + 1]! & 0xe0, sentence).toBe(0xe0);
      // 48,000 bits a second: from a fifth of a second (with its silences) to ten.
      expect(length / 6_000, sentence).toBeGreaterThan(0.2);
      expect(length / 6_000, sentence).toBeLessThan(10);
      end = from + length;
    }
    expect(file.length).toBe(end);
  });
});
