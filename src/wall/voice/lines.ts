import { BADGE_IDS, badgeInfo } from '../../../shared/badges';
import type { Occurrence, Profile, Reward, RoutineStep, ShoppingItem, Snapshot } from '../../../shared/model';
import {
  ACTION_PICTURE_IDS,
  actionInfo,
  CHILD_REQUEST_PICTURES,
  DAY_PICTURE_IDS,
  dayInfo,
  REWARD_PICTURE_IDS,
  rewardInfo,
  SHOPPING_PICTURE_IDS,
  shoppingInfo,
  type DayPictureId,
  type ShoppingPictureId,
} from '../../../shared/pictures';
import { describeItem } from '../../../shared/shopping';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import { spoken } from '../../../shared/voice';
import { childrenOf } from '../derive';

/**
 * Everything Tock says, in one place.
 *
 * A line is a sentence, or a few said one after another. It is kept in sentences because that is how his voice is
 * made and kept: "Done!" is one recording however many missions there are, and only the sentence with somebody's
 * own words in it has to be made for them. So a line is always split at a full stop, and a name or a title that a
 * grown-up typed always stands in the shortest sentence that sounds right.
 */

export type Line = string | readonly string[];

/** A line as it is written beside him. */
export const written = (line: Line): string => (typeof line === 'string' ? line : line.join(' '));

/** A line as his voice is given it: its sentences, in turn. */
export const sentencesOf = (line: Line): string[] =>
  (typeof line === 'string' ? [line] : line).map(spoken).filter((sentence) => sentence !== '');

/** What somebody typed, as a sentence of its own. */
const own = (words: string): string => (/[.!?…]$/.test(words) ? words : `${words}.`);

/** The lines that are the same in every house. */
const SAME = {
  welcomeHome: 'Welcome home!',
  whoIsPlaying: 'Who is playing?',
  whoIsHere: ['Who is here?', 'Tap your picture.'],
  roomResting: ['That room is having a rest.', 'Let’s try again later.'],

  // The first visit.
  tapYourPicture: 'First, tap your picture.',
  tapARoom: ['Then tap a room to go in.', 'Here are your missions.'],
  whereStarsLive: 'Your stars live here.',
  hearAgain: 'Tap here, and I will say it again.',
  offYouGo: 'Off you go!',

  // Missions and routines.
  youDidIt: 'You did it!',
  wellDone: ['Well done!', 'A grown-up will come and see.'],
  timeIsUp: ['Time is up.', 'All done?'],
  backOnTheBoard: ['That is all right.', 'It is back on the board.'],
  askedForHelp: 'I have asked a grown-up to come and help.',
  notToday: ['All right.', 'Not today.'],
  nothingToDo: 'Nothing to do just now.',
  whatShallWeDo: 'What shall we do?',
  oneMore: ['That is all right.', 'One more to do.'],
  allFinished: ['All done!', 'Well done.'],

  // Stars and rewards.
  thinkingAboutIt: 'A grown-up is thinking about it.',
  askedForYou: 'I have asked a grown-up for you.',
  starsAreBack: ['All right.', 'Your stars are back.'],
  savingForIt: ['Good idea.', 'I will keep it by the piggy bank.'],
  aStarForYou: ['A grown-up said yes.', 'A star for you!'],
  starsForYou: ['A grown-up said yes.', 'Stars for you!'],

  // The pantry.
  basketEmpty: 'The basket is empty.',
  whatWeNeed: 'This is what we need.',
  whatWouldYouLike: ['What would you like?', 'Tap a picture.'],
  whoIsAsking: ['Who is asking?', 'Tap your picture.'],

  // The week, and the way to the family's own calendar.
  ourWeek: 'This is our week.',
  calendarShut: ['The calendar did not open.', 'A grown-up can open it by hand.'],

  // The boat to the Academy.
  boatReady: ['The boat goes to the Academy.', 'Tap the boat!'],
  boatResting: 'The boat is resting today.',
  offWeGo: ['Off we go!', 'See you when you come back.'],
} as const satisfies Record<string, Line>;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** What the wall calls a day: how many days from today it is, and which weekday (0 = Sunday). */
export function dayName(ahead: number, weekday: number): string {
  return ahead === 0 ? 'Today' : ahead === 1 ? 'Tomorrow' : (WEEKDAYS[weekday] ?? '');
}

type Child = Pick<Profile, 'nickname' | 'independent'>;

