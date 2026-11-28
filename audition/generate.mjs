// Voice audition, step 1 of "Recorded voice" in README.md. Makes the same
// test lines in a handful of AI voices for audition/index.html to play
// side by side. Throwaway: delete this folder once a voice is picked.
//
// Run from the repo root on the laptop. The keys are the spelling-words
// ones, read from its .env and never printed. Round 2 cuts clips with
// ffmpeg; point FFMPEG at a binary if it is not on the PATH:
//   FFMPEG=/path/to/ffmpeg node --env-file=../../work/spelling-words/.env audition/generate.mjs
// Existing clips are kept; pass --force to remake them all.
//
// Clips are saved as the services return them (round 2's cut takes
// excepted). Loudness and leading silence are evened out by the page at
// playback. The real clip pipeline (step 2) will do both in the files.
import { execFile } from "node:child_process";
import { createSign } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLIPS = join(HERE, "clips");
const env = process.env;
const FORCE = process.argv.includes("--force");
// --only=id,id limits the run (and --force) to those voices.
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const FFMPEG = env.FFMPEG || "ffmpeg";
const run = promisify(execFile);

// SLOW matches the games' slow replay rate (first and vowels).
const SLOW = 0.72;

// kind: name | word | sentence. A bare word or letter gets a full stop,
// as in the games, so its last sound is not cut off. Capital letters,
// not "ay" / "ee", so each service decides how to say a letter name.
export const LINES = [
  { id: "name-a", kind: "name", label: "Letter name A", text: "A." },
  { id: "name-e", kind: "name", label: "Letter name E", text: "E." },
  { id: "name-r", kind: "name", label: "Letter name R", text: "R." },
  { id: "bat", kind: "word", label: "bat", text: "bat." },
  { id: "bed", kind: "word", label: "bed", text: "bed." },
  { id: "pig", kind: "word", label: "pig", text: "pig." },
  { id: "pot", kind: "word", label: "pot", text: "pot." },
  { id: "bug", kind: "word", label: "bug", text: "bug." },
  { id: "bat-slow", kind: "word", label: "bat, slow", text: "bat.", slow: true },
  { id: "bed-slow", kind: "word", label: "bed, slow", text: "bed.", slow: true },
  { id: "pig-slow", kind: "word", label: "pig, slow", text: "pig.", slow: true },
  { id: "spell", kind: "sentence", label: "Spelling", text: "Let's write bed. B. E. D. Start with B." },
  { id: "prompt", kind: "sentence", label: "Prompt", text: "Listen for the first sound." },
  { id: "praise", kind: "sentence", label: "Praise", text: "Nice listening!" },
];

// Round 1: each service asked plainly. General American, warm, clear.
// Neural2-C is the voice spelling-words picked, kept as a baseline.
const ROUND1 = [
  { id: "g-aoede", label: "Google Chirp 3 HD Aoede", provider: "google", name: "en-US-Chirp3-HD-Aoede" },
  { id: "g-kore", label: "Google Chirp 3 HD Kore", provider: "google", name: "en-US-Chirp3-HD-Kore" },
  { id: "g-leda", label: "Google Chirp 3 HD Leda", provider: "google", name: "en-US-Chirp3-HD-Leda" },
  { id: "g-sulafat", label: "Google Chirp 3 HD Sulafat", provider: "google", name: "en-US-Chirp3-HD-Sulafat" },
  { id: "g-neural2c", label: "Google Neural2-C", provider: "google", name: "en-US-Neural2-C" },
  { id: "e-jessica", label: "ElevenLabs Jessica (v2)", provider: "eleven", voiceId: "cgSgspJ2msm6clMCkdW9", model: "eleven_multilingual_v2" },
  { id: "e-bella", label: "ElevenLabs Bella (v2)", provider: "eleven", voiceId: "hpp4J3VqNfWAUOO0d1Us", model: "eleven_multilingual_v2" },
  { id: "e-jessica-v3", label: "ElevenLabs Jessica (v3)", provider: "eleven", voiceId: "cgSgspJ2msm6clMCkdW9", model: "eleven_v3" },
  { id: "a-ava", label: "Azure Ava HD", provider: "azure", name: "en-US-Ava:DragonHDLatestNeural" },
  { id: "a-emma", label: "Azure Emma HD", provider: "azure", name: "en-US-Emma:DragonHDLatestNeural" },
].map((v) => ({ ...v, round: 1 }));

