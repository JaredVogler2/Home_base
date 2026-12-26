import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceMaker } from '../../server/voice/maker';
import { phonon } from '../../server/voice/maker';
import { SAMPLE_RATE } from '../../server/voice/sound';
import { spelt } from '../../server/voice/spelling';
import { Browser, newFamily, pairWall, startServer, type Reply, type TestServer } from './harness';

/**
 * Asking the server to say something. The words are a family's own, so who may ask matters; making them takes a
 * second of the server's whole attention, so how often matters too.
 */

/** Says anything at once, as silence, and remembers what it was asked. */
function quickVoice() {
  const make = vi.fn<VoiceMaker['make']>(() => Promise.resolve(new Uint8Array([82, 73, 70, 70])));
  return { make };
}

const servers: TestServer[] = [];
async function serverWith(voice: VoiceMaker | null, demo = false): Promise<TestServer> {
  const server = await startServer({ demo }, undefined, voice);
  servers.push(server);
  return server;
}
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
});

const june = { sentence: 'Hello, June!', speaker: 'harper' };
const ask = (browser: Browser, body: unknown) => browser.post('/voice', body);

describe('a sentence, said by the server', () => {
  it('comes back to a wall as sound, and is never kept by anything on the way', async () => {
    const voice = quickVoice();
    const wall = await pairWall(await newFamily(await serverWith(voice)));
    const reply = await ask(wall, june);
    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-type')).toBe('audio/wav');
    expect(reply.headers.get('cache-control')).toContain('no-store');
    expect(voice.make).toHaveBeenCalledWith('Hello, June!', 'harper');
  });

  it('is only for somebody signed in, or a screen that was paired', async () => {
    const voice = quickVoice();
    const server = await serverWith(voice);
    expect((await ask(new Browser(server), june)).status).toBe(401);
    expect(voice.make).not.toHaveBeenCalled();
  });

  it('is made for a visitor to the demo without asking who they are', async () => {
    const voice = quickVoice();
    const visitor = new Browser(await serverWith(voice, true));
    expect((await ask(visitor, june)).status).toBe(200);
  });

  it('is put as it should be said, whoever asks', async () => {
    const voice = quickVoice();
    const visitor = new Browser(await serverWith(voice, true));
    await ask(visitor, { sentence: ' 🦖 Dinosaur  bath', speaker: 'teddy' });
    expect(voice.make).toHaveBeenCalledWith('Dinosaur bath.', 'teddy');
  });

  it('is refused when there is nothing to say, too much, or nobody to say it', async () => {
    const voice = quickVoice();
    const visitor = new Browser(await serverWith(voice, true));
    for (const body of [
      { ...june, sentence: '🦖' },
      { ...june, sentence: 'a'.repeat(1_000) },
      { ...june, speaker: 'somebody else' },
      { ...june, speaker: '../../../etc/passwd' },
      { speaker: 'harper' },
    ])
      expect((await ask(visitor, body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    expect(voice.make).not.toHaveBeenCalled();
  });

  it('is not to be had from a server that makes no voices, and it says so', async () => {
    const visitor = new Browser(await serverWith(null, true));
    expect((await ask(visitor, june)).status).toBe(503);
  });

  it('cannot be asked for without end by somebody trying the demo', async () => {
    const voice = quickVoice();
    const server = await serverWith(voice, true);
    const visitor = new Browser(server);
    let refused: Reply | null = null;
    for (let n = 0; n < 100 && !refused; n++) {
      const reply = await ask(visitor, june);
      if (reply.status !== 200) refused = reply;
    }
    expect(refused?.status).toBe(429);
    expect(Number(refused?.headers.get('retry-after'))).toBeGreaterThan(0);
    // The next visitor is not turned away for it, and the first may ask again a little later.
    expect((await ask(new Browser(server), june)).status).toBe(200);
    server.clock.advance(11 * 60_000);
    expect((await ask(visitor, june)).status).toBe(200);
  });

  it('is refused at once when too many are waiting already', async () => {
    const waiting: ((sound: Uint8Array<ArrayBuffer>) => void)[] = [];
    const slow: VoiceMaker = { make: () => new Promise((resolve) => waiting.push(resolve)) };
    const server = await serverWith(slow, true);
    const visitor = new Browser(server);
    const asked = Array.from({ length: 12 }, () => ask(visitor, june));
    await vi.waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    const refused = await Promise.race(asked);
    expect(refused.status).toBe(429);
    for (const answer of waiting) answer(new Uint8Array(4));
    const statuses = (await Promise.all(asked)).map((reply) => reply.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(waiting.length);
    // Whoever was waiting has gone, and there is room again.
    const next = ask(visitor, june);
    await vi.waitFor(() =>
      expect(waiting.length).toBe(statuses.filter((status) => status === 200).length + 1),
    );
    waiting.at(-1)?.(new Uint8Array(4));
    expect((await next).status).toBe(200);
  });

  it('that cannot be said is owned up to, and what it was is not written in the log', async () => {
    const broken: VoiceMaker = { make: () => Promise.reject(new Error('could not say "Hello, June!"')) };
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const visitor = new Browser(await serverWith(broken, true));
      expect((await ask(visitor, june)).status).toBe(500);
      expect(log).toHaveBeenCalled();
      expect(JSON.stringify(log.mock.calls)).not.toContain('June');
    } finally {
      log.mockRestore();
    }
  });
});

describe('the voice itself', () => {
  it('is made of the files that were published, unchanged, and no others', () => {
    const folder = 'server/voice/model/';
    const list = readFileSync(`${folder}README.md`, 'utf8').matchAll(
      /^\| `([^`]+)` \|.*\| `([0-9a-f]{64})` \|$/gm,
    );
    const published = Object.fromEntries([...list].map(([, file, hash]) => [file, hash]));
    const here = readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && !['README.md', 'LICENSE'].includes(entry.name))
      .map((entry) => `${entry.parentPath}/${entry.name}`.replaceAll('//', '/').slice(folder.length));
    expect(here.sort()).toEqual(Object.keys(published).sort());
    for (const file of here) {
      const hash = createHash('sha256').update(readFileSync(folder + file));
      expect(hash.digest('hex'), file).toBe(published[file]);
    }
  });

  /** What is in a WAV file: how long it is, and how loud. */
  function read(wav: Uint8Array) {
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
    const samples = new Int16Array(wav.slice(44).buffer);
    const level = Math.sqrt(samples.reduce((sum, value) => sum + (value / 32768) ** 2, 0) / samples.length);
    return { seconds: samples.length / SAMPLE_RATE, level };
  }

  it('is given the words it would read wrongly in another spelling, and everything else as written', () => {
    const forHadley = (sentence: string) => spelt(sentence, 'hadley');
    expect(forHadley('Hello, Isla!')).toBe('Hello, Eyla!');
    expect(forHadley("ELI's turn, then Bea's.")).toBe("Eelye's turn, then Bee's.");
    expect(forHadley('Pears, bagels and 2 kiwis.')).toBe('Pairs, baygles and 2 kee-wees.');
    expect(forHadley('Elias counts beans on the island.')).toBe('Elias counts beans on the island.');
    expect(forHadley('Rain boots, size 9.')).toBe('Rain boots, size nine.');
    expect(forHadley('Candles, 42')).toBe('Candles, forty-two');
    expect(forHadley('Home at 7:30.')).toBe('Home at 7:30.');
    expect(forHadley('Meet at gate 204.')).toBe('Meet at gate 204.');
  });

  it('is given a word in the spelling that suits the speaker', () => {
    expect(spelt("Aria's turn, then Beau's.", 'hadley')).toBe("Ahria's turn, then Beau's.");
    expect(spelt("Aria's turn, then Beau's.", 'harper')).toBe("Arya's turn, then Bo's.");
    expect(spelt('Hello, Isla!', 'harper')).toBe('Hello, Isla!');
    expect(spelt('Well done, Camila!', 'harper')).toBe('Well done, Kameela!');
    expect(spelt('Well done, Camila!', 'hadley')).toBe('Well done, Camila!');
    // Just as it stands in the list: with a capital, she says this one as another word.
    expect(spelt('Kiwi.', 'harper')).toBe('kiwi.');
    expect(spelt('Kiwi.', 'hadley')).toBe('Kee-wee.');
    expect(spelt('Eli wants 2 bagels.', 'harper')).toBe(spelt('Eli wants 2 bagels.', 'hadley'));
  });

  it('says a name that no recording has, in every speaker’s voice, about as loud as each other', async () => {
    for (const speaker of ['harper', 'godmother'] as const) {
      const { seconds, level } = read(await phonon.make('Hello, Rosalind!', speaker));
      expect(seconds, speaker).toBeGreaterThan(0.6);
      expect(seconds, speaker).toBeLessThan(3);
      expect(level, speaker).toBeGreaterThan(0.06);
      expect(level, speaker).toBeLessThan(0.16);
    }
  });

  it('says the same sentence the same way twice, asked for at the same moment as another', async () => {
    const [first, , again] = await Promise.all([
      phonon.make('Blocks for Grandma.', 'harper'),
      phonon.make('Hello, Rosalind!', 'harper'),
      phonon.make('Blocks for Grandma.', 'harper'),
    ]);
    expect(Buffer.from(again).equals(Buffer.from(first))).toBe(true);
  });
});
