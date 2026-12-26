import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { FIRST_SEED, sayOnce } from '../../server/voice/maker.js';
import { toWav } from '../../server/voice/sound.js';
import { isSpeakerId, SPEAKER_IDS, type SpeakerId } from '../../shared/voice.js';
import { asHeard } from '../../src/wall/voice/lines.js';
import type { RecordingIndex } from '../../src/wall/voice/recordings.js';
import { sentencesToRecord } from './sentences.js';

/**
 * Recording what Tock says (see README.md beside this).
 *
 *   npm run voice                        whatever is missing, for every speaker, and takes out what is not said any more
 *   npm run voice -- hadley tilly        the same for these speakers only
 *   npm run voice -- --again "Bins."     says a sentence again, differently, in place of the recording there is
 *
 * Every recording is played back to a speech recogniser that has not been told what it should hear, and is kept
 * only if it heard the words. Otherwise the sentence is said again, up to TRIES times.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'src/assets/voice');
const WORK = path.join(ROOT, '.data/voice');
/** The saying in hand. Named for this run, so that two speakers can be recorded at once. */
const TAKE = path.join(WORK, String(process.pid));
const TRIES = 12;

/** Words that sound the same, or are two spellings of one word: as heard, and as meant. */
const SAME_SOUND: Record<string, string> = {
  talk: 'tock',
  tok: 'tock',
  toc: 'tock',
  pyjamas: 'pajamas',
  yoghurt: 'yogurt',
  // "An ice cream": said at any speed, "an" and "and" are one sound.
  and: 'an',
  derry: 'dairy',
  darry: 'dairy',
  // Bea, of the made-up family.
  b: 'bea',
  bee: 'bea',
};
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const NUMBERS: Record<string, string> = {
  ...Object.fromEntries(ONES.map((word, n) => [String(n), word])),
  '20': 'twenty',
  '25': 'twentyfive',
  '50': 'fifty',
  '100': 'onehundred',
};

/** The words alone, run together: "grown-up" and "grown up" are the same thing to hear. */
function heardAs(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .split(/[\s-]+/)
    .map((word) => NUMBERS[word] ?? SAME_SOUND[word] ?? word)
    .join('')
    .replaceAll('alright', 'allright');
}

/** The recogniser, kept running: starting it takes longer than listening does. */
class Listener {
  private process: ChildProcessByStdio<Writable, Readable, null>;
  private lines: AsyncIterableIterator<string>;

