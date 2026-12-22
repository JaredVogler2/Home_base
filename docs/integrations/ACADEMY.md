# HOMEBASE and the Training Academy

The Training Academy is a separate children's learning game, in its own repository, on its own address. It keeps
every player and all their progress in the browser of the device it is played on. HOMEBASE does not reach into
it, and it does not reach into HOMEBASE: all that passes between them is what stands after the `#` of an address
as the wall's screen goes from one to the other.

This page says how the wall goes there and back, the two ways a child's progress comes into HOMEBASE (with the
boat, and from a file), and what has and has not been checked.

## There and back

### Going to the Academy

- A parent turns the Academy on in HOMEBASE settings and chooses its address. Only an `https` address whose host
  is on the deployment's allow-list is accepted (`checkAcademyUrl` in `shared/settings.ts`: the Academy's public
  host by default, more with `HOMEBASE_ACADEMY_HOSTS`). No user name, password, query string or `#` part is
  allowed, so nothing about a child can ride along in the address. The server refuses anything else, and the wall
  checks it again before a tap goes anywhere.
- On the wall, the Academy room is one big boat. Tapping it navigates the whole screen to that address
  (`window.location.assign`, in `src/wall/scenes/Academy.tsx`). There is no iframe and no shared storage, and
  nothing about the child goes along.
- The boat adds two things after a `#`, where no server is ever sent them (`src/wall/trip.ts`): `back`, the
  address of this wall, and `trip`, a number made up for this one trip.
- The Academy cannot be framed even if we wanted to: its hosting config (`vercel.json` in the Academy repository)
  sends `X-Frame-Options: DENY` and `Content-Security-Policy: … frame-ancestors 'none'` on every path. It also sends
  `Referrer-Policy: no-referrer` and `Cross-Origin-Opener-Policy: same-origin`.

### Coming back

