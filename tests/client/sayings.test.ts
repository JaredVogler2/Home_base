import { describe, expect, it } from 'vitest';
import { openSayings, type Sayings } from '../../src/sync/sayings';

/** The sentences a screen keeps for one household: there when they are needed, and gone when they should be. */

const DAY = 24 * 60 * 60 * 1000;
const sound = (n: number) => new Uint8Array([n, n, n]).buffer;
const keep = (sayings: Sayings, key: string, n = 1) => sayings.keeping(key)(sound(n));

describe('the sentences a screen keeps', () => {
  it('are there again after a restart', async () => {
    const before = openSayings();
    await before.wipe();
    await keep(before, 'hadley|Hello, June!', 7);
    const after = openSayings();
    expect(await after.keys()).toEqual(['hadley|Hello, June!']);
    expect([...new Uint8Array((await after.get('hadley|Hello, June!'))!)]).toEqual([7, 7, 7]);
    expect(await after.get('hadley|Hello, Milo!')).toBeNull();
  });

  it('go when nobody has needed them for a month, and stay while they are needed', async () => {
    let now = Date.parse('2026-03-02T15:00:00Z');
    const sayings = openSayings(() => now);
    await sayings.wipe();
    await keep(sayings, 'needed every day');
    await keep(sayings, 'needed on Saturdays');
    await keep(sayings, 'never needed again');
    for (let day = 0; day < 40; day++) {
      now += DAY;
      await sayings.tidy(day % 7 === 5 ? ['needed every day', 'needed on Saturdays'] : ['needed every day']);
    }
    expect(await sayings.keys()).toEqual(['needed every day', 'needed on Saturdays']);
  });

  it('are all gone the moment the screen is unpaired, with any that were on their way', async () => {
    const sayings = openSayings();
    await keep(sayings, 'hadley|Hello, June!');
    const keepWhenItComes = sayings.keeping('hadley|Hello, Milo!');
    await sayings.wipe();
    await keepWhenItComes(sound(2));
    expect(await sayings.keys()).toEqual([]);
  });
});
