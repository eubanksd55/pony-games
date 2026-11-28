// Every line the games speak, as the list of clips to make. Step 2 of
// "Recorded voice" in README.md.
//
// The data (word lists, letter names, keywords, places) is read out of
// the games themselves, so a word added to a game reaches this list on
// the next run. The sentence patterns are copied from the games by
// hand: a pattern changed in a game must be changed here too.
//
// How the player (step 3) will find a clip: it looks the whole line up
// first, and if there is no clip for it, it splits the line into
// sentences and looks each one up. So a clip is either a whole line or
// one sentence, never part of a sentence. Lookup ignores case and
// spacing, and a line with no closing mark gets a full stop, as the
// app already does.
//
// Each clip has:
//   key   what the game passes to PG.speak, normalised (see lineKey)
//   text  the same line as the game writes it
//   say   what the voice is given. It differs only where a letter is
//         named: the games write "bee", the voice is given "B",
//         which is how the audition asked Kore and what passed.
//   rate  1, or the game's SLOW (0.72) or STRETCH (0.5)
//   group where it comes from, for the review list and spot checks
//
// Run: node voice/lines.mjs          prints a summary
//      node voice/lines.mjs --list   prints every clip
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => readFileSync(join(ROOT, f), "utf8");

// Pulls `const NAME = <value>;` out of a file and evaluates the value,
// with earlier values in scope (vowels' SAFE is built from its WORDS).
function grab(file, names) {
  const text = src(file);
  const scope = {};
  for (const name of names) {
    const at = text.search(new RegExp(`\\bconst ${name}\\s*=`));
    if (at < 0) throw new Error(`${file}: no const ${name}`);
    const start = text.indexOf("=", at) + 1;
    let depth = 0, quote = null, i = start;
    for (; i < text.length; i++) {
      const c = text[i];
      if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth--;
      else if (c === ";" && depth === 0) break;
    }
    scope[name] = vm.runInNewContext(`(${text.slice(start, i)})`, { ...scope });
  }
  return scope;
}

const shared = grab("shared.js", ["NAMES", "KEYWORD", "DEFAULT_WORDS", "FILLER_WORDS"]);
const first = grab("first.html", ["ORDER", "PRAISE", "WORDS", "SAFE"]);
const vowels = grab("vowels.html", ["ORDER", "PICS", "LISTEN", "PRAISE", "WORDS", "SAFE"]);
const read = grab("read.html", ["PRAISE", "PICS"]);
// SLOW and STRETCH share one declaration, so they are read by pattern.
const rate = (file, name) => {
  const m = src(file).match(new RegExp(`\\b${name} = ([0-9.]+)`));
  if (!m) throw new Error(`${file}: no ${name}`);
  return Number(m[1]);
};
const PLACES = [...src("shared.js").matchAll(/place:"(\w+)"/g)].map((m) => m[1]);

const { NAMES, KEYWORD } = shared;
const SLOW = rate("first.html", "SLOW"), STRETCH = rate("first.html", "STRETCH");
if (rate("vowels.html", "SLOW") !== SLOW || rate("vowels.html", "STRETCH") !== STRETCH || rate("read.html", "STRETCH") !== STRETCH)
  throw new Error("the games no longer agree on SLOW and STRETCH");

const LETTERS = Object.keys(NAMES).filter((g) => /[a-z]/.test(g));
const DIGITS = Object.keys(NAMES).filter((g) => /[0-9]/.test(g));
// Every glyph the letter games can name: big and little letters, digits.
const GLYPHS = [...LETTERS.map((l) => l.toUpperCase()), ...LETTERS, ...DIGITS];

// A letter's name as the game writes it, and as the voice is given it.
const nameText = (l) => NAMES[l];
const nameSay = (l) => l.toUpperCase();
// PG.named: "big bee", "little bee", or a digit's name.
const isBig = (g) => g !== g.toLowerCase();
const namedText = (g) => (/[0-9]/.test(g) ? NAMES[g] : (isBig(g) ? "big " : "little ") + NAMES[g.toLowerCase()]);
const namedSay = (g) => (/[0-9]/.test(g) ? NAMES[g] : (isBig(g) ? "big " : "little ") + nameSay(g.toLowerCase()));