HOMEBASE cannot put a button inside another site, so the Academy has one of its own (`src/app/house.ts` in the
Academy's repository). Opened by the boat, the Academy:

- begins at its front door, "Who is playing?", even if somebody else played in the same tab just before, so that
  one child's play is never saved under another's picture;
- shows a picture of a house at the top of the screen, which leads back to the address it was given;
- goes back by itself when nobody has touched it for five minutes, so the wall is not left standing at the
  Academy all night.

It comes back to `/wall#trip=…` with the number it was given. The wall greets the child if a trip is remembered (in
`localStorage`, for six hours), however they came back, and takes the `#` off the address.

The Academy accepts an `https` address, or a plain `http` one that is inside a home (`localhost`, `192.168.…`,
`….local`), and shows no house for anything else. Opened any other way, it shows no house either. An Academy from
before this change ignores what stands after the `#`; the browser's own back button or gesture still works, as does
opening HOMEBASE again.

## Progress that comes home with the boat

Off until a grown-up has said yes twice, once in each place. Setting it up, once:

1. **On the wall**, sail to the Academy, open Grown-ups there, and switch on "Tell our home screen what was
   played". The switch is there only when a home screen opened the game, and the yes is for that one address.
2. Let the child play, and come home.
3. **On a phone**, *Family → Training Academy → Who is this?* shows the picture they chose. Say which child it is.

From then on each homecoming brings what is new. The Academy's own side is described in its `docs/ARCHITECTURE.md`
("The way back to a family's own home screen").

**What comes.** The Academy adds `played` beside `trip` in the address it goes back to:

```json
{ "v": 1, "players": [{ "id": "…", "picture": "moon",
  "sittings": [["sitting id", "ng-same-amount-01", 1773068640000, 1, 5, 1]] }] }
```

A sitting is its id, the activity, when it began, whether it was finished, how many answers were given, and how
many of those with help (by the rule below). It is the last two weeks, at most 120 sittings for everyone together.
No nickname, no answers, nor whether any was right.

**What the wall does with it** (`src/wall/trip.ts`). It reads it only if the number is the one it gave out for
this trip, takes it off the address at once, and sends it to `POST /api/academy/arrive`. If that does not get
through it says nothing and keeps nothing: the Academy sends the same two weeks next time.

**What the server does with it** (`arriveFromAcademy` in `server/domain/academy.ts`):

- It checks the shape from scratch (`checkAcademyReport` in `shared/academy.ts`): version 1, at most 8 players and
  200 sittings, every id and number within limits. Anything else is refused whole. It is refused, too, when the
  Academy is switched off in HOMEBASE.
- **A player a parent has linked to a child:** the sittings go into the same record as a file's, by the same
  rules (below): new ones are added, unfinished ones brought up to date, finished ones never changed, stars by the
  family's own settings and never twice. A sitting that comes by boat and by file is one sitting.
- **Anybody else:** only that somebody with this picture was here, and when (table `academy_arrivals`, at most 16).
  What they played is not kept. If nobody names them, they are forgotten 60 days after they were last here.
- Naming somebody (the `academy.link` operation) is for parents, is a yes to keeping what they play, and works only
  for a player who has really come home. What was played in the two weeks before arrives with the next homecoming.

**What it is not.** It is not proof. A report comes from a browser in the family's own kitchen, and whoever can use
the wall could make one up, as they could edit a file. That is why it is never asked how many stars anything is
worth, and why the daily limit is the server's. It brings only what was played in the browser of a screen that
the boat sailed from: a child who plays on a tablet of their own is brought in with a file.

**Why this way.** An earlier version of this page proposed a pairing code, a credential kept in the Academy, and an
event sent to HOMEBASE for each finished sitting. That needs the Academy to be allowed to talk to another server,
and a lasting key in a child's browser. The way home was already there and needs neither: the Academy's
Content-Security-Policy still lets it talk to nobody. What is given up is that nothing arrives until the screen
comes home.

## Progress from a file (the import)

For play on another device, or for a family that would rather do it by hand.

For a parent, step by step:

1. **In the Academy**, open the grown-ups' area, choose the player and save an export. The Academy writes a JSON
   file (format `training-academy.profile-export`, `formatVersion` 1) holding that player, their sittings and
   their answers, with a checksum.
2. **In HOMEBASE**, on the parent page, choose the child the player belongs to, pick the file, and say yes to
   bringing that child's Academy progress in.
3. The phone sends `POST /api/academy/import` with `{ profileId, consent: true, file }`. Requests are limited to
   about 2 MB.
4. The server checks everything again, whatever the phone said:
   - only a parent (owner or guardian) may do it: not a carer, not a child's screen, and not the wall — unless a
     parent has unlocked the wall with their PIN, when for a few minutes it acts as that parent (the export file
     is saved on the screen the Academy was played on, which is usually the wall);
   - `consent` must be exactly `true`;
   - the child must be in this family and not put away;
   - the file must be an Academy export of a version HOMEBASE knows, the right shape, within size limits (at most
     5,000 sittings and 50,000 answers, with every id length-limited), all for one player, and its checksum must
     match. The checksum is the Academy's own (cyrb53 over a key-sorted JSON of `{ profile, sessions, attempts }`),
     ported unchanged into `shared/academy.ts`. It catches a damaged or edited file. It is not a signature: a
     family can edit its own file, which is one reason the file is never trusted for stars (below).
5. On the first import the child is **linked** to the Academy player's made-up id, with who said yes and when.
   One player can be linked to only one child in a family, and one child to only one player. To change either,
   the parent unlinks first. The error message says so.
6. Each sitting in the file becomes one row. Sending the same file again adds nothing. A later, longer export adds
   only the sittings that are new, and brings up to date any sitting that was unfinished last time. A sitting
   that is already finished never changes again.
7. The reply says how many sittings were new, updated or already there, and how many stars were given or held
   back by the daily limit.

**What is kept**, per sitting (table `academy_sessions`):

| Field | What it is |
| --- | --- |
| `session_id` | The Academy's own id for the sitting (what makes a second import add nothing). |
| `world` | The island. Sittings don't record it, so it is worked out from the activity id's first two letters, which every current Academy content pack follows (`rc` reading-cove, `ng` number-garden, `rr` robot-ridge, `mf` memory-forest, `ii` inventor-island, `eh` explorer-harbor, `ml` music-lab). An unknown prefix is stored as `other`. |
| `lesson_id` | The activity id. |
| `local_date` | The day the sitting began, in the family's own time zone. |
| `completed` | Whether the Academy marked the sitting finished. |
| `attempts` | How many answers were given, counting each try. |
| `independent` | How many of those were given alone (see the rule below). |
| `supported` | How many were given with help. |
| `credit_tx` | The star-ledger line, if the sitting earned stars. |

The link (table `academy_links`) holds the child, the player's made-up id, who consented and when, and the time
of the last import.

**The supported / independent rule.** The Academy records three kinds of help on each answer: a hint shown first
(`hintLevel` > 0, `assistance: 'hint'`), a grown-up helping (`assistance: 'adult'`), and another try after a first
answer that wasn't it (`tryIndex` > 0). By then the game has shown that the first answer was wrong, and in a
multiple-choice question it has taken that choice away. An answer with any of these is **supported**. Every other
answer is **independent**. These are the same three things the Academy counts as an assisted answer. The stage
(the Academy's "guided" practice or the child's own go) is not used. What counts is the help actually given.

**What is not kept:** the Academy nickname, the avatar (but for a player nobody has named yet, above), the answers
given, whether they were right, any per-answer
or per-sitting timing, the Academy's diagnostic tallies, its skill ids and its settings. None of these are copied
out of the file. The file itself is not stored. No HOMEBASE history event is written per sitting, so the import
adds no new tracking. The only record of the import is one audit entry with the counts.

**Stars for taking part.** These are off unless a parent turns them on (`academy.participation` in settings:
`enabled`, `starsPerSession`, `dailyCap`).

- A sitting earns only if it is finished. Being right, being quick and doing the same thing again never earn
  anything extra.
- Each newly finished sitting earns `starsPerSession`, until the child reaches `dailyCap` stars for that day. Stars
  given in earlier imports for the same day count towards the cap. A sitting that would go over is held back
  (partly or wholly), and the reply says how many.
- Whether a sitting earns is **decided once**, at the import where HOMEBASE first sees it finished, using the
  settings at that moment. A sitting brought in while stars were off does not earn later when they are turned on.
- A sitting dated in the future, or more than 60 days before today, is kept but never earns.
- Stars go through the star ledger (`post()` in `server/domain/ledger.ts`) with the key `academy:<sittingId>`, so
  the same sitting can never be paid twice. That holds for a resent file, two phones at once, and unlinking then
  linking again. The household's `bank.spendRatePercent` scales the spendable stars exactly as for missions and
  routines. Lifetime stars are not scaled.
- The number of stars always comes from the family's own settings on the server. The file is never asked how many
  stars anything is worth.

**What parents and carers see.** `GET /api/academy/summary?profileId=…&weeks=…` (owner, guardian or carer;
`weeks` from 1 to 26, 8 by default). For each island over those weeks: sittings, how many were finished, answers,
and how many answers were independent or supported. Every count comes with what it is out of, plus the time of the
last import. It covers one child only, with no ranking and no comparison with brothers or sisters. A child with no
import shows `linked: false` and nothing else. Nothing is invented to fill the gap.

### Disconnecting and deleting

- **Unlink** (the `academy.unlink` operation, for parents) deletes the child's link and **every Academy sitting**
  stored for that child, and writes an audit entry. Stars already given stay in the ledger and in the child's
  wallet and lifetime totals. Rewards are not taken back.
- After unlinking, the same or a different player can be linked by importing again, or by naming them again when
  they next come home with the boat (switch it off in the Academy to stop them being asked about). Sittings that were paid for
  before are not paid again.
- If a child's profile is ever deleted outright, its link and sittings go with it (database cascade).
- Nothing is ever deleted in the Academy. Its data is on the child's device, under the family's control there.

### A child who never links

A child can play the Academy without any of this. HOMEBASE works the same whether or not a child is linked, and
both ways of bringing progress in can be ignored for good.

## Verified / not verified

**Verified** (by reading the Academy's source at the time of writing, and by HOMEBASE's tests):

- The export format: `format: 'training-academy.profile-export'`, `formatVersion: 1` (not `version`), `exportedAt`
  (ms), `app: { version, dataVersion }`, `profile`, `sessions`, `attempts`, `checksum`, from
  `src/storage/transfer.ts` (`buildBundle`, `readBundle`) and `src/storage/repository.ts` (`exportProfile`).
- The checksum: `cyrb53:` plus 14 hex digits over `stableStringify({ profile, sessions, attempts })`, with sittings
  and answers sorted by id, from `src/storage/checksum.ts`. HOMEBASE's port is tested against the Academy's own
  functions on random JSON values. A file sealed by the Academy's own `checksumOf` is accepted.
- The record shapes, from `src/engine/schema.ts` (`ProfileSchema`, `LessonSessionSchema`, `AttemptSchema`).
  HOMEBASE's synthetic fixtures pass the Academy's own `parseProfile`, `parseLessonSession` and `parseAttempt`
  unchanged.
- How help is recorded on an answer (`tryIndex`, `hintLevel`, `assistance`), from `src/engine/session.ts`.
- That a sitting record has no island field, and that every activity in `src/content/packs/*.json` and
  `src/content/lessons.lock.json` starts with its island's two-letter prefix.
- `X-Frame-Options: DENY` and `frame-ancestors 'none'`, from the Academy's `vercel.json`.
- The whole trip with progress, on 2026-12-22, by hand-written script in one browser with both real programs running
  on one machine: an activity played to its end, the switch turned on, the way home, the picture named on a phone,
  the next trip's sitting and stars, and nothing more on the trip after. Each side's part is in its own tests:
  `tests/client/trip.test.ts`, `tests/server/academy.test.ts` ("what comes home with the boat") and
  `e2e/records.spec.ts` here; `e2e/house.spec.ts` and `tests/game/report.test.ts` in the Academy.

**Not verified:**

- The trip with progress between the two deployed sites, or on the display.
- An export made by the live, deployed Academy. HOMEBASE's tests use synthetic files built the way `buildBundle`
  builds them. The Academy's `transfer.ts` cannot be imported from HOMEBASE's tests without the Academy's own
  build setup (it uses an `@/` path alias), so `buildBundle` itself was not called.
- That the deployed site actually sends the headers in its `vercel.json` (observed earlier; re-check against the
  live site).
- That future Academy activities will keep the two-letter prefix convention. A new prefix is stored as `other`
  until the table in `shared/academy.ts` is updated.
- How large real exports get. An Academy export can be up to 5 MB by its own limit, while HOMEBASE accepts about
  2 MB.
- The parent page for the import and the summary (*Family → Training Academy*, `src/parent/pages/AcademyPage.tsx`)
  is built and tested in a browser with a made-up export, in Chromium and in WebKit (`e2e/records.spec.ts`:
  consent first, a wrong file turned away, the same file twice adds nothing). What has not been tried is a file
  exported by the real Academy on a real phone.
