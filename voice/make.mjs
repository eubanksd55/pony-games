// Makes the recorded-voice clips listed by lines.mjs. Step 2 of
// "Recorded voice" in README.md.
//
// For each clip: ask Google Chirp 3 HD Kore for a take, trim the silence
// at both ends, even the loudness, then transcribe it (ElevenLabs
// speech-to-text) and keep it if the words match and there is no stray
// sound. A take that fails is retried, up to 4 takes (--takes). A clip that never
// passes keeps its first take, is marked in log.json, and every take is
// saved in review/ for a person to hear. The owner never picked a take
// the check had flagged in the audition, so the check decides by default.
//
// Run from the repo root on the laptop, with the spelling-words keys:
//   node --env-file=../../work/spelling-words/.env voice/make.mjs
// A clip is skipped while its file exists and its settings are unchanged,
// so a rerun only makes what is new or changed.
//   --match=<regex>  only clips whose key matches, e.g. --match="^bat\."
//   --force          remake the matched clips even if they are current
//   --no-check       skip speech-to-text (keeps the first take)
//   --flagged        only the clips that never passed (implies --force)
//   --takes=<n>      try up to n takes instead of 4
//   --picks=<file>   apply a person's picks from listen.html: lines of
//                    "pick: <key> = <take>" ("none" keeps it flagged)
//   --ear            make every take and leave them all for a pick by
//                    ear, even if one passes (for a clip the check
//                    passed but a person did not)
//   --rescore        no new takes: judge flagged clips again from what
//                    the check already heard, after a change to its rules
// Writes clips/*.mp3, manifest.json (key -> file, for the player) and
// log.json (what was made, how, and what the check heard).
import { execFile } from "node:child_process";
import { createHash, createSign } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { CLIPS, lineKey } from "./lines.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "clips");
const REVIEW = join(HERE, "review");
const env = process.env;
const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3);
const FORCE = process.argv.includes("--force");
const CHECK = !process.argv.includes("--no-check");
const MATCH = arg("match") ? new RegExp(arg("match")) : null;
const TAKES = Number(arg("takes")) || 4;
const FLAGGED = process.argv.includes("--flagged");
const RESCORE = process.argv.includes("--rescore");
const PICKS = arg("picks");
const EAR = process.argv.includes("--ear");
const FFMPEG = env.FFMPEG || "ffmpeg";
const run = promisify(execFile);

// Fixed so a clip made months later still matches the rest. Changing
// any of these remakes every clip on the next run.
const VOICE = "en-US-Chirp3-HD-Kore";
const LUFS = -16;
const PROCESS = `trim-50dB-30ms-80ms lufs${LUFS} limit-1dB mono24k-48k`;
const WORKERS = 3;

const sha = (s, n) => createHash("sha1").update(s).digest("hex").slice(0, n);
const signature = (c) => sha(JSON.stringify([VOICE, c.say, c.rate, PROCESS, MIN_RATIO[c.rate] || 1]), 10);
// Readable and unique: the words, the speed, and a hash of the key.
const fileName = (c) => {
  const words = c.key.replace(/ @.*/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${words}${c.rate === 1 ? "" : `-r${Math.round(c.rate * 100)}`}-${sha(c.key, 6)}.mp3`;
};

/* ---------- http ---------- */
async function httpError(r) {
  const e = new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  e.status = r.status;
  return e;
}
async function withRetry(fn) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); } catch (e) {
      if (!(e.status === 429 || e.status >= 500 || e.cause) || attempt >= 5) throw e;
      await new Promise((res) => setTimeout(res, 1000 * Math.min(30, 2 ** attempt)));
    }
  }
}

/* ---------- Google (API key, or a service account key file) ---------- */
let googleToken, googleProject, tokenUntil = 0;
async function googleAuth() {
  if (env.GOOGLE_TTS_API_KEY) return { query: `?key=${env.GOOGLE_TTS_API_KEY}`, headers: {} };
  if (Date.now() > tokenUntil) {
    const sa = JSON.parse(await readFile(env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"));
    googleProject = sa.project_id;
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
      iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform",
      aud: sa.token_uri, iat: now, exp: now + 3600,
    })}`;
    const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
    const r = await fetch(sa.token_uri, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }),
    });
    if (!r.ok) throw await httpError(r);
    googleToken = (await r.json()).access_token;
    tokenUntil = Date.now() + 50 * 60 * 1000;
  }
  return { query: "", headers: { Authorization: `Bearer ${googleToken}`, "x-goog-user-project": googleProject } };
}
const synth = (c) => withRetry(async () => {
  const auth = await googleAuth();
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize${auth.query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth.headers },
    body: JSON.stringify({
      input: { text: c.say },
      voice: { languageCode: "en-US", name: VOICE },
      audioConfig: { audioEncoding: "MP3", sampleRateHertz: 24000, speakingRate: c.rate },
    }),
  });
  if (!r.ok) throw await httpError(r);
  return Buffer.from((await r.json()).audioContent, "base64");
});