// Round 2: new ways of asking, aimed at what went wrong before (flat or
// clipped bare words, slurred letter names, weak slowing).
//  - directed: Gemini TTS takes a plain-English direction per line.
//  - tagged: ElevenLabs v3 reads [tags] in the text as delivery cues.
//  - carrier: the word is said at the end of a short sentence, then cut
//    out, so it gets the full, natural ending of a spoken sentence.
//    Bare lines only; the sentences are the same as round 1.
const ROUND2 = [
  // batch 2: added after numbers 11-15 were already heard and talked
  // about, so they number after them instead of reshuffling them.
  { id: "gm-kore", label: "Google Gemini TTS Kore, directed", provider: "gemini", name: "Kore", batch: 2 },
  { id: "gm-aoede", label: "Google Gemini TTS Aoede, directed", provider: "gemini", name: "Aoede", batch: 2 },
  { id: "gm-leda", label: "Google Gemini TTS Leda, directed", provider: "gemini", name: "Leda", batch: 2 },
  { id: "e-jessica-v3-tags", label: "ElevenLabs Jessica (v3), tagged", provider: "eleven", voiceId: "cgSgspJ2msm6clMCkdW9", model: "eleven_v3", tags: true },
  { id: "e-hope-v3-tags", label: "ElevenLabs Hope (v3), tagged", provider: "eleven", voiceId: "tnSpp4vdxKPjI9w0GnoV", model: "eleven_v3", tags: true },
  { id: "g-kore-carrier", label: "Google Chirp 3 HD Kore, cut from a sentence", provider: "google", name: "en-US-Chirp3-HD-Kore", carrier: true },
  { id: "e-jessica-carrier", label: "ElevenLabs Jessica (v2), cut from a sentence", provider: "eleven", voiceId: "cgSgspJ2msm6clMCkdW9", model: "eleven_multilingual_v2", carrier: true },
  { id: "a-ava-carrier", label: "Azure Ava HD, cut from a sentence", provider: "azure", name: "en-US-Ava:DragonHDLatestNeural", carrier: true },
].map((v) => ({ ...v, round: 2 }));

export const VOICES = [...ROUND1, ...ROUND2];

// ---------- http ----------
async function httpError(r) {
  const e = new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  e.status = r.status;
  return e;
}
async function withRetry(fn) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); } catch (e) {
      if (!(e.status === 429 || e.status >= 500) || attempt >= 5) throw e;
      await new Promise((res) => setTimeout(res, 1000 * Math.min(30, 2 ** attempt)));
    }
  }
}
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;");

// ---------- Google (API key, or a service account key file) ----------
let googleToken, googleProject;
async function googleAuth() {
  if (env.GOOGLE_TTS_API_KEY) return { query: `?key=${env.GOOGLE_TTS_API_KEY}`, headers: {} };
  if (!googleToken) {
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
  }
  return { query: "", headers: { Authorization: `Bearer ${googleToken}`, "x-goog-user-project": googleProject } };
}
async function googleCall(input, voice, rate) {
  const auth = await googleAuth();
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize${auth.query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth.headers },
    body: JSON.stringify({
      input, voice: { languageCode: "en-US", ...voice },
      audioConfig: { audioEncoding: "MP3", sampleRateHertz: 24000, speakingRate: rate },
    }),
  });
  if (!r.ok) throw await httpError(r);
  return Buffer.from((await r.json()).audioContent, "base64");
}
// Chirp 3 HD reads "[pause]" in markup input as a pause.
const google = (v, line, carrier) => googleCall(
  carrier ? { markup: `${carrier} [pause] ${line.text}` } : { text: line.text },
  { name: v.name }, line.slow ? SLOW : 1);

// Gemini TTS: the prompt directs the delivery and is not spoken.
const TEACHER = "You are a warm, patient kindergarten teacher speaking to one five-year-old. " +
  "Natural General American accent. Speak clearly and say every sound fully, including the last one.";
const DIRECTION = {
  name: "Say only the name of this capital letter, clearly and a little slowly, the way you would point to it on a chart.",
  word: "Say only this one word, clearly, with a friendly falling tone, as if reading it from a card.",
  slow: "Say only this one word slowly, so a child can hear each sound, but keep it one smooth word, not broken into parts.",
  sentence: "Say this in a cheerful, encouraging, natural way.",
};
const gemini = (v, line) => googleCall(
  { text: line.text, prompt: `${TEACHER} ${DIRECTION[line.slow ? "slow" : line.kind]}` },
  { name: v.name, model_name: "gemini-2.5-pro-tts" }, 1);

// ---------- ElevenLabs ----------
// v3 reads a bracketed word as a sound to perform, so only tags that name
// a manner of speaking. "[clearly]" came out as a throat clear.
const TAGS = { name: "[calmly]", word: "[warmly]", slow: "[slowly]", sentence: "[warmly] [cheerful]" };
async function eleven(v, line, carrier) {
  let text = line.text;
  if (v.tags) text = `${TAGS[line.slow ? "slow" : line.kind]} ${text}`;
  if (carrier) text = `${carrier} <break time="0.5s" /> ${text}`;
  const body = { text, model_id: v.model };
  if (line.slow) body.voice_settings = { speed: SLOW };
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw await httpError(r);
  return Buffer.from(await r.arrayBuffer());
}

