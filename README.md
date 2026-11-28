# Pony Games

A small collection of letter, number and spelling games, hosted on GitHub
Pages: https://eubanksd55.github.io/pony-games/

Two skins of the same games: **Ponies** and **Dinos**. Switch on the hub.

## File layout

All files live at the repo root; there is no build step and no dependencies.

| File               | Purpose                                              |
| ------------------ | ---------------------------------------------------- |
| `index.html`       | Hub: game list, skin switch, glyph and word pickers  |
| `letters.html`     | Letters - hear it, find it on the board              |
| `trace.html`       | Letters - write it with a finger                     |
| `vowels.html`      | Sounding out - hear a word, fill in its middle vowel |
| `first.html`       | Sounding out - hear a word, pick its first b, d or p |
| `read.html`        | Sounding out - read a word, tap its picture          |
| `spell-write.html` | Spelling - hear a word, write it letter by letter    |
| `spell-find.html`  | Spelling - hear a word, pick it out of a lineup      |
| `spell-build.html` | Spelling - put the jumbled letters back in order     |
| `shared.css`       | Shared styles and both skin palettes                 |
| `shared.js`        | Shared runtime, defines the global `PG`              |
| `proof.html`       | Bench tool, not linked from the games                |
| `voices.html`      | Bench tool: lists the voices this browser shares     |
| `audition/`        | Voice audition page and clip generator (throwaway)   |
| `docs/`            | Research behind planned work (recorded voice)        |
| `app/`             | iPad app shell (Capacitor). See below                |

## Adding a new game

A new game is one HTML file at the repo root that links the shared files:

```html
<link rel="stylesheet" href="shared.css">
...
<script src="shared.js"></script>
```

Then add a link to it from `index.html` so it shows up on the hub.

Both `shared.css` and `shared.js` are required. If either fails to load, the
game renders unstyled and non-functional, so keep the paths relative and flat.

## What she practises

Two stored sets, both edited on the hub and again on each game's title screen,
and both shared by every game that uses them.

**Letters** - the glyph picker covers `a-z` and `0-9`. Stored per device under
`focus`; a device that has never set one starts on the "tricky nine"
(`b d p q g j i y w`), not on the whole alphabet.

**Words** - this week's spelling list, stored per device under `words`, and
edited by typing them in rather than by changing code. A device that has never
set one starts on `zero one two three the`. Words are plain lowercase `a-z`;
anything else is stripped on the way in, because the glyph geometry has no
apostrophe and the tracing game could not draw one.

Three rules worth knowing before changing the games:

- **Distractor tiles are drawn from the whole alphabet, not just her set.**
  The board grows to nine tiles and a focus set may be much smaller than
  that. A board that cannot fill is a board she can finish by elimination.
- **A numeral has a name but no initial sound.** Sounds mode skips digits and
  asks by name instead; `PG.hasSound(g)` is the check.
- **Every card in a word lineup is the same width.** Cards sized to their own
  words let her answer by silhouette - "the" is visibly the short one - which
  is exactly the reading she is meant to be doing instead. `PG.wordSVG` takes
  a `cells` option for this; `spell-find.html` passes the longest word in the
  lineup.

## Sounding out

`vowels.html` keeps its own word bank: about 140 three-letter words with a
short vowel in the middle, some with an emoji picture and some listen-only.
They live in the game, not in `shared.js`, because no other game uses them
and they are not this week's list.

- **A wrong vowel is only spoken back if it makes a word on the `SAFE`
  list.** `hat` with an `o` becomes "That says hot", which is the lesson.
  Anything not on the list just buzzes and nothing lands in the slot, so a
  wrong tap can never put an unwanted word on screen. Add to `SAFE`
  deliberately.
- **Vowel hints use `PG.KEYWORD`**, so this game and the letters game anchor
  each sound to the same word. `e` is "elephant", not "egg": across much of
  Texas "egg" is said "ayg".
- **Missed words come back** three rounds later, and up to four lead off the
  next game, stored per device under `vowelreview`.

## First Sounds