/* ---------- ffmpeg ---------- */
// Leading silence is cut to 30 ms so a tap feels instant; trailing to
// 80 ms so a final stop's release is never clipped. The hush before a
// final b, d, g, p or t is inside the word, so trimming the ends cannot
// reach it. Loudness is measured after the trim and set with plain
// gain: loudnorm's own correction pumps on clips this short. The
// meter needs 400 ms of audio, so a short word is padded with silence
// for the measurement only (silence does not count towards loudness).
const TRIM = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03," +
  "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse";
async function processTake(raw, out) {
  const tmp = join(tmpdir(), `pg-voice-${process.pid}-${sha(out, 8)}.mp3`);
  await writeFile(tmp, raw);
  try {
    const { stderr } = await run(FFMPEG, ["-hide_banner", "-i", tmp, "-af", `${TRIM},apad=whole_dur=0.5,loudnorm=I=${LUFS}:print_format=json`, "-f", "null", "-"]);
    const at = stderr.lastIndexOf("{");
    const measured = Number(JSON.parse(stderr.slice(at, stderr.indexOf("}", at) + 1)).input_i);
    if (!Number.isFinite(measured)) throw new Error("take is silent");
    const gain = (LUFS - measured).toFixed(2);
    await run(FFMPEG, ["-hide_banner", "-y", "-i", tmp, "-af", `${TRIM},volume=${gain}dB,alimiter=limit=0.89:level=false`,
      "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k", out]);
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]);
    return Number(stdout);
  } finally { await rm(tmp, { force: true }); }
}

/* ---------- check ---------- */
// Words are compared after both sides are put in one form: a letter's
// name in any spelling becomes that letter, digits become words. A
// recogniser cannot tell "a" from "ay", so those are left to the ear.
const FORMS = {
  a: "a ay eh", b: "b bee be", c: "c see sea", d: "d dee", e: "e ee", f: "f eff ef", g: "g gee",
  h: "h aitch", i: "i eye aye", j: "j jay", k: "k kay", l: "l ell el elle", m: "m em", n: "n en",
  o: "o oh", p: "p pea pee", q: "q cue queue", r: "r ar are", s: "s ess es", t: "t tee tea",
  u: "u you yu", v: "v vee", w: "w", x: "x ex", y: "y why", z: "z zee zed",
};
// Words that sound the same; the recogniser may write either.
const HOMOPHONES = ["sun son", "to too two", "for four", "one won", "there their they're", "eight ate",
  "no know", "new knew", "right write", "our hour", "by buy bye", "here hear", "which witch", "hi high",
  // Found in the first full run: the recogniser spells a word as a name
  // or a brand ("Matt", "Doug", "Saab") although the sound is the same.
  "mat matt", "dug doug", "fin finn", "led lead", "sax saks sacks", "sob saab", "sum some"];
const CANON = {};
for (const [l, forms] of Object.entries(FORMS)) for (const f of forms.split(" ")) CANON[f] = `#${l}`;
for (const g of HOMOPHONES) for (const f of g.split(" ")) CANON[f] = `=${g.split(" ")[0]}`;
const DIGIT = "zero one two three four five six seven eight nine ten".split(" ");
const words = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
  .replace(/double[ -]?(you|u)\b/g, "w").replace(/\bxray\b/g, "x ray").replace(/[^a-z0-9' ]/g, " ")
  .split(/\s+/).filter(Boolean).map((w) => (/^\d+$/.test(w) && DIGIT[+w] ? DIGIT[+w] : w)).map((w) => CANON[w] || w);
const same = (a, b) => a.join(" ") === b.join(" ");

async function transcribe(file) {
  return withRetry(async () => {
    const fd = new FormData();
    fd.append("file", new Blob([await readFile(file)], { type: "audio/mpeg" }), "clip.mp3");
    fd.append("model_id", "scribe_v1");
    fd.append("tag_audio_events", "true");
    fd.append("language_code", "en");
    const r = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY }, body: fd,
    });
    if (!r.ok) throw await httpError(r);
    const j = await r.json();
    return { heard: j.text, events: (j.words || []).filter((w) => w.type === "audio_event").map((w) => w.text) };
  });
}