// The lookup key: what the player will compute from a PG.speak line.
export const lineKey = (text, rate = 1) => {
  let t = String(text).replace(/\s+/g, " ").trim().toLowerCase();
  if (!/[.!?]$/.test(t)) t += ".";
  return rate === 1 ? t : `${t} @${rate}`;
};

const clips = new Map();
function add(group, text, { say = text, rate = 1 } = {}) {
  const key = lineKey(text, rate);
  const had = clips.get(key);
  if (had) {
    if (had.say !== say) throw new Error(`"${key}" is made two ways: "${had.say}" and "${say}"`);
    if (!had.groups.includes(group)) had.groups.push(group);
    return;
  }
  clips.set(key, { key, text, say, rate, group, groups: [group] });
}

/* ---------- vocabulary ---------- */
// Letter names alone: the spelled-out letters (PG.spellOut), one
// sentence each. Digits are never spelled, so letters only.
for (const l of LETTERS) add("letter name", nameText(l) + ".", { say: nameSay(l) + "." });

// Words alone. The sound games end a praise line with the word as its
// own sentence ("Super! bat."), read says a keyword when a letter is
// tapped, and the spelling games say a word alone before spelling it.
const SOUND_WORDS = [...new Set([...first.WORDS, ...vowels.WORDS, ...Object.keys(read.PICS)])].sort();
// A wrong answer is spoken back only when it makes a SAFE word: first
// swaps the first letter (big -> dig), vowels the middle (hat -> hot).
// Only those words can be said, so a SAFE word no swap reaches (tot)
// gets no clip.
const SAFE = [...new Set([
  ...first.WORDS.flatMap((w) => first.ORDER.map((g) => g + w.slice(1)).filter((a) => a !== w && first.SAFE.has(a))),
  ...vowels.WORDS.flatMap((w) => vowels.ORDER.map((v) => w[0] + v + w[2]).filter((a) => a !== w && vowels.SAFE.has(a))),
])].sort();
for (const w of SOUND_WORDS) add("word", w + ".");
for (const w of Object.values(KEYWORD)) add("keyword", w + ".");

// Slow takes, generated slow, never stretched afterwards.
// SLOW: the target word in first and vowels, and any word chip she
// taps, which can be any SAFE word a wrong answer made.
for (const w of [...new Set([...first.WORDS, ...vowels.WORDS, ...SAFE])].sort()) add("slow word", w + ".", { rate: SLOW });
// STRETCH: the word on a right answer, in first, vowels and read.
for (const w of SOUND_WORDS) add("stretched word", w + ".", { rate: STRETCH });

/* ---------- fixed lines ---------- */
const FIXED = {
  first: ["Listen for the first sound.", "Wow! Every word on the first try!", "The {place} is full! Great listening."],
  vowels: ["Listen for the middle sound.", "Wow! Every word on the first try!", "The {place} is full! Great listening."],
  read: ["Read the word. Then tap its picture.", "Look again.", "Wow! Every word on the first try!", "The {place} is full! Great reading."],
  letters: ["Let's find some letters!", "Wow! You found every one on the first try.", "The {place} is full. Great job."],
  "spell-find": ["Let's find some words!", "Wow! You found every word on the first try.", "The {place} is full. Great job."],
  "spell-build": ["Let's build some words!", "Add a word to build first.", "Wow! You built every word on the first try.", "The {place} is full. Great spelling."],
  "spell-write": ["Let's write some words!", "Add a word to write first.", "Good. Next part.", "Wow! You wrote every word by yourself.", "Nice writing. The {place} is full."],
  trace: ["Let's write some letters!", "Pick something to write first.", "Good. Next part.", "Wow! You wrote every one by yourself.", "Nice writing. The {place} is full."],
};
for (const [game, lines] of Object.entries(FIXED))
  for (const line of lines)
    for (const place of line.includes("{place}") ? PLACES : [null])
      add(`fixed: ${game}`, place ? line.replace("{place}", place) : line);
