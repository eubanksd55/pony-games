# Recorded voice: research and line inventory

Background for the "Recorded voice" plan in `README.md`. Gathered
2026-11-27. File and line references were correct on that date; check
them before relying on them.

## Decisions already made

- **One AI voice for everything.** No parent recordings. Pure letter
  sounds ("b" with no "uh") stay out, and keywords keep standing in.
- **Her own spelling words get clips made automatically** when a word
  is saved, not recorded by hand. The device voice covers a word
  until its clip exists.
- **The voice is picked by ear** in an audition on her iPad, before
  any full set is made.

## Why device speech is being replaced

These were tried in the app with Premium voices and were not enough:

- slowing was eased
- pitch was left alone
- stops are sent only while speaking
- a bare word gets a full stop
- E's name is a capital "E"
- spelled letters are separated by full stops

The user's verdict on the result was "still terrible": words still
clip, and letter names are not held or clear.

## Voice options

Verified from vendor pages unless marked otherwise.

- **ElevenLabs (v3 or v4)**
  - **Quality:** reported as the top voice in the Artificial Analysis
    arena. That claim comes from a LinkedIn post and was not checked
    on the leaderboard itself.
  - **Licence:** the free plan has no commercial licence and requires
    attribution. Output made on a paid plan stays licensed after you
    cancel.
  - **Pronunciation fixes:** pronunciation dictionaries work on v3 and
    v4, and inline IPA works on v3 and v4. SSML phoneme tags do not
    work on v4.
  - **Cost:** making new words later means keeping a paid plan.
  - Sources:
    - https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform
    - https://elevenlabs.io/blog/pronunciation-dictionary-guide
- **Google Chirp 3 HD**
  - **Pronunciation fixes:** SSML is in preview, including IPA
    `<phoneme>` tags. `speaking_rate` runs from 0.25 to 2.0. One forum
    report says custom pronunciations were ignored.
  - **Cost:** $30 per million characters, with the first 1 million
    free each month. The full set costs about $0. Billing must be
    enabled on the project even so.
  - **Licence:** output-ownership terms were not found.
  - Sources:
    - https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
    - https://cloud.google.com/text-to-speech/pricing
- **OpenAI gpt-4o-mini-tts**
  - **Pronunciation fixes:** no SSML. A plain-English instructions
    prompt sets tone and speed.
  - **Licence:** users must be told the voice is AI.
  - **Retirement:** the model shuts down 2027-01-06, which rules it out
    for making new words later.
  - Source: https://developers.openai.com/api/docs/guides/text-to-speech
- **Azure Neural**
  - **Pronunciation fixes:** full SSML, IPA and custom lexicons.
  - **Cost:** 0.5 million neural characters free each month.
  - **Pure sounds:** isolated IPA sounds come out inconsistently.
  - Source: https://learn.microsoft.com/en-us/answers/questions/2116545/inconsistencies-in-ipa-pronunciation-in-text-to-sp
- **Amazon Polly Generative**
  - **Pronunciation fixes:** partial `<phoneme>` support.
  - **Licence:** the output belongs to you.
  - Source: https://aws.amazon.com/polly/faqs/

Recommended: audition ElevenLabs and Google Chirp 3 HD. If they sound
close, Google wins: making new words later costs nothing with it.

## Formats and consistency

- **Format:** ship mp3 or m4a (AAC). iOS Safari does not play Ogg.
  Source: https://caniuse.com/ogg-vorbis
- **Loudness:** even it out with ffmpeg `loudnorm`, around -16 LUFS.
- **Silence:** trim leading silence with `silenceremove`, so a tap
  feels instant and spelled letters keep an even beat.
- **Repeatable settings:** fix the voice, speed and settings in the
  script, so a clip made months later still matches.
- **Accent:** pick a General American voice, and spot-check every
  short vowel: bat, bed, pig, pot, bug.

## Line inventory

Everything is spoken through `PG.speak` in `shared.js`. first, vowels
and read wrap it in `say(text, rate)`.

- **Fixed sentences:** about 22, such as "Listen for the first
  sound.", "Let's build some words!" and the "Wow! ..." finish lines.
  Five finish lines name the place, meadow or jungle, which adds
  about 10 clips.
