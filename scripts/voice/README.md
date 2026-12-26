# Recording what Tock says

Everything Tock says that is the same in every house is recorded ahead of time and ships with the app, in each of his
five voices. This folder makes those recordings. (What only one household has — a child's name, a mission somebody
typed — is made by the server when it is needed: `server/voice/`.)

## When a line changes

Everything he says is in `src/wall/voice/lines.ts`; what is said for a picture or a badge is in `shared/pictures.ts` and
`shared/badges.ts`. Change or add one, and `tests/server/recordings.test.ts` fails until it has been recorded:

```bash
npm run voice
```

It records whatever is missing for every speaker, takes out what is not said any more, and leaves the rest alone. A
sentence takes about ten seconds in each voice. Then listen to it, and commit what changed in `src/assets/voice/`.

To have one sentence said again, differently, because it sounds wrong to a person:

```bash
npm run voice -- hadley --again "Bins."
```

A word that is wrong however often it is said again needs another spelling for the voice: `server/voice/spelling.ts` has
the ones found so far. The same spellings are used for the sentences a household's own server makes.

## What it needs

- `ffmpeg`, with its MP3 encoder.
- Python 3 with `faster-whisper`, the speech recogniser: `pip install -r scripts/voice/requirements.txt`. To use a Python
  that is not the usual one, set `VOICE_PYTHON` to it.
- The recogniser's own model (`small.en`), which it fetches the first time. To use one already on the computer, set
  `VOICE_LISTENER` to its folder.

None of these ships with HOMEBASE. Everything runs on the computer in front of you, and nothing is sent anywhere.

## How a sentence is made

1. `sentences.ts` works out what is needed: every line with nothing typed into it, and everything the demo's made-up
   family would hear in a week.
2. The voice says the sentence (`server/voice/maker.ts`), its silences are trimmed and it is made as loud as every other
   one, and it is written as an MP3. A sentence of one or two words is said after another one and cut out at the silence
   between them: quite alone, "Eggs." was heard as "Eggheads." and "Drinks." as "Drinks, drinks."
3. The MP3 is played to a speech recogniser that has not been told what it should hear. If it hears the words, the
   recording is kept. If not, the sentence is said again from another starting point, up to twelve times.

This catches a wrong word, a clipped ending or a noise. It cannot say whether a sentence sounds *nice*: that takes a
person.

## What is in `src/assets/voice/`

For each speaker, `<speaker>.mp3` is every sentence, one after another; it plays from beginning to end in anything, for
whoever wants to listen through it. `<speaker>.json` says where each sentence is:

```json
"Welcome home!": [0, 7344, 1]
```

how far into the file it begins and how long it is, in bytes, and which starting point the voice said it from.