// "Listen. bat." is said slow as a whole; it splits into two clips.
add("fixed: first, vowels", "Listen.", { rate: SLOW });
for (const p of new Set([...first.PRAISE, ...vowels.PRAISE, ...read.PRAISE])) add("praise", p);

/* ---------- lines with one word or letter in them ---------- */
// One whole clip per value, because each set is closed and small: a
// sentence said in one breath sounds better than pieces joined.
for (const w of SAFE) add("first, vowels: wrong answer", `That says ${w}.`);
for (const w of first.WORDS) add("first: hint", `${w} starts like ${KEYWORD[w[0]]}.`);
for (const w of vowels.WORDS) add("vowels: hint", `${w} has the ${KEYWORD[w[1]]} sound.`);
for (const w of Object.keys(read.PICS)) add("read: wrong picture", `That's ${w}.`);

// Letters and trace. Two-sentence lines whose parts vary together are
// made whole; a correction names two letters, so it is made in halves.
for (const g of GLYPHS) {
  const n = namedText(g), s = namedSay(g);
  add("letters: ask", `Find ${n}.`, { say: `Find ${s}.` });
  add("letters, trace: right", `Yes! ${n}.`, { say: `Yes! ${s}.` });
  add("letters: correction", `That one is ${n}.`, { say: `That one is ${s}.` });
  add("letters: correction", `Now find ${n}.`, { say: `Now find ${s}.` });
  add("trace: ask", `Let's write ${n}.`, { say: `Let's write ${s}.` });
}
for (const l of LETTERS) {
  const k = KEYWORD[l], n = nameText(l), s = nameSay(l);
  add("letters: ask", `Find the one that starts ${k}.`);
  add("letters: right", `Yes! ${n} is for ${k}.`, { say: `Yes! ${s} is for ${k}.` });
  add("letters: correction", `That one starts ${k}.`);
  add("letters: correction", `Now find the one that starts ${k}.`);
  add("spell-write: next letter", `Start with ${n}.`, { say: `Start with ${s}.` });
  add("spell-write: next letter", `Now ${n}.`, { say: `Now ${s}.` });
  add("spell-build: wrong letter", `Not yet. Next is ${n}.`, { say: `Not yet. Next is ${s}.` });
}

/* ---------- the spelling words ---------- */
// Her own words live on the device, so the build cannot see them;
// step 4's endpoint makes these same clips for a word when it is saved.
// The build makes them for the default list. One clip per line per word.
export const spellingClips = (w) => [
  `${w}.`,                 // alone, before it is spelled
  `Find the word ${w}.`,   // spell-find
  `Find ${w}.`,            // spell-find, after a wrong pick
  `That one says ${w}.`,   // spell-find, when she picks it wrongly
  `Build the word ${w}.`,  // spell-build
  `Let's write ${w}.`,     // spell-write
  `You spelled ${w}!`,     // spell-build, spell-write
  `Yes! ${w}.`,            // spell-find, when she picks it
];
for (const w of shared.DEFAULT_WORDS) for (const t of spellingClips(w)) add("spelling: default words", t);
// The sight words spell-find fills its lineup with can be picked
// wrongly too, so they need "That one says ..." as well.
for (const w of shared.FILLER_WORDS) add("spelling: filler words", `That one says ${w}.`);

export const CLIPS = [...clips.values()];

/* ---------- report ---------- */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--list")) {
    for (const c of CLIPS) {
      const extra = [c.rate !== 1 && `rate ${c.rate}`, c.say !== c.text && `voice is given "${c.say}"`].filter(Boolean);
      console.log(`${c.group.padEnd(30)} ${c.text}${extra.length ? "   (" + extra.join(", ") + ")" : ""}`);
    }
  } else {
    const by = new Map();
    for (const c of CLIPS) by.set(c.group, [...(by.get(c.group) || []), c]);
    for (const [g, cs] of by)
      console.log(`${String(cs.length).padStart(4)}  ${g.padEnd(30)} e.g. ${cs.slice(0, 2).map((c) => c.text).join(" | ")}`);
    const chars = CLIPS.reduce((n, c) => n + c.say.length, 0);
    console.log(`${String(CLIPS.length).padStart(4)}  clips in all, ${chars} characters for the voice`);
  }
}