/* ---------- one clip ---------- */
// Kore takes the speed setting only as a hint: in the first test a
// slow take came out anywhere from 0.9 to 2.1 times as long as the
// normal one. So a slow or stretched take must also be long enough,
// measured against the same word's normal clip (and a stretched one
// against its slow clip too). Ratios to be tuned by ear on listen.html.
const MIN_RATIO = { 0.72: 1.25, 0.5: 1.6 };

async function makeClip(c, need) {
  const file = fileName(c), out = join(OUT, file);
  const takes = [], seen = new Set();
  for (let n = 1; n <= TAKES; n++) {
    // Chirp 3 HD sometimes repeats a take exactly; ask again for a new one.
    let raw;
    for (let again = 0; again < 3; again++) {
      raw = await synth(c);
      if (!seen.has(sha(raw, 16))) break;
    }
    seen.add(sha(raw, 16));
    const path = join(REVIEW, file.replace(/\.mp3$/, `-take${n}.mp3`));
    const take = { n, path, seconds: await processTake(raw, path) };
    takes.push(take);
    if (CHECK) Object.assign(take, await transcribe(path));
    take.said = !CHECK || (same(words(take.heard), words(c.say)) && !take.events.length);
    take.slow = take.seconds >= need;
    if (take.said && take.slow && !EAR) break;
  }
  // The winner: a take that passes both, else the slowest that said the
  // words right, else the first. Only a full pass clears review/.
  const right = takes.filter((t) => t.said);
  const pick = right.find((t) => t.slow) || right.sort((x, y) => y.seconds - x.seconds)[0] || takes[0];
  const ok = EAR ? false : CHECK ? pick.said && pick.slow : null;
  await writeFile(out, await readFile(pick.path));
  if (ok !== false) for (const t of takes) await rm(t.path, { force: true });
  const why = EAR ? "waiting for a pick by ear" : !pick.said ? "words" : !pick.slow ? `too fast: ${pick.seconds.toFixed(2)}s, needs ${need.toFixed(2)}s` : null;
  return {
    file, sig: signature(c), take: pick.n, ok, seconds: pick.seconds, ...(why && { why }),
    heard: ok ? pick.heard : takes.map((t) => `${t.n}: ${t.heard} (${t.seconds.toFixed(2)}s)${t.events?.length ? ` [${t.events.join(", ")}]` : ""}`),
  };
}

/* ---------- rescore ---------- */
// Re-judges each flagged clip from the heard text kept in log.json and
// the takes kept in review/, so a fix to the check costs no new takes.
async function rescore(log, todo, need, save) {
  let fixed = 0;
  for (const c of todo) {
    const v = log.clips[c.key];
    if (v?.ok !== false || !Array.isArray(v.heard)) continue;
    const takes = v.heard.map((h) => h.match(/^(\d+): (.*) \(([\d.]+)s\)( \[.*\])?$/)).filter(Boolean)
      .map((m) => ({ n: +m[1], heard: m[2], seconds: +m[3], events: !!m[4] }));
    const pass = takes.find((t) => !t.events && same(words(t.heard), words(c.say)) && t.seconds >= need(c));
    if (!pass) continue;
    const take = (n) => join(REVIEW, v.file.replace(/\.mp3$/, `-take${n}.mp3`));
    await writeFile(join(OUT, v.file), await readFile(take(pass.n)));
    for (const t of takes) await rm(take(t.n), { force: true });
    log.clips[c.key] = { ...v, take: pass.n, ok: true, seconds: pass.seconds, heard: pass.heard };
    delete log.clips[c.key].why;
    fixed++;
    console.log(`passes now: take ${pass.n}  ${c.key}`);
  }
  await save();
  console.log(`${fixed} of ${todo.length} flagged clips pass under the current rules.`);
}

/* ---------- picks by ear ---------- */
const takePath = (v, n) => join(REVIEW, v.file.replace(/\.mp3$/, `-take${n}.mp3`));

// A flagged clip a person picked a take for is kept, marked by:"ear",
// so later runs leave it alone. "none" leaves it flagged for remaking.
async function applyPicks(log, save) {
  const text = await readFile(PICKS, "utf8");
  for (const m of text.matchAll(/^pick: (.+) = (\d+|none)\s*$/gm)) {
    const [, key, n] = m, v = log.clips[key];
    if (!v) { console.log(`no such clip: ${key}`); continue; }
    if (v.ok !== false) { console.log(`not flagged, left alone: ${key}`); continue; }
    if (n === "none") { console.log(`none right, stays flagged: ${key}`); continue; }
    const from = takePath(v, n);
    if (!existsSync(from)) { console.log(`no take ${n} for ${key}`); continue; }
    await writeFile(join(OUT, v.file), await readFile(from));
    const heard = v.heard.find((h) => h.startsWith(`${n}: `));
    const seconds = Number(heard?.match(/\(([\d.]+)s\)/)?.[1]) || v.seconds;
    log.clips[key] = { ...v, ok: true, by: "ear", take: +n, seconds, heard: heard || v.heard };
    delete log.clips[key].why;
    console.log(`kept take ${n}: ${key}`);
  }
  await save();
  await pruneReview(log);
}