- **Templated lines.** Each splits into a fragment clip plus a word
  clip.
  - **first and vowels:**
    - "That says {word}."
    - "{word} starts like {ball|dog|pig}."
    - "{word} has the {apple|elephant|igloo|octopus|umbrella} sound."
    - "Listen. {word}."
    - "{praise} {word}."
  - **read:** "That's {word}."
  - **letters:**
    - "Find {big|little} {name}."
    - "Find the one that starts {keyword}."
    - "Yes! {name} is for {keyword}."
    - "That one starts ... Now find ..."
  - **trace:** "Let's write {named}." and "Yes! {named}."
  - **spell-write and spell-build:**
    - "Let's write {word}. {spelled}. Start with {name}."
    - "Now {name}."
    - "Build the word {word}. {spelled}."
    - "Not yet. Next is {name}."
    - "You spelled {word}!"
  - **spell-find:**
    - "Find the word {word}."
    - "Yes! {word}. {spelled}."
    - "That one says {word}. Find {word}."
  - **Fragments:** about 22 in all.
- **Praise:** 8 distinct phrases:
  - first and vowels: "Yes!", "You got it!", "Nice listening!",
    "That's it!", "Super!", "Great job!"
  - read adds "You read it!" and "Nice reading!"
- **Vocabulary:**
  - **Letter names:** `PG.NAMES`. 26 letters plus 10 digits. Optionally
    bake in "big" and "little" (62 clips).
  - **Keywords:** `PG.KEYWORD`, 26 words.
  - **Three-letter words:** first WORDS and SAFE (45), vowels PICS,
    LISTEN and SAFE (about 170), and read PICS (39, all in vowels).
    About 177 distinct words.
  - **shared.js lists:** DEFAULT_WORDS (5) and FILLER_WORDS (118
    sight words, spoken by spell-find as wrong picks).
  - **Her own spelling words:** free text, a-z only, 12 letters at
    most. These need the endpoint.
- **Slow takes:**
  - **SLOW (0.72):** every target word in first and vowels, including
    replay and taps.
  - **STRETCH (0.5):** the word on a correct answer, in first, vowels
    and read.
  - Make both as their own generated takes for those roughly 140
    words.
- **Total:** about 600 clips.
- **Bare sounds wanted but avoided:** read.html (around line 127)
  can't model blending aloud. Recorded sounds would allow
  "c... a... t... cat". That would be a later add-on.

## Audition results (2026-11-27)

The owner's picks from `audition/` (deleted 2026-11-28, in git history) ("Good" per line, out of 14; cut
takes out of 11, as they have no sentence lines).

| Voice | Good |
| --- | --- |
| ElevenLabs Hope (v3), tagged | 11 |
| Google Chirp 3 HD Sulafat | 10 |
| Google Chirp 3 HD Aoede | 10 |
| Google Chirp 3 HD Kore | 9 |
| ElevenLabs Jessica (v3), tagged | 9 |
| Google Gemini TTS Kore, directed | 8 |
| Azure Emma HD, Google Chirp 3 HD Leda | 7 |
| Kore cut from a sentence | 6 of 11 |
| ElevenLabs Bella (v2), Jessica (v3), Azure Ava HD | 6 |
| Jessica (v2) cut from a sentence | 5 of 11 |
| Gemini Leda, directed | 4 |
| Neural2-C, Jessica (v2), Gemini Aoede, Ava cut | 3 |

What it shows:
- No voice is right on every line in one take. The best is 11 of 14.
- Plain Chirp 3 HD did better than Gemini with directions, and
  better than its own takes cut from a sentence. Cutting from a
  sentence did not help overall.
- Delivery tags helped ElevenLabs v3 (Jessica 6 untagged, 9 tagged).
- "bat" was the most often rejected word.

## Final round results (2026-11-27)

Best of up to four takes per line (`audition/final.html`). Every
finalist reached 14 of 14 with a picked take.

| Voice | Lines covered | Takes passing the machine check | Picked takes that were take 1 |
| --- | --- | --- | --- |
| ElevenLabs Hope (v3), tagged | 14 | 55 of 56 | 1 |
| Google Chirp 3 HD Kore | 14 | 50 of 55 | 3 |
| Google Chirp 3 HD Sulafat | 14 | 47 of 55 | 1 |
| Google Chirp 3 HD Aoede | 14 | 43 of 55 | 5 |

- **The owner never picked a take the machine check had flagged.**
  That supports the pipeline plan: make takes until one passes the
  check, and have a person spot-listen rather than hear every clip.
- The check's misses were nearly all first or last stops in short
  words (bat heard as "bad" or "that", bed as "bad" or "third").
