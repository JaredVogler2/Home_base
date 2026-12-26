import { Hono } from 'hono';
import * as v from 'valibot';
import { SENTENCE_MAX, SPEAKER_IDS, spoken } from '../../../shared/voice.js';
import { describeError } from '../../log.js';
import { clientKey, readJson, requireSession, type AppEnv, type C } from '../env.js';
import { badRequest, HttpError, tooMany } from '../errors.js';

/**
 * One sentence, said aloud.
 *
 * A screen asks for the sentences that only its own household has — a child's name, a mission somebody typed — and
 * keeps what it is given. Nothing is kept here: the words come in, the sound goes out, and neither is written down
 * or sent anywhere else.
 */

const AskSchema = v.object({
  sentence: v.pipe(v.string(), v.maxLength(SENTENCE_MAX * 2)),
  speaker: v.picklist(SPEAKER_IDS),
});

/**
 * How much may be asked for in ten minutes. A new screen in a busy household has a hundred or two to get ready, and
 * then a few a day. The demo's own words all come with the app, so it is only ever asked for what somebody is trying
 * out; and as anybody may walk into a demo, all its visitors together have a limit too.
 *
 * It is counted here in memory, not in the database: what it guards is this copy of the server's own time.
 */
const WINDOW_MS = 10 * 60_000;
const FAMILY = { each: 300, together: Infinity };
const DEMO = { each: 60, together: 150 };
/** Sentences are made one at a time. With this many waiting, another would wait too long to be of use. */
const WAITING = 8;

let window = 0;
const counts = new Map<string, number>();
let waiting = 0;

function count(key: string, limit: number, now: number): void {
  const current = Math.floor(now / WINDOW_MS);
  if (current !== window) {
    window = current;
    counts.clear();
  }
  const asked = (counts.get(key) ?? 0) + 1;
  counts.set(key, asked);
  if (asked > limit) throw tooMany(Math.ceil(((current + 1) * WINDOW_MS - now) / 1000));
}

function whoAsks(c: C): string {
  return c.get('deps').config.demo ? `demo:${clientKey(c)}` : `family:${requireSession(c).householdId}`;
}

export const voiceRoutes = new Hono<AppEnv>().post('/', async (c) => {
  const { voice, config } = c.get('deps');
  const who = whoAsks(c);
  if (!voice) throw new HttpError('unavailable', 'This server does not make voices.');
  const asked = v.safeParse(AskSchema, await readJson(c, 4 * 1024));
  const sentence = asked.success ? spoken(asked.output.sentence) : '';
  if (!asked.success || sentence === '') throw badRequest('Send a sentence, and whose voice to say it in.');

  const now = c.get('now').getTime();
  const limits = config.demo ? DEMO : FAMILY;
  count('everybody', limits.together, now);
  count(who, limits.each, now);
  if (waiting >= WAITING) throw tooMany(5);

  waiting++;
  try {
    const sound = await voice.make(sentence, asked.output.speaker);
    return c.body(sound, 200, { 'Content-Type': 'audio/wav' });
  } catch (error) {
    console.error(`[voice] a sentence could not be made: ${describeError(error)}`);
    throw new HttpError('internal', 'That could not be said.');
  } finally {
    waiting--;
  }
});
