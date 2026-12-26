import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeakerId } from '../../shared/voice';
import { memorySayings } from '../../src/sync/sayings';
import { asHeard } from '../../src/wall/voice/lines';
import { createVoice, NoSaying, type VoiceSettings } from '../../src/wall/voice/voice';

/**
 * How Tock talks: which sentences, from where, in what order, and when he does not. The sound itself is made of
 * words here, so that a test can read what would have been heard.
 */

const bytes = (words: string) => new TextEncoder().encode(words).buffer;

/** A device's sound that writes down what it was asked to play, and when. */
function speakerphone(state: AudioContextState = 'running') {
  const played: { words: string; at: number; cut: boolean }[] = [];
  const audio = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    decodeAudioData: (sound: ArrayBuffer) =>
      Promise.resolve({
        words: new TextDecoder().decode(sound),
        duration: 1,
        sampleRate: 24_000,
        getChannelData: () => new Float32Array(24_000),
      }),
    createBuffer: (_: number, length: number, sampleRate: number) => ({
      words: 'at another pace',
      duration: length / sampleRate,
      copyToChannel: () => undefined,
    }),
    createGain: () => ({
      context: audio,
      gain: { setTargetAtTime: () => undefined },
      connect: (to: unknown) => to,
    }),
    createBufferSource: () => {
      const said = { words: '', at: 0, cut: false };
      return {
        set buffer(sound: { words: string }) {
          said.words = sound.words;
        },
        connect: (to: unknown) => to,
        start: (at: number) => played.push(Object.assign(said, { at })),
        stop: () => (said.cut = true),
      };
    },
  };
  return { audio, played };
}

const CAME_WITH_THE_APP = ['Hello!', 'I am Tock.', 'Tap a picture.', 'Done!'].map(asHeard);
const ON: VoiceSettings = { enabled: true, speaker: 'hadley', pace: 'steady' };

function tockWith(options: { state?: AudioContextState; ask?: () => Promise<ArrayBuffer> } = {}) {
  const { audio, played } = speakerphone(options.state);
  const world = { visible: true, online: true };
  const kept = memorySayings();
  const ask = vi.fn((sentence: string, _speaker: SpeakerId) =>
    options.ask ? options.ask() : Promise.resolve(bytes(`(made) ${sentence}`)),
  );
  const voice = createVoice({
    audio: () => audio as unknown as AudioContext,
    recordings: () =>
      Promise.resolve({
        has: (sentence) => CAME_WITH_THE_APP.includes(asHeard(sentence)),
        get: (sentence) =>
          Promise.resolve(CAME_WITH_THE_APP.includes(asHeard(sentence)) ? bytes(sentence) : null),
      }),
    kept,
    ask,
    visible: () => world.visible,
    online: () => world.online,
  });
  voice.configure(ON, false);
  return { voice, audio, played, ask, kept, world, words: () => played.map((said) => said.words) };
}

const soon = () => vi.advanceTimersByTimeAsync(50);