// review/ holds only the takes of clips still flagged.
async function pruneReview(log) {
  const keep = new Set();
  for (const v of CLIPS.map((c) => log.clips[c.key]).filter(Boolean))
    if (v.ok === false && Array.isArray(v.heard)) v.heard.forEach((h) => keep.add(takePath(v, parseInt(h, 10))));
  for (const f of await readdir(REVIEW)) if (!keep.has(join(REVIEW, f))) await rm(join(REVIEW, f), { force: true });
}

/* ---------- main ---------- */
const readJson = async (p, d) => { try { return JSON.parse(await readFile(p, "utf8")); } catch { return d; } };

async function main() {
  await mkdir(OUT, { recursive: true });
  await mkdir(REVIEW, { recursive: true });
  const log = await readJson(join(HERE, "log.json"), { voice: VOICE, clips: {} });
  const current = (c) => log.clips[c.key]?.sig === signature(c) && existsSync(join(OUT, log.clips[c.key].file));
  const todo = CLIPS.filter((c) => (!MATCH || MATCH.test(c.key))
    && (FLAGGED ? log.clips[c.key]?.ok === false : FORCE || !current(c)));
  console.log(`${todo.length} clips to make${MATCH ? ` (matching ${MATCH})` : ""}`);

  // Saved after every clip, so a stopped run keeps what it made.
  let saving = Promise.resolve();
  const save = () => (saving = saving.then(async () => {
    const live = Object.fromEntries(CLIPS.filter((c) => log.clips[c.key]).map((c) => [c.key, log.clips[c.key]]));
    const manifest = { voice: VOICE, clips: Object.fromEntries(Object.entries(live).map(([k, v]) => [k, v.file])) };
    await writeFile(join(HERE, "log.json"), JSON.stringify({ voice: VOICE, clips: live }, null, 1) + "\n");
    await writeFile(join(HERE, "manifest.json"), JSON.stringify(manifest) + "\n");
  }));

  // Normal clips first, then slow, then stretched, so each slow take
  // can be measured against clips that already exist.
  const need = (c) => {
    if (c.rate === 1) return 0;
    const base = log.clips[lineKey(c.text)]?.seconds || 0;
    const slower = CLIPS.filter((o) => o.text === c.text && o.rate > c.rate && o.rate < 1).map((o) => log.clips[o.key]?.seconds || 0);
    return Math.max(base * MIN_RATIO[c.rate], ...slower.map((s) => s + 0.05));
  };
  if (RESCORE) return rescore(log, todo, need, save);
  if (PICKS) return applyPicks(log, save);
  let done = 0, failed = 0;
  for (const rate of [...new Set(todo.map((c) => c.rate))].sort((x, y) => y - x)) {
  const queue = todo.filter((c) => c.rate === rate);
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let c; (c = queue.shift()); ) {
      try {
        const old = log.clips[c.key];
        log.clips[c.key] = { text: c.text, say: c.say, rate: c.rate, ...(await makeClip(c, need(c))) };
        if (old && old.file !== log.clips[c.key].file) await rm(join(OUT, old.file), { force: true });
        if (log.clips[c.key].ok === false) failed++;
        const r = log.clips[c.key];
        console.log(`${String(++done).padStart(4)}/${todo.length} ${r.ok === false ? "FLAG" : "ok  "} take ${r.take} ${r.seconds.toFixed(2)}s  ${c.key}`);
      } catch (e) {
        failed++;
        console.log(`${String(++done).padStart(4)}/${todo.length} ERROR ${c.key}: ${e.message}`);
      }
      await save();
    }
  }));
  }

  // A full run also clears clips that left the list.
  if (!MATCH) {
    const keep = new Set(CLIPS.map((c) => log.clips[c.key]?.file).filter(Boolean));
    for (const [key, v] of Object.entries(log.clips))
      if (!CLIPS.some((c) => c.key === key) && !keep.has(v.file)) await rm(join(OUT, v.file), { force: true });
  }
  await save();
  await pruneReview(log);

  const flagged = Object.entries(log.clips).filter(([, v]) => v.ok === false);
  console.log(`\nDone: ${done - failed} made, ${failed} flagged or failed. ${flagged.length} clips in all never passed the check:`);
  for (const [key, v] of flagged) console.log(`  ${key}  ${v.why}  heard ${JSON.stringify(v.heard)}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
