import { linesFor, sameEverywhere, sentencesOfAll } from '../../src/wall/voice/lines.js';
import { Browser, startServer } from '../../tests/server/harness.js';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Every sentence that is recorded ahead of time: what any house can hear, and what the made-up family of the demo
 * hears in a week, so that nothing has to be made for somebody who has only come to look. The demo is started in
 * memory, for real, and walked through day by day.
 */
export async function sentencesToRecord(): Promise<string[]> {
  const server = await startServer({ demo: true }, '2026-03-02T15:00:00Z');
  try {
    const wall = new Browser(server);
    await wall.post('/demo/enter', { as: 'wall' });
    const heard: string[] = [];
    for (let day = 0; day < 7; day++) {
      heard.push(...linesFor(await wall.pull()));
      server.clock.advance(DAY);
    }
    return sentencesOfAll([...sameEverywhere(), ...heard]);
  } finally {
    await server.close();
  }
}