`first.html` is the b / d / p drill inside real words, built on Pony
Vowels: the slot is the first letter instead of the middle. She can turn
b, d or p off on its title screen (two is the floor), stored under
`firstset`; misses carry over under `firstreview`.

- **Same `SAFE` rule as Pony Vowels.** A wrong first letter is only
  spoken back if it makes a word on the list: big with a d becomes
  "That says dig". Most words are picked to have such a pair.
- **No picture during the question.** Almost no d word has a clear
  emoji, so a picture on screen would tell her "not d" before she has
  listened. The picture shows only after she answers.

## Read It

`read.html` is blending: a three-letter word, no audio, and three
pictures. Misses carry over under `readreview`.

- **The voice never says the word before she answers.** Speech engines
  cannot say bare sounds, so the game cannot model the blend aloud.
  Instead a dot slides slowly under each letter (Slide again replays it)
  and tapping a letter says its `PG.KEYWORD`. A grown-up beside her
  saying the sounds is the intended way to start.
- **The two wrong pictures are chosen to force a full read.** One shares
  the word's first letter and one does not, each as close to the word as
  the bank allows (bug: bus and mug). Two that both shared the first
  letter would let her skip the end; two that shared nothing would let
  the first letter answer it.
- **Every emoji in the bank is used once**, and pictures with two good
  names (scissors for cut) are left out, because she has to name the
  picture to herself to match it.

## Speech

All speech goes through `PG.speak`, and every stop through `PG.hush()`.
Never call `speechSynthesis.cancel()` from a game.

- **Chrome can drop a line spoken straight after a cancel.** `hush` only
  cancels what is actually playing, and the next line waits a short beat
  after it. When nothing is playing a line starts at once, inside the
  tap, which iOS needs for its first line.