  constructor() {
    const python = process.env.VOICE_PYTHON ?? 'python3';
    this.process = spawn(python, [path.join(ROOT, 'scripts/voice/listen.py')], {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    this.lines = createInterface({ input: this.process.stdout })[Symbol.asyncIterator]();
  }

  async hear(file: string): Promise<string> {
    this.process.stdin.write(`${file}\n`);
    const { value, done } = await this.lines.next();
    if (done) throw new Error('The recogniser stopped: see scripts/voice/README.md for what it needs.');
    return JSON.parse(value) as string;
  }

  close(): void {
    this.process.stdin.end();
  }
}

interface Recording {
  sound: Buffer;
  seed: number;
}

/** What there is already, by what it sounds like. */
async function readRecordings(speaker: SpeakerId): Promise<Map<string, Recording>> {
  const recordings = new Map<string, Recording>();
  try {
    const index = JSON.parse(await readFile(path.join(OUT, `${speaker}.json`), 'utf8')) as RecordingIndex;
    const whole = await readFile(path.join(OUT, `${speaker}.mp3`));
    for (const [sentence, [from, length, seed]] of Object.entries(index)) {
      recordings.set(asHeard(sentence), { sound: whole.subarray(from, from + length), seed });
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return recordings;
}

/** One file with every sentence after the other, and the list of where each is. */
async function writeRecordings(speaker: SpeakerId, sentences: string[], recordings: Map<string, Recording>) {
  const parts: Buffer[] = [];
  const lines: string[] = [];
  let at = 0;
  for (const sentence of sentences) {
    const recording = recordings.get(asHeard(sentence));
    if (!recording) continue;
    lines.push(`  ${JSON.stringify(sentence)}: [${at}, ${recording.sound.length}, ${recording.seed}]`);
    parts.push(recording.sound);
    at += recording.sound.length;
  }
  await writeFile(path.join(OUT, `${speaker}.mp3`), Buffer.concat(parts));
  await writeFile(path.join(OUT, `${speaker}.json`), `{\n${lines.join(',\n')}\n}\n`);
}

const run = promisify(execFile);
const convert = (from: string, settings: string, to: string) =>
  run('ffmpeg', ['-v', 'error', '-y', '-i', from, ...settings.split(' '), to]);

/** Without a header of its own, so that the sentences can be joined into one file and cut out of it again. */
const MP3 = '-c:a libmp3lame -b:a 48k -compression_level 0 -write_xing 0 -id3v2_version 0';
/** As the recogniser takes it. */
const TO_HEAR = '-ar 16000 -ac 1 -c:a pcm_s16le';

async function record(sentence: string, speaker: SpeakerId, first: number, listener: Listener) {
  const heardInstead: string[] = [];
  for (let seed = first; seed < first + TRIES; seed++) {
    const samples = await sayOnce(sentence, speaker, seed);
    if (!samples) {
      heardInstead.push('(too long or too short)');
      continue;
    }
    await writeFile(`${TAKE}.wav`, toWav(samples));
    await convert(`${TAKE}.wav`, MP3, `${TAKE}.mp3`);
    // What is listened to is what ships, not what it was made from.
    await convert(`${TAKE}.mp3`, TO_HEAR, `${TAKE}-to-hear.wav`);
    const heard = await listener.hear(`${TAKE}-to-hear.wav`);
    if (heardAs(heard) === heardAs(sentence)) {
      if (seed !== first) console.log(`${speaker}: ${sentence}  (try ${seed - first + 1})`);
      return { sound: await readFile(`${TAKE}.mp3`), seed };
    }
    heardInstead.push(heard);
  }
  console.log(`${speaker}: ${sentence}  NOT HEARD RIGHT: ${heardInstead.join(' / ')}`);
  return null;
}

const args = process.argv.slice(2);
const againAt = args.indexOf('--again');
const again = againAt >= 0 ? asHeard(args.splice(againAt, 2)[1] ?? '') : null;
const unknown = args.filter((arg) => !isSpeakerId(arg));
if (unknown.length > 0) throw new Error(`No such speaker: ${unknown.join(', ')}`);
const speakers = args.length > 0 ? args.filter(isSpeakerId) : SPEAKER_IDS;

const sentences = await sentencesToRecord();
if (again !== null && !sentences.some((sentence) => asHeard(sentence) === again)) {
  throw new Error('That is not one of the sentences that are recorded.');
}
await mkdir(OUT, { recursive: true });
await mkdir(WORK, { recursive: true });
const listener = new Listener();
let failed = 0;
for (const speaker of speakers) {
  const recordings = await readRecordings(speaker);
  const wanted = sentences.filter(
    (sentence) => asHeard(sentence) === again || !recordings.has(asHeard(sentence)),
  );
  let made = 0;
  for (const sentence of wanted) {
    const last = recordings.get(asHeard(sentence));
    const recording = await record(sentence, speaker, last ? last.seed + 1 : FIRST_SEED, listener);
    if (!recording) failed++;
    else recordings.set(asHeard(sentence), recording);
    // Now and then, so that stopping half-way loses little.
    if (++made % 20 === 0) await writeRecordings(speaker, sentences, recordings);
  }
  await writeRecordings(speaker, sentences, recordings);
  console.log(`${speaker}: ${made} recorded, ${sentences.length} in all`);
}
listener.close();
for (const end of ['.wav', '.mp3', '-to-hear.wav']) await rm(TAKE + end, { force: true });
if (failed > 0) {
  console.log(`${failed} could not be got right. Say them again with --again, or change the words.`);
  process.exitCode = 1;
}