export const tock = {
  ...SAME,

  iAm: (guide: string): Line => ['Hello!', `I am ${guide}.`],
  ourHouse: (guide: string): Line => ['Hello!', `I am ${guide}.`, 'This is our house.'],
  hello: (child: Child): Line =>
    child.independent ? `Hello, ${child.nickname}!` : `Hello, little ${child.nickname}!`,

  tapAPicture: (child: Child): Line => `${child.nickname}, tap a picture.`,
  noMissions: (child: Child): Line => `No missions today, ${child.nickname}.`,
  allDone: (child: Child): Line => `All done, ${child.nickname}!`,
  mission: (mission: Pick<Occurrence, 'say' | 'picture' | 'title'>): Line =>
    mission.say ?? (actionInfo(mission.picture).say || own(mission.title)),
  missionDone: (title: string): Line => [own(title), 'Done!'],
  step: (step: Pick<RoutineStep, 'say' | 'picture' | 'title'>): Line =>
    step.say ?? (actionInfo(step.picture).say || own(step.title)),
  routineDone: (title: string): Line => `${title} is all done today.`,

  yourStars: (child: Child): Line => `${child.nickname}, these are your stars.`,
  noStars: (child: Child): Line => [`No stars yet, ${child.nickname}.`, 'Missions make stars.'],
  howFar: (child: Child): Line => [
    `This shows how far you have come, ${child.nickname}.`,
    'It only ever grows.',
  ],
  reward: (reward: Pick<Reward, 'say' | 'picture' | 'title'>): Line =>
    reward.say ?? (rewardInfo(reward.picture).say || own(reward.title)),
  rewardAgreed: (title: string): Line => ['Yes!', own(title)],
  rewardHere: (title: string): Line => [own(title), 'Enjoy!'],
  badge: (badge: string): Line => badgeInfo(badge).say,

  item: (item: Pick<ShoppingItem, 'text' | 'quantity' | 'unit'>): Line => own(describeItem(item)),
  whatWouldYouLikeChild: (child: Child): Line => [
    `${child.nickname}, what would you like?`,
    'Tap a picture.',
  ],
  askedFor: (picture: ShoppingPictureId): Line => [
    `I have asked for ${shoppingInfo(picture).label.toLowerCase()}.`,
    'A grown-up will have a look.',
  ],

  day: (name: string, labels: readonly DayPictureId[]): Line =>
    labels.length > 0
      ? [`${name}:`, ...labels.map((label) => dayInfo(label).say)]
      : [`${name}.`, 'Nothing special.'],
  toWear: (picture: Parameters<typeof actionInfo>[0]): Line => actionInfo(picture).say,
};

/** What two sentences have in common when one recording does for both: the words, and whether it is a question. */
export const asHeard = (sentence: string): string =>
  sentence
    .toLowerCase()
    .replace(/[^\p{L}\p{N}?\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The sentences of all these lines, each once. */
export function sentencesOfAll(lines: readonly Line[]): string[] {
  const sentences = new Map<string, string>();
  for (const sentence of lines.flatMap(sentencesOf)) {
    const heard = asHeard(sentence);
    if (!sentences.has(heard)) sentences.set(heard, sentence);
  }
  return [...sentences.values()];
}

/** Stands in for whatever a household types, to find what is left of a line without it. */
const TYPED = 'Somebody';

/**
 * Every sentence that any house can hear with nothing typed into it: the lines above, and what is said for each
 * picture, badge and day. All of these are recorded (see scripts/voice), and a test fails if one is not.
 */
export function sameEverywhere(): string[] {
  const child: Child = { nickname: TYPED, independent: true };
  return sentencesOfAll([
    ...Object.values(SAME),
    tock.ourHouse(DEFAULT_SETTINGS.guideName),
    ...['Today', 'Tomorrow', ...WEEKDAYS].map((name) => tock.day(name, [])),
    ...DAY_PICTURE_IDS.map((id) => dayInfo(id).say),
    ...BADGE_IDS.map((id) => tock.badge(id)),
    tock.badge('one this copy has not heard of'),
    // A mission or a reward made from a picture starts out with the picture's own name for a title.
    ...ACTION_PICTURE_IDS.flatMap((id) => [actionInfo(id).say, tock.missionDone(actionInfo(id).label)]),
    ...REWARD_PICTURE_IDS.flatMap((id) => [rewardInfo(id).say, tock.rewardAgreed(rewardInfo(id).label)]),
    tock.rewardHere(TYPED),
    ...SHOPPING_PICTURE_IDS.flatMap((id) => [shoppingInfo(id).say, own(shoppingInfo(id).label)]),
    ...CHILD_REQUEST_PICTURES.map((id) => tock.askedFor(id)),
    tock.whatWouldYouLikeChild(child),
    tock.noStars(child),
    tock.howFar(child),
  ]).filter((sentence) => !sentence.includes(TYPED));
}

/**
 * Every sentence this household could hear today, the likeliest first. The wall sees to it that it has them all
 * before anybody asks (see ./voice), so that a child's name is said as promptly as anything else.
 */
export function linesFor(view: Snapshot): string[] {
  const children = childrenOf(view);
  const doing = children.filter((child) => child.independent);
  const today = view.occurrences.filter((occurrence) => occurrence.date === view.today);
  const runs = view.runs.filter((run) => run.date === view.today);
  const rewards = view.rewards.filter((reward) => reward.status === 'active');
  return sentencesOfAll([
    tock.iAm(view.household.settings.guideName),
    ...children.map(tock.hello),
    ...doing.flatMap((child) => [tock.tapAPicture(child), tock.yourStars(child), tock.allDone(child)]),
    ...today.map(tock.mission),
    ...view.routines.flatMap((routine) => routine.steps.map(tock.step)),
    ...runs.flatMap((run) => run.steps.map(tock.step)),
    ...rewards.map(tock.reward),
    ...children.map(tock.whatWouldYouLikeChild),
    ...today.map((mission) => tock.missionDone(mission.title)),
    ...view.routines.map((routine) => tock.routineDone(routine.title)),
    ...doing.flatMap((child) => [tock.howFar(child), tock.noMissions(child), tock.noStars(child)]),
    ...view.redemptions.map((redemption) => tock.rewardAgreed(redemption.title)),
    ...rewards.map((reward) => tock.rewardAgreed(reward.title)),
    ...view.items.filter((item) => item.status !== 'declined').map(tock.item),
  ]);
}