- **Device voices are listed first.** Online voices (Chrome's "Google US
  English", Edge's "Online (Natural)" ones) can fail without an error.
- **A line that has not started in two seconds is retried once**, on a
  device voice if the failing one was online, and that voice is kept for
  the visit.

- **iPad Safari hides downloaded Enhanced and Premium voices from web
  pages**, so they never reach the picker, whatever is installed in
  Settings. Open `voices.html` on the device to see what it does share.
- **In the app** (learned on her iPad with Premium voices):
  - The plugin halves any rate under 1, so slowing is eased to half as
    much.
  - Pitch is left at 1, because shifting it roughens Premium voices.
  - A stop is sent only while something is speaking. The next line
    waits a beat and is queued, because a stop followed at once by a
    new line clips the new line's start.
  - A bare word gets a full stop, so its last sound is not lost.
- **E's name is a capital "E"**, because "ee" was read as two letters.
  `PG.spellOut` joins letter names with full stops, so each letter
  gets its own beat. The three spelling games share it.
- **Still not good enough.** See "Recorded voice" below.

## iPad app

`app/` wraps the same games in an iPad app, for one reason: an app can
use the Enhanced and Premium voices that Safari hides. The games are not
forked. `app/copy-web.mjs` copies the root files into the app on every
build, so a change to a game reaches the website and the app alike.

- **Speech inside the app goes to iOS itself**, through the
  `@capacitor-community/text-to-speech` plugin. `shared.js` checks for
  the app's bridge (`NATIVE`) and otherwise uses Web Speech as before.
  The plugin is called through `Capacitor.nativePromise`, which the app
  injects, so the games still have no build step.
- **There is no Mac.** `.github/workflows/testflight.yml` builds on a
  GitHub-hosted Mac, signs with an App Store Connect API key, and
  uploads to TestFlight. It stays off until the repository variable
  `TESTFLIGHT` is `on`.
- **One-time Apple setup** is in `app/SETUP.md`.
- **The iOS project was generated by `npx cap add ios`** and is
  committed. Hand edits to keep: `Info.plist` requires `arm64` (not the
  template's `armv7`) and declares no non-exempt encryption, so a build
  never stops at Apple's export question. The icon and splash are the
  hub's pony on the sky gradient, as RGB PNGs with no alpha.
- Capacitor packages are pinned exactly in `app/package.json`.
- **Status (2026-11-27): live on TestFlight.** It is installed on her
  iPad. She is an internal tester: her Apple ID was added in App Store
  Connect with the Developer role, then added to the `Family` group.
  Build 7 is the latest.
- **The archive is built unsigned, and the export signs it.** A signed
  archive needs a development profile, and Apple will not make one for
  a team with no registered devices.
- **GitHub secrets:** `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`
  and `ASC_KEY_P8`. The `.p8` is kept in Bitwarden, as "App Store
  Connect API key - pony-games".
- **From April 2027, Apple needs Xcode 27 to upload.** When builds
  start failing, move `runs-on` from `macos-26` to a runner that has
  it.

## Recorded voice (planned, not built)

Live device speech is not good enough, even with Premium voices: words
clip, letter names slur. The plan, agreed 2026-11-27, is to replace it
with pre-made audio clips in one AI voice, played the same way on the
web and in the app. Pure letter sounds ("b" with no "uh") stay out:
no AI voice says them reliably, so keywords keep standing in.

1. **Audition.** Generate the same dozen test lines (a few letter
   names including E, A, R; bat, bed, pig at normal and slow speed; a
   prompt; a praise line) in a handful of voices from Google Chirp 3
   HD and ElevenLabs. An unlinked page plays them side by side on her
   iPad. Pick one voice by ear.
2. **Clip pipeline.** One list of every line, built from the games'
   own data (about 600 clips: ~280 words, slow and stretched takes of
   ~140, 36 letter names, 26 keywords, ~60 sentences and fragments).
   A script makes any missing clip, evens loudness and trims silence
   (ffmpeg), and writes mp3 plus a manifest. It runs on GitHub
   Actions with the API key as a secret and commits the clips.
   Slow and stretched words are generated slow, never stretched.
3. **Player.** PG.speak looks the line up; a templated line plays as
   clips back to back through Web Audio. Whole-sentence clips where
   the variable is small, fragment plus word otherwise. The device
   voice is only a fallback for a missing clip.
4. **Her own spelling words.** They live on the device, so the build
   cannot see them. A small endpoint (on the VPS) makes a clip for an
   unknown word when it is saved; the device keeps it.

The research, the decisions and the full line inventory are in
`docs/recorded-voice.md`.

**Voice chosen (2026-11-27): Google Chirp 3 HD Kore**
(`en-US-Chirp3-HD-Kore`, plain text input, `speakingRate` 0.72 for
slow takes). All four finalists covered every line with the best of
four takes; Kore was the most consistent free voice. Results are in
`docs/recorded-voice.md`.

**Step 2, the clip pipeline (in progress, 2026-11-27).** In `voice/`:
- `lines.mjs` lists every clip (1,588), reading word lists, names and
  places from the games, so a word added to a game is picked up. The
  sentence patterns are copied by hand: change a pattern in a game,
  change it there too. `node voice/lines.mjs --list` prints them all.
- **Clip rule:** the player will look a line up whole, else sentence by
  sentence. Every sentence naming a word or letter is its own clip
  ("That says bad.", "Find big bee."), never a piece plus a word.
  Pieces only where two things vary at once ("That one is big bee." +
  "Now find little dee.").
- **The voice is given capital letters** ("Find big B.") where the
  games write "bee", as in the audition. Lookup uses the game's text.
- **Her own words** will get 7 clips each from the step 4 endpoint
  (`spellingClips` in `lines.mjs`).
- `make.mjs` makes them: Kore take, trim both ends, even loudness to
  -16 LUFS, speech-to-text check, up to 4 takes. A clip is skipped while
  current, so reruns only make what changed. Never-passing clips keep
  the slowest right take (else take 1), and every take stays in
  `voice/review/` (committed, so listen.html can play it) until the
  clip passes or a person picks one.
  `node --env-file=../../work/spelling-words/.env voice/make.mjs`
  (`--match=<regex>`, `--force`, `--no-check`, `--flagged`,
  `--takes=<n>`, `--rescore`, `--picks=<file>`; see the top of the file).
- **Kore treats speed as a hint.** Slow takes came out 0.9 to 2.1 times
  as long as normal. So a slow take must be 1.25 times the normal clip
  and a stretched one 1.6 times (and longer than slow), else another
  take; the slowest right take is kept and flagged. Ratios are a guess.
- **Full run (2026-11-28):** all 1,588 made. 80 failed the check in 4
  takes; 31 were the recogniser's spelling ("Matt", "Doug", "10"), now
  accepted, and 33 passed with up to 8 takes. **16 are left** and look
  like the voice itself: cot (said like "caught" or "cut"), bin, den,
  met, mop and tot slow or stretched, bat and bib a little too fast,
  "That one says an." and "That one says than.". They wait for picks by
  ear on https://eubanksd55.github.io/pony-games/voice/listen.html
  (paste the copied text into a file, then `--picks=<file>`).
- **Ear check of the test clips (2026-11-28):** slow and stretched
  speeds and the lone "A" lines were judged "ok enough", so the ratios
  stay. Slow "dog" sounded like "gog" though the check heard "Dog.":
  the recogniser can miss a wrong first sound, so spot-listening stays
  part of the job. Remake one clip with `--force --match=<its key>`.
- Still to do in step 2: the full run, then delete `audition/` except
  what the docs point at. Step 3 must teach `app/copy-web.mjs` to copy
  `voice/` (it copies only root files). Slow takes of the SAFE-only
  words (a chip like "bid") have no normal clip to measure against, so
  the speed rule cannot apply to them.
- Gemini TTS needed the Agent Platform API and the Vertex AI User
  role; both are now set on `spelling-bee-1`. The ElevenLabs key now
  has `speech_to_text`.

**Step 1, the audition (done 2026-11-27).**
- Open https://eubanksd55.github.io/pony-games/audition/ on her iPad.
  It is not linked from the hub. Round 1 has ten voices saying 14 lines (letter names
  A, E and R; bat, bed, pig, pot and bug; bat, bed and pig slow; a
  spelling line; a prompt; a praise line). Tap a number to play, tap
  Good when it sounded right, then press "Copy picks as text" and paste
  the result into a session.
- Voices: Google Chirp 3 HD Aoede, Kore, Leda and Sulafat; Google
  Neural2-C (the spelling-words pick); ElevenLabs Jessica and Bella on
  v2, and Jessica on v3; Azure Ava HD and Emma HD. Names are hidden and
  the order is shuffled, so the brand does not sway the ear.
- **Round 2** (switch at the top of the page) tries new ways of asking,
  because the spelling-words tests with these services disappointed:
  - **Cut from a sentence:** "Here is the word. [pause] bed." is made
    and only "bed" kept, so the word ends the way a spoken sentence
    does. Done for Chirp 3 HD Kore, ElevenLabs Jessica v2 and Azure Ava
    HD, on letters and words only. The cut needs a pause of 300 ms or
    more: a shorter test mistakes the hush before a final b, d, g, p or
    t for the pause and keeps only the burst. A take that will not cut
    cleanly is remade, up to three times.
  - **Tagged:** ElevenLabs v3 with delivery tags (`[warmly]`,
    `[slowly] [clearly]`), for Jessica and for "Hope - upbeat and
    clear", a professional voice from the ElevenLabs library.
  - **Directed:** Gemini TTS (`gemini-2.5-pro-tts`) through the same
    Google key, with a plain-English direction per line: Kore, Aoede
    and Leda, numbered 16 to 18 so 11 to 15 kept their numbers. It
    needed the Agent Platform API on in `spelling-bee-1` and the role
    Vertex AI User for the key's service account. Its rate limit
    refuses a few clips per run; rerunning fills them in.
  - ElevenLabs v3 performs a bracketed word as a sound: `[clearly]`
    came out as a throat clear. Use tags that name a manner of speaking.
- **Machine check:** `audition/check.mjs` transcribes every clip with
  ElevenLabs speech-to-text and flags any whose words differ from the
  line, or that has a non-speech sound (needs the `speech_to_text`
  permission on the key). First run, 2026-11-27: no extra sounds in
  any clip. Most misses were final or first stops heard wrong (bat as
  "bad" or "that", bed as "bad", bug as "bud"). A recogniser can
  mishear a bare word, so this is a guide, not a verdict. Step 2 should
  run it on every clip and remake the ones it flags.
- The page evens out loudness and skips leading silence as it plays,
  so no voice wins by being louder or quicker to start.
- Keys are the ones spelling-words already uses: its `.env`
  (ElevenLabs, Azure) and the Google service account key file named
  there. To remake or add clips:
  `node --env-file=../../work/spelling-words/.env audition/generate.mjs`.
  Round 2 needs ffmpeg (`sudo apt install ffmpeg`, or point `FFMPEG` at
  a binary). `--only=<voice ids>` limits a run, and `--force` remakes.
  It runs on the laptop, so no keys are stored in this repo's GitHub
  secrets. Step 2 decides whether the full pipeline moves to Actions.
- No AWS (Polly) key was found on the laptop or in spelling-words, so
  Polly is not in the audition.
- Measured by ffmpeg: every voice's slow take is longer, but the
  Chirp 3 HD voices slow down only about 1.1 times at 0.72, against
  about 1.4 times for the rest. Chirp 3 HD also pads up to a second
  of silence before a short line; the clip pipeline must trim it.

**Final round (built 2026-11-27):** https://eubanksd55.github.io/pony-games/audition/final.html
- Finalists from the picks (`docs/recorded-voice.md`): ElevenLabs Hope
  v3 tagged (12), Chirp 3 HD Sulafat (3), Aoede (6) and Kore (9).
- Up to four takes of every line each. Take 1 is the clip already
  heard; the rest are new, and a take identical to an earlier one is
  asked for again (Chirp 3 HD sometimes repeats itself exactly).
- Every take is run through `check.mjs`. Flagged takes stay on the
  page, greyed with what was heard, in case the recogniser misheard.
  On the first run every finalist had a passing take for all 14 lines.
- The owner presses Best on one take per line per voice. A voice wins
  by covering all 14 lines, which is how the real set will be made.
- Remake: `node --env-file=../../work/spelling-words/.env audition/final.mjs`
  (writes `final.json`; `--force` remakes takes 2 and up).

Keep `audition/` until step 2 is done: `generate.mjs` and `check.mjs`
are the starting point for the pipeline. Delete the rest then.

## Letterforms

Every glyph is drawn from `STROKES` in `shared.js` rather than from a font,
so it looks identical whether she is reading it or writing it, and does not
change shape between devices. Each entry is an ordered list of pen strokes in
the order a child is taught to form it; the direction a path runs is the
direction her finger has to move.

They all sit on one ruling in a 100x100 box:

```
ascender top 26 | x-height top 46 | BASELINE 72 | descender 88
capital top 30  | digits sit cap height, 30 to 72
bowls are r=13 centred at y=59
```

**Open `proof.html` after touching any of them.** It renders all 62 glyphs
with a green dot where each stroke starts, an arrowhead where it ends, and
the stroke number, so order and direction can be checked by eye. Arc sweep
flags are very easy to get backwards and look plausible in the diff: `u` and
`U` both shipped through review as arches before this sheet caught them.

Only a glyph with strokes can be traced. One without them measures zero
length, which trips the short-stroke shortcut meant for the dots on `i` and
`j` and hands the letter over as an instant win, so `trace.html` filters on
`PG.traceable(g)` rather than trusting the set, and `spell-write.html` filters
whole words the same way.

## The tracing pad

Both writing games share one pad. `PG.mountTracer(padSvg, opts)` owns the
pad's contents and all of its pointer handling - hit-testing, ink, stroke
order, the green start dot and the "show me" demo - and hands back
`{load(glyph), showMe(), hinted()}`. The game around it owns the sounds, the
queue, and what happens on `opts.onStroke` and `opts.onLetter`. The tuning
constants (`TOL`, `BREAK`, `WINDOW`, `JUMP`) live with it in `shared.js`, so
tracing a letter and tracing a letter inside a word are forgiving in exactly
the same way.

## Updating

Run `./deploy.sh "your message"` (or `sh deploy.sh`). Pages redeploys from
`main` in about a minute.

## iOS home-screen note

iOS caches home-screen web apps aggressively. After an update, if the icon
still opens the old version, delete the icon and re-add it from Safari
(Share > Add to Home Screen).
