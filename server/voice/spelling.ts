/**
 * How a sentence is spelt for the voice.
 *
 * The voice works out how to say a word from its letters, and is wrong about a few that every family uses: it said
 * "Isla" as "Islam" and "bagels" with a soft g. Here is another spelling for each of those, which it says rightly.
 * Only the voice ever sees it. What is shown, and what a sentence is kept by, is the word as somebody wrote it.
 *
 * They were found in December 2026 by having it say "Hello, …!" to about five hundred names, the commonest ones and
 * some that are hard to read, and then two hundred and sixty things to buy, to do and to look forward to, with a
 * speech recogniser writing down what it heard. Each spelling was tried the same way, in more than one of the voices,
 * and was heard as the word, or as one that sounds the same.
 */
const NAMES: Record<string, string> = {
  ada: 'Aeda',
  anya: 'Ahnya',
  aoife: 'Eefa',
  aria: 'Ahria',
  bea: 'Bee',
  callum: 'Calum',
  eli: 'Eelye',
  elian: 'Ellian',
  elodie: 'Ellodie',
  eloise: 'Eloweeze',
  esme: 'Ezmay',
  iris: 'Eyeris',
  isla: 'Eyla',
  iyla: 'Eyla',
  javier: 'Hahvier',
  joaquin: 'Joaquín',
  jose: 'José',
  josue: 'Josué',
  kyrie: 'Kyree',
  leila: 'Layla',
  lila: 'Lyla',
  lilah: 'Lyla',
  matias: 'Matías',
  niamh: 'Neeve',
  rhys: 'Reese',
  rohan: 'Rohahn',
  rowan: 'Rowen',
  saoirse: 'Seersha',
  seamus: 'Shaymus',
  tobias: 'Tobyas',
  ximena: 'Himenna',
  xochitl: 'So-cheel',
};
const WORDS: Record<string, string> = {
  bagel: 'baygle',
  bagels: 'baygles',
  ballet: 'balay',
  comb: 'coam',
  croissant: 'krussahnt',
  croissants: 'krussahnts',
  diaper: 'dyper',
  diapers: 'dypers',
  dinosaur: 'dyna-sore',
  dinosaurs: 'dyna-sores',
  edamame: 'edda-mommy',
  kale: 'kail',
  karate: 'karahtee',
  kiwi: 'kee-wee',
  kiwis: 'kee-wees',
  parmesan: 'parmezan',
  pear: 'pair',
  pears: 'pairs',
  pita: 'peeta',
  pretzel: 'pretsel',
  pretzels: 'pretsels',
  ramen: 'rahmen',
  sourdough: 'sower-doh',
  spinach: 'spinnitch',
};
const SPELT = new Map(Object.entries({ ...NAMES, ...WORDS }));

const WORD = /[\p{L}\p{M}]+/gu;
/** A small number that the sentence ends with. */
const LAST_NUMBER = /(?<=^|\s)\d{1,2}(?=[.!?]?$)/;

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen';
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety';

function inWords(number: number): string {
  const ones = ONES.split(' ');
  if (number < ones.length) return ones[number]!;
  const tens = TENS.split(' ')[Math.floor(number / 10) - 2]!;
  return number % 10 === 0 ? tens : `${tens}-${ones[number % 10]}`;
}

/** A sentence as the voice is given it: as written, but for what it would read wrongly. */
export function spelt(sentence: string): string {
  return (
    sentence
      .replace(WORD, (word) => {
        const other = SPELT.get(word.toLowerCase());
        if (!other) return word;
        const capital = /^\p{Lu}/u.test(word);
        return capital ? other.charAt(0).toUpperCase() + other.slice(1) : other;
      })
      // Written as a numeral, it had the beginning of another word after it: "size 9 d…".
      .replace(LAST_NUMBER, (number) => inWords(Number(number)))
  );
}
