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
| `voice/`           | Recorded voice: clip list, generator, clips, listen page |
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
- **Now only the fallback.** Lines play as recorded clips; see
  "Recorded voice" below.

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

## Recorded voice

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

**Step 2, the clip pipeline (done 2026-11-28).** In `voice/`:
- `lines.mjs` lists every clip (1,539), reading word lists, names and
  places from the games, so a word added to a game is picked up. The
  sentence patterns are copied by hand: change a pattern in a game,
  change it there too, then rerun `make.mjs`.
  `node voice/lines.mjs --list` prints them all.
- **Clip rule:** a clip is a whole line or one sentence. Every sentence
  naming a word or letter is its own clip ("That says bad.", "Find big
  bee."). Pieces only where two things vary at once ("That one is big
  bee." + "Now find little dee.").
- **Only reachable lines are made.** A wrong answer is spoken back only
  when the swap makes a SAFE word, so SAFE words no swap reaches (tot)
  get no clip.
- **The voice is given capital letters** ("Find big B.") where the
  games write "bee", as in the audition. Lookup uses the game's text.
- `make.mjs` makes them: Kore take, trim both ends, loudness -16 LUFS,
  speech-to-text check, up to 4 takes. Current clips are skipped, so a
  rerun makes only what changed. Options are at the top of the file
  (`--match`, `--force`, `--flagged`, `--takes`, `--rescore`, `--ear`,
  `--picks`).
  `node --env-file=../../work/spelling-words/.env voice/make.mjs`
- **Kore treats speed as a hint** (a slow take came out 0.9 to 2.1
  times normal). So a slow take must be 1.25 times the normal clip and
  a stretched one 1.6 times and longer than slow, else another take.
  The owner judged these speeds "ok enough".
- **The check is a guide.** It accepts the recogniser's spellings of
  the same sound ("Matt", "Doug", "10"). It also passed a slow dog that
  sounded like "gog", so a clip that sounds wrong is remade with
  `--force --ear --match=<its key>` and picked on
  https://eubanksd55.github.io/pony-games/voice/listen.html (copy the
  notes, save them to a file, `--picks=<file>`). 17 clips were picked
  by ear; `by: "ear"` in `log.json` marks them.
- Files: `clips/` (about 15 MB), `manifest.json` (key to file, 71 KB,
  18 KB gzipped, for the player), `log.json` (how each clip was made),
  `review/` (takes waiting for a pick; empty when none are).
- The ElevenLabs key cannot read its own balance (no `user_read`).

**Step 3, the player (done 2026-11-28).** In `shared.js`, under
"recorded voice":
- `PG.speak` looks the line up in `voice/manifest.json` (fetched once
  at load) with `lineKey`, a copy of the one in `voice/lines.mjs`.
  Change one, change both. Whole line first, else each sentence at
  the same rate.
- **One line, one voice.** If any sentence has no clip, or a clip
  fails to load, the whole line goes to the device voice. So does
  any line before the first tap, since Web Audio needs it.
- Clips play back to back through Web Audio, 0.14 s apart. Spelled
  letters start every 0.95 s, an even beat (letter clips run 0.37
  to 0.66 s), with 0.6 s either side of the run, so the word and
  its letters do not blur together. Tuned by ear on her iPad.
- `PG.hush()` stops clips too, and a stopped line still reports that
  it is over, once.
- **The voice pickers now set only the fallback voice.** Their "Hear
  it" passes `{ device: true }`, so it plays the voice it names.
- The sound games' wait ceiling has a second more slack, since a
  clip can run longer than the device voice it was sized for.
- A line with no clip logs `[voice] no clip: <key>` to the console.
  Random play through every game, in headless Chromium, logged none.
- `app/copy-web.mjs` copies `voice/manifest.json` and `voice/clips/`
  into the app.

**Next session starts at step 4 (her own spelling words).** What is
known:
- They live on the device, so until step 4 every line naming one is
  said by the device voice.
- The endpoint makes `spellingClips(word)` from `lines.mjs` (7 clips
  per word). The device has to keep them and the player has to look
  in that store as well as the manifest.
- Once step 4 is in, the voice pickers can go.
- **Ear check:** the "pea" letter clip is 0.97 s, against 0.66 s for
  the next longest. Listen to it in a spelled word; if it drags,
  remake it with `--force --ear --match=pea.`.

**Step 1, the audition (done 2026-11-27).** Ten voices from Google
Chirp 3 HD, Neural2, ElevenLabs and Azure, then a final round of four,
were judged by ear on her iPad; Kore won. The pages and scripts were in
`audition/`, deleted 2026-11-28 (in git history up to commit `fd9daf7`).
Picks, results and what was learned are in `docs/recorded-voice.md`.
Gemini TTS needed the Agent Platform API and the Vertex AI User role on
`spelling-bee-1`; the ElevenLabs key has `speech_to_text`.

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
