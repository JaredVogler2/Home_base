import { describe, expect, it } from 'vitest';
import { SENTENCE_MAX, spoken } from '../../shared/voice';

/** What somebody typed, made fit to be read aloud. The wall and the server both do this to every sentence. */
describe('a sentence as the voice is given it', () => {
  it('has an end, so that it does not trail off', () => {
    expect(spoken('Feed the cat')).toBe('Feed the cat.');
    expect(spoken('All done?')).toBe('All done?');
    expect(spoken('Hello, June!')).toBe('Hello, June!');
  });

  it('leaves out what is only for the eye', () => {
    expect(spoken('🦖 Dinosaur bath 🛁')).toBe('Dinosaur bath.');
    expect(spoken('👨‍👩‍👧 Family walk')).toBe('Family walk.');
    expect(spoken('Read “Goodnight Moon”')).toBe('Read Goodnight Moon.');
    expect(spoken('6 × Bananas.')).toBe('6 Bananas.');
    expect(spoken('  two\n\tlines ')).toBe('two lines.');
  });

  it('keeps a name as it is written', () => {
    expect(spoken('Hello, Zoë!')).toBe('Hello, Zoë!');
    expect(spoken('Mia-Rose, tap a picture.')).toBe('Mia-Rose, tap a picture.');
    expect(spoken('Grandma’s blocks.')).toBe("Grandma's blocks.");
  });

  it('is nothing when there is nothing to say', () => {
    for (const nothing of ['', '   ', '🦖', '...', '—']) expect(spoken(nothing)).toBe('');
  });

  it('is never too long, is not cut in the middle of a word, and is the same when it is done twice', () => {
    const long = spoken('brontosaurus '.repeat(40));
    expect(long.length).toBeLessThanOrEqual(SENTENCE_MAX);
    expect(long).toMatch(/brontosaurus\.$/);
    for (const sentence of [long, spoken('Feed the cat'), spoken('Rain boots , size 9')])
      expect(spoken(sentence)).toBe(sentence);
  });
});