describe('Tock’s voice', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('says a line a sentence at a time, each after the one before it', async () => {
    const tock = tockWith();
    tock.voice.say(['Hello!', 'I am Tock.']);
    await soon();
    expect(tock.words()).toEqual(['Hello!', 'I am Tock.']);
    const [first, second] = tock.played;
    expect(second!.at).toBeGreaterThan(first!.at + 1);
    expect(second!.at).toBeLessThan(first!.at + 1.5);
  });

  it('asks nobody for the words that came with the app', async () => {
    const tock = tockWith();
    tock.voice.prepare(['Hello!', 'Tap a picture.']);
    tock.voice.say('Tap a picture.');
    await soon();
    expect(tock.words()).toEqual(['Tap a picture.']);
    expect(tock.ask).not.toHaveBeenCalled();
  });

  it('has a child’s name made once, and says it from then on with no signal', async () => {
    const tock = tockWith();
    tock.voice.say('Hello, June!');
    await soon();
    expect(tock.words()).toEqual(['(made) Hello, June!']);
    // The same screen after a reload: nothing in hand but what it kept.
    const kept = await tock.kept.keys();
    expect(kept).toEqual(['hadley|Hello, June!']);
    tock.ask.mockRejectedValue(new TypeError('no signal'));
    tock.voice.say('Hello, June!');
    await soon();
    expect(tock.words()).toHaveLength(2);
    expect(tock.ask).toHaveBeenCalledOnce();
  });

  it('gets what this household needs ready before anybody taps, one sentence at a time', async () => {
    const tock = tockWith();
    tock.voice.prepare(['Hello!', 'Hello, June!', 'Hello, Milo!']);
    await soon();
    expect(tock.ask.mock.calls.map(([sentence]) => sentence)).toEqual(['Hello, June!']);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(tock.ask.mock.calls.map(([sentence]) => sentence)).toEqual(['Hello, June!', 'Hello, Milo!']);
    // And says none of it until it is asked to.
    expect(tock.words()).toEqual([]);
  });

  it('never talks over himself: a new line takes the place of the one being said', async () => {
    const tock = tockWith();
    tock.voice.say('Hello!');
    await soon();
    tock.voice.say('Done!');
    await soon();
    expect(tock.played.map(({ words, cut }) => [words, cut])).toEqual([
      ['Hello!', true],
      ['Done!', false],
    ]);
  });

  it('drops a line that something newer has overtaken', async () => {
    let arrive: (sound: ArrayBuffer) => void = () => undefined;
    const tock = tockWith({ ask: () => new Promise((resolve) => (arrive = resolve)) });
    tock.voice.say('Hello, June!');
    await soon();
    tock.voice.say('Done!');
    await soon();
    arrive(bytes('Hello, June!'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(tock.words()).toEqual(['Done!']);
  });

  it('waits a few seconds for a sentence and no longer, and then says the rest', async () => {
    const tock = tockWith({ ask: () => new Promise(() => undefined) });
    tock.voice.say(['Blocks for Grandma.', 'Done!']);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(tock.words()).toEqual([]);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(tock.words()).toEqual(['Done!']);
  });

  it('is quiet when the voice is off, in quiet hours, and while nobody can see the wall', async () => {
    const tock = tockWith();
    tock.voice.configure({ ...ON, enabled: false }, false);
    tock.voice.say('Hello!');
    tock.voice.configure(ON, true);
    tock.voice.say('Hello!');
    tock.voice.configure(ON, false);
    tock.world.visible = false;
    tock.voice.say('Hello!');
    await soon();
    expect(tock.words()).toEqual([]);
  });

  it('stops in the middle of a word when quiet hours begin', async () => {
    const tock = tockWith();
    tock.voice.say('Hello!');
    await soon();
    tock.voice.configure(ON, true);
    expect(tock.played[0]!.cut).toBe(true);
  });

  it('does not lose its first words on a display whose sound takes a moment to start', async () => {
    const tock = tockWith({ state: 'suspended' });
    tock.audio.resume.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      tock.audio.state = 'running';
    });
    tock.voice.say('Hello!');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tock.words()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tock.words()).toEqual(['Hello!']);
  });

  it('says nothing late on a screen that will not play sound until it is touched', async () => {
    const tock = tockWith({ state: 'suspended' });
    tock.voice.say('Hello!');
    // Asked for at once, while the browser still counts it as part of a touch.
    expect(tock.audio.resume).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(10_000);
    // The touch that lets sound start is a minute away, and by then it is something else he should be saying.
    tock.audio.state = 'running';
    await vi.advanceTimersByTimeAsync(10_000);
    expect(tock.words()).toEqual([]);
  });

  it('lets a grown-up hear a voice before it is chosen, even with the wall’s voice off', async () => {
    const tock = tockWith();
    tock.voice.configure({ ...ON, enabled: false }, true);
    const heard = tock.voice.audition('Hello!', { speaker: 'teddy', pace: 'steady' });
    await soon();
    expect(await heard).toBe(true);
    expect(tock.words()).toEqual(['Hello!']);
  });

  it('leaves a server that has no voice alone, and goes on saying what it has', async () => {
    const tock = tockWith({ ask: () => Promise.reject(new NoSaying('later', 60 * 60_000)) });
    tock.voice.prepare(['Hello, June!', 'Hello, Milo!']);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    tock.voice.say(['Hello, June!', 'Tap a picture.']);
    await soon();
    expect(tock.ask).toHaveBeenCalledOnce();
    expect(tock.words()).toEqual(['Tap a picture.']);
    // An hour later it may have one.
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(tock.ask).toHaveBeenCalledTimes(2);
  });

  it('does not ask again and again for a sentence that cannot be said', async () => {
    const tock = tockWith({ ask: () => Promise.reject(new NoSaying('never')) });
    tock.voice.prepare(['Ƣ.', 'Hello, Milo!']);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(tock.ask.mock.calls.map(([sentence]) => sentence)).toEqual(['Ƣ.', 'Hello, Milo!']);
  });

  it('gets nothing ready with no signal or behind a screen saver, and carries on afterwards', async () => {
    const tock = tockWith();
    tock.world.online = false;
    tock.voice.prepare(['Hello, June!']);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(tock.ask).not.toHaveBeenCalled();
    tock.world.online = true;
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(tock.ask).toHaveBeenCalledOnce();
  });

  it('gets the names ready again in the new voice when a grown-up changes it', async () => {
    const tock = tockWith();
    tock.voice.prepare(['Hello, June!']);
    await vi.advanceTimersByTimeAsync(2_000);
    tock.voice.configure({ ...ON, speaker: 'teddy' }, false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(tock.ask.mock.calls.map(([, speaker]) => speaker)).toEqual(['hadley', 'teddy']);
  });

  it('speaks at the pace that was chosen', async () => {
    const tock = tockWith();
    tock.voice.configure({ ...ON, pace: 'slow' }, false);
    tock.voice.say(['Hello!', 'I am Tock.']);
    await soon();
    expect(tock.words()).toEqual(['at another pace', 'at another pace']);
    expect(tock.played[1]!.at - tock.played[0]!.at).toBeGreaterThan(1.25);
  });

  it('asks for nothing more once nobody is signed in', async () => {
    const tock = tockWith({ ask: () => Promise.reject(new NoSaying('later', 60_000)) });
    tock.voice.prepare(['Hello, June!']);
    await soon();
    tock.voice.forget();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(tock.ask).toHaveBeenCalledOnce();
  });
});
