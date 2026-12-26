import { expect, test, type Page } from '@playwright/test';
import { DEMO, enter, guardianApi, openWall, press, resetDemo, snapshot } from './support/demo';
import { BASE } from './support/env';

/**
 * Whether Tock can really be heard. What is looked at is the last thing before the loudspeaker: every sound the
 * page plays, how long it is and how loud. (What the recordings say was checked when they were made: scripts/voice.)
 */

interface Heard {
  seconds: number;
  loud: number;
}

async function listenTo(page: Page): Promise<{ heard: () => Promise<Heard[]>; asked: string[] }> {
  await page.addInitScript(() => {
    const heard: Heard[] = [];
    Object.assign(window, { heard });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...when) {
      const samples = this.buffer?.getChannelData(0) ?? new Float32Array();
      const power = samples.reduce((sum, value) => sum + value * value, 0) / samples.length;
      heard.push({ seconds: this.buffer?.duration ?? 0, loud: Math.sqrt(power) });
      return start.apply(this, when);
    };
  });
  const asked: string[] = [];
  page.on('response', (response) => {
    if (response.url() !== `${BASE}/api/voice`) return;
    asked.push(`${response.status()} ${String(response.request().postDataJSON().sentence)}`);
  });
  return {
    heard: () => page.evaluate(() => (window as unknown as { heard: Heard[] }).heard),
    asked,
  };
}

/** A sentence, not a click and not silence. */
function expectSpeech({ seconds, loud }: Heard): void {
  expect(seconds).toBeGreaterThan(0.4);
  expect(seconds).toBeLessThan(6);
  expect(loud).toBeGreaterThan(0.04);
}

test.describe('Tock’s voice', () => {
  test.beforeAll(async () => {
    await resetDemo();
  });
  test.afterAll(async () => {
    await resetDemo();
  });

  test(
    'greets a child by name at a tap, from what came with the app',
    { tag: '@w1080' },
    async ({ page, context }) => {
      const { heard, asked } = await listenTo(page);
      await enter(context, 'wall');
      await openWall(page);
      await press(page.getByTestId('face-June'));
      await expect.poll(async () => (await heard()).length, 'something is said').toBe(1);
      expectSpeech((await heard())[0]!);
      // Hello, and the same again when the loudspeaker is tapped.
      await press(page.getByTestId('say-again'));
      await expect.poll(async () => (await heard()).length).toBe(2);
      const [first, again] = await heard();
      expect(again).toEqual(first);
      expect(asked, 'the demo family needs nothing made').toEqual([]);
    },
  );

  test('says what a grown-up has only just typed', { tag: '@w1080' }, async ({ page, context }) => {
    const { heard, asked } = await listenTo(page);
    await enter(context, 'wall');
    await openWall(page);
    const parent = await guardianApi();
    const june = (await snapshot(parent)).profiles.find((profile) => profile.id === DEMO.june)!;
    const { avatar, ageBand, independent } = june;
    const reply = await parent.post(`${BASE}/api/sync/ops`, {
      data: {
        ops: [
          {
            id: crypto.randomUUID(),
            type: 'profile.update',
            input: {
              profileId: DEMO.june,
              nickname: 'Rosalind',
              avatar,
              ageBand,
              independent,
              showNumbers: june.prefs.showNumbers,
            },
            at: new Date().toISOString(),
          },
        ],
      },
      headers: { origin: BASE },
    });
    expect(await reply.text()).toContain('"applied"');
    // The wall has it made before anybody taps…
    await expect.poll(() => asked, { timeout: 30_000 }).toContain('200 Hello, Rosalind!');
    expect(await heard(), '…and keeps it to itself until then').toEqual([]);
    const before = asked.length;
    await press(page.getByTestId('face-Rosalind'));
    await expect.poll(async () => (await heard()).length).toBe(1);
    expectSpeech((await heard())[0]!);
    expect(asked.slice(before)).not.toContain('200 Hello, Rosalind!');
  });

  test(
    'is chosen by ear on a phone, and the wall takes it up',
    { tag: '@phone' },
    async ({ page, context }) => {
      const { heard } = await listenTo(page);
      await enter(context, 'guardian');
      await page.goto('/parent/more');
      await page.getByTestId('more-wall').click();
      await press(page.getByTestId('hear-voice'));
      await expect.poll(async () => (await heard()).length, 'three sentences').toBe(3);
      for (const sentence of await heard()) expectSpeech(sentence);
      await press(page.getByTestId('set-speaker').getByRole('radio', { name: 'Juniper' }));
      await expect.poll(async () => (await heard()).length, 'the new voice says them too').toBe(6);
      await press(page.getByTestId('set-pace').getByRole('radio', { name: 'Slowly' }));
      await expect.poll(async () => (await heard()).length).toBe(9);
      const [, , , ...juniper] = await heard();
      expect(juniper[4]!.seconds, 'more slowly').toBeGreaterThan(juniper[1]!.seconds * 1.1);
      await expect
        .poll(async () => (await snapshot(context)).household.settings.voice)
        .toEqual({ enabled: true, speaker: 'juniper', pace: 'slow' });
    },
  );
});
