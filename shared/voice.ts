/**
 * Tock's voice: what both ends agree on.
 *
 * Every sentence the wall says is made by one voice (Phonon; see docs/ASSETS.md). The ones every household hears
 * were made ahead of time and ship with the app. The ones that belong to one household — a child's name, a mission
 * somebody typed — are made by HOMEBASE's own server, a sentence at a time, and kept on the wall that asked.
 * Nothing about them goes to anybody else.
 */

export interface SpeakerInfo {
  /** The name the voice was published under. */
  name: string;
  /** What it is like, for a grown-up choosing. */
  about: string;
}

/** Who can be Tock. All of them were designed, not recorded: there is no real person behind any of them. */
export const SPEAKERS = {
  harper: { name: 'Harper', about: 'clear and friendly' },
  hadley: { name: 'Hadley', about: 'warm and even' },
  juniper: { name: 'Juniper', about: 'bright and cheerful' },
  tilly: { name: 'Tilly', about: 'British, bright' },
  teddy: { name: 'Teddy', about: 'British, lively' },
  godmother: { name: 'Fairy Godmother', about: 'cosy and slow' },
} as const satisfies Record<string, SpeakerInfo>;

export type SpeakerId = keyof typeof SPEAKERS;
export const SPEAKER_IDS = Object.keys(SPEAKERS) as SpeakerId[];
export const DEFAULT_SPEAKER: SpeakerId = 'harper';

export function isSpeakerId(value: unknown): value is SpeakerId {
  return typeof value === 'string' && Object.hasOwn(SPEAKERS, value);
}

/** The longest sentence the voice is ever asked for. Nothing a household can type is as long. */
export const SENTENCE_MAX = 200;

const DRAWN = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u{FE0F}\u{20E3}]/gu;

/**
 * A sentence as the voice is given it: the words and their punctuation, without what is only for the eye. Both the
 * wall and the server put every sentence through this, so the same words are always the same sentence. Empty when
 * there is nothing in it to say.
 */
export function spoken(words: string): string {
  const plain = words
    .normalize('NFC')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/["“”„«»]/g, '')
    // "6 × Bananas" is six bananas.
    .replace(/(\d)\s*×\s*/g, '$1 ')
    .replace(DRAWN, ' ')
    .replace(/[\p{C}\s]+/gu, ' ')
    .replace(/ +([.,!?;:])/g, '$1')
    .trim();
  if (!/[\p{L}\p{N}]/u.test(plain)) return '';
  const fitted =
    plain.length < SENTENCE_MAX ? plain : plain.slice(0, SENTENCE_MAX - 1).replace(/\s+\S*$/, '');
  // Without an end, a sentence trails off.
  return /[.!?:…]$/.test(fitted) ? fitted : `${fitted}.`;
}