// ---------- Azure ----------
async function azure(v, line, carrier) {
  const rate = line.slow ? `${Math.round((SLOW - 1) * 100)}%` : "0%";
  const lead = carrier ? `${xml(carrier)}<break time="500ms"/>` : "";
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">` +
    `<voice name="${v.name}"><prosody rate="${rate}">${lead}${xml(line.text)}</prosody></voice></speak>`;
  const r = await fetch(`https://${env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
      "User-Agent": "voice-audition",
    },
    body: ssml,
  });
  if (!r.ok) throw await httpError(r);
  return Buffer.from(await r.arrayBuffer());
}

// ---------- carrier: say it in a sentence, keep only the end ----------
const CARRIER = { name: "Here is the letter.", word: "Here is the word." };
// Keeps the audio after the last pause of 300 ms or more: the 500 ms
// break asked for. A shorter test finds the hush before a final b, d, g,
// p or t and keeps only its burst. Fails rather than guess when there is
// no such pause, or the piece left is too short or long to be one word.
async function cutLast(mp3) {
  const dir = join(tmpdir(), `audition-${process.pid}-${Math.random().toString(36).slice(2)}`);
  await mkdir(dir, { recursive: true });
  try {
    const src = join(dir, "in.mp3"), out = join(dir, "out.mp3");
    await writeFile(src, mp3);
    const { stderr } = await run(FFMPEG, ["-hide_banner", "-i", src, "-af", "silencedetect=n=-40dB:d=0.3", "-f", "null", "-"]);
    const starts = [...stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]);
    const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
    const total = +(stderr.match(/time=(\d+):(\d+):([\d.]+)/g) || []).pop()?.split("=")[1].split(":").reduce((a, x) => a * 60 + +x, 0);
    // Speech ends where trailing silence starts (if any reaches the end).
    const speechEnd = starts.length > ends.length ? starts.at(-1) : total;
    const gapEnd = ends.filter((e) => e < speechEnd - 0.1).at(-1);
    if (gapEnd === undefined) throw new Error("no pause before the word");
    const len = speechEnd - gapEnd;
    if (len < 0.25 || len > 1.8) throw new Error(`cut piece is ${len.toFixed(2)} s`);
    await run(FFMPEG, ["-hide_banner", "-y", "-ss", Math.max(0, gapEnd - 0.04).toFixed(3), "-i", src,
      "-t", (len + 0.25).toFixed(3), "-af", "afade=t=in:d=0.01", "-c:a", "libmp3lame", "-q:a", "2", out]);
    return await readFile(out);
  } finally { await rm(dir, { recursive: true, force: true }); }
}

const MAKE = { google, gemini, eleven, azure };
export async function make(v, line) {
  if (!v.carrier) return withRetry(() => MAKE[v.provider](v, line));
  // Takes vary, so a take that will not cut cleanly is retried.
  for (let take = 1; ; take++) {
    const raw = await withRetry(() => MAKE[v.provider](v, line, CARRIER[line.kind]));
    try { return await cutLast(raw); } catch (e) { if (take >= 3) throw e; }
  }
}
const applies = (v, line) => !(v.carrier && line.kind === "sentence");

export const HAS_KEY = {
  google: () => env.GOOGLE_TTS_API_KEY || env.GOOGLE_APPLICATION_CREDENTIALS,
  gemini: () => env.GOOGLE_APPLICATION_CREDENTIALS,
  eleven: () => env.ELEVENLABS_API_KEY,
  azure: () => env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION,
};
export const size = (p) => stat(p).then((s) => s.size, () => 0);

async function main() {
  const manifest = { generated: new Date().toISOString(), slowRate: SLOW, lines: LINES, voices: [] };
  let made = 0, kept = 0, failed = 0;
  for (const v of VOICES) {
    if (ONLY.length && !ONLY.includes(v.id)) {
      const clips = []; for (const l of LINES) if (await size(join(CLIPS, v.id, `${l.id}.mp3`))) clips.push(l.id);
      const { provider, model, name, round, batch } = v;
      if (clips.length) manifest.voices.push({ id: v.id, label: v.label, round, batch, provider, model: model || name, clips });
      continue;
    }
    if (!HAS_KEY[v.provider]()) { console.log(`SKIP ${v.id}: no key for ${v.provider}`); continue; }
    await mkdir(join(CLIPS, v.id), { recursive: true });
    const have = [];
    const lines = LINES.filter((l) => applies(v, l));
    // Two at a time: ElevenLabs' free plan allows few requests at once.
    for (let i = 0; i < lines.length; i += 2) {
      await Promise.all(lines.slice(i, i + 2).map(async (line) => {
        const out = join(CLIPS, v.id, `${line.id}.mp3`);
        try {
          if (!(FORCE && (!ONLY.length || ONLY.includes(v.id))) && (await size(out))) kept++;
          else { await writeFile(out, await make(v, line)); made++; }
          have.push(line.id);
        } catch (e) {
          failed++;
          console.log(`FAIL ${v.id} ${line.id}: ${e.message.slice(0, 200)}`);
        }
      }));
    }
    const { provider, model, name, round, batch } = v;
    manifest.voices.push({ id: v.id, label: v.label, round, batch, provider, model: model || name, clips: LINES.map((l) => l.id).filter((id) => have.includes(id)) });
    console.log(`${v.id}: ${have.length}/${lines.length} clips`);
  }
  await writeFile(join(HERE, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Done: ${made} new, ${kept} kept, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
