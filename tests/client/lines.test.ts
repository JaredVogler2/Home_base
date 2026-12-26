import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/settings';
import type { Occurrence, Profile, Snapshot } from '../../shared/model';
import { asHeard, linesFor, sameEverywhere, sentencesOf, tock, written } from '../../src/wall/voice/lines';

/** What Tock says: the same words on the screen as in the air, and a family's own words where they belong. */

const june = { id: 'june', nickname: 'June', independent: true } as unknown as Profile;
const bea = { id: 'bea', nickname: 'Bea', independent: false } as unknown as Profile;

function house(mission: Partial<Occurrence>): Snapshot {
  return {
    today: '2026-03-02',
    household: { settings: { ...DEFAULT_SETTINGS, guideName: 'Pip' } },
    profiles: [june, bea],
    occurrences: [{ date: '2026-03-02', picture: 'blocks', say: null, ...mission }],
    routines: [],
    runs: [],
    rewards: [],
    redemptions: [],
    items: [],
  } as unknown as Snapshot;
}

describe('what Tock says', () => {
  it('is written beside him just as he says it', () => {
    expect(written(tock.ourHouse('Tock'))).toBe('Hello! I am Tock. This is our house.');
    expect(sentencesOf(tock.ourHouse('Tock'))).toEqual(['Hello!', 'I am Tock.', 'This is our house.']);
  });

  it('greets a child by name, and a little one as a little one', () => {
    expect(written(tock.hello(june))).toBe('Hello, June!');
    expect(written(tock.hello(bea))).toBe('Hello, little Bea!');
  });

  it('says a mission in the words a grown-up gave it, or else as its picture says', () => {
    expect(tock.mission({ say: 'Blocks for Grandma.', picture: 'blocks', title: 'Blocks' })).toBe(
      'Blocks for Grandma.',
    );
    expect(tock.mission({ say: null, picture: 'blocks', title: 'Grandma’s blocks' })).toBe(
      'Put the blocks away.',
    );
  });

  it('does not run a title into what comes after it, however it was typed', () => {
    expect(tock.missionDone('Feed the cat')).toEqual(['Feed the cat.', 'Done!']);
    expect(tock.missionDone('Feed the cat!')).toEqual(['Feed the cat!', 'Done!']);
  });

  it('is ready for the names and the words of this household, and nobody else’s', () => {
    const lines = linesFor(house({ title: 'Grandma’s blocks', say: 'Blocks for Grandma.' }));
    expect(lines).toContain('I am Pip.');
    expect(lines).toContain('Hello, June!');
    expect(lines).toContain('Hello, little Bea!');
    expect(lines).toContain('Blocks for Grandma.');
    expect(lines).toContain("Grandma's blocks.");
    expect(lines).not.toContain('Hello, Milo!');
    // What a child too small to play is never told is not made for them.
    expect(lines).not.toContain('Bea, these are your stars.');
  });

  it('has the children’s names ready first', () => {
    const lines = linesFor(house({ title: 'Grandma’s blocks', say: null }));
    expect(lines.indexOf('Hello, June!')).toBeLessThan(lines.indexOf("Grandma's blocks."));
  });

  it('counts two ways of writing the same sounds as one sentence, but not a question', () => {
    expect(asHeard('All done!')).toBe(asHeard('All done.'));
    expect(asHeard('All done?')).not.toBe(asHeard('All done.'));
    const heard = sameEverywhere().map(asHeard);
    expect(new Set(heard).size).toBe(heard.length);
  });
});
