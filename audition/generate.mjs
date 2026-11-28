// Voice audition, step 1 of "Recorded voice" in README.md. Makes the same
// test lines in a handful of AI voices for audition/index.html to play
// side by side. Throwaway: delete this folder once a voice is picked.
//
// Run from the repo root on the laptop. The keys are the spelling-words
// ones, read from its .env and never printed:
//   node --env-file=../../work/spelling-words/.env audition/generate.mjs
// Existing clips are kept; pass --force to remake them all.
//
// Clips are saved as the services return them. Loudness and leading
// silence are evened out by the page at playback, so no ffmpeg is needed
// here. The real clip pipeline (step 2) will do both in the files.
import { createSign } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLIPS = join(HERE, "clips");
const env = process.env;
const FORCE = process.argv.includes("--force");

// SLOW matches the games' slow replay rate (first and vowels).
const SLOW = 0.72;

// A bare word or letter gets a full stop, as in the games, so its last
// sound is not cut off. Capital letters, not "ay" / "ee", so each
// service decides how to say a letter name: that is part of the test.
export const LINES = [
  { id: "name-a", label: "Letter name A", text: "A." },
  { id: "name-e", label: "Letter name E", text: "E." },
  { id: "name-r", label: "Letter name R", text: "R." },
  { id: "bat", label: "bat", text: "bat." },
  { id: "bed", label: "bed", text: "bed." },
  { id: "pig", label: "pig", text: "pig." },
  { id: "pot", label: "pot", text: "pot." },
  { id: "bug", label: "bug", text: "bug." },
  { id: "bat-slow", label: "bat, slow", text: "bat.", slow: true },
  { id: "bed-slow", label: "bed, slow", text: "bed.", slow: true },
  { id: "pig-slow", label: "pig, slow", text: "pig.", slow: true },
  { id: "spell", label: "Spelling", text: "Let's write bed. B. E. D. Start with B." },
  { id: "prompt", label: "Prompt", text: "Listen for the first sound." },
  { id: "praise", label: "Praise", text: "Nice listening!" },
];

// General American, warm, clear. Neural2-C is the voice spelling-words
// picked, kept here as a baseline.
export const VOICES = [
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
];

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
let googleToken;
async function googleAuth() {
  if (env.GOOGLE_TTS_API_KEY) return { query: `?key=${env.GOOGLE_TTS_API_KEY}`, headers: {} };
  if (!googleToken) {
    const sa = JSON.parse(await readFile(env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"));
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
  return { query: "", headers: { Authorization: `Bearer ${googleToken}` } };
}
async function google(v, line) {
  const auth = await googleAuth();
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize${auth.query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth.headers },
    body: JSON.stringify({
      input: { text: line.text },
      voice: { languageCode: "en-US", name: v.name },
      audioConfig: { audioEncoding: "MP3", sampleRateHertz: 24000, speakingRate: line.slow ? SLOW : 1 },
    }),
  });
  if (!r.ok) throw await httpError(r);
  return Buffer.from((await r.json()).audioContent, "base64");
}

// ---------- ElevenLabs ----------
async function eleven(v, line) {
  const body = { text: line.text, model_id: v.model };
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
async function azure(v, line) {
  const rate = line.slow ? `${Math.round((SLOW - 1) * 100)}%` : "0%";
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">` +
    `<voice name="${v.name}"><prosody rate="${rate}">${xml(line.text)}</prosody></voice></speak>`;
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

const MAKE = { google, eleven, azure };
const HAS_KEY = {
  google: () => env.GOOGLE_TTS_API_KEY || env.GOOGLE_APPLICATION_CREDENTIALS,
  eleven: () => env.ELEVENLABS_API_KEY,
  azure: () => env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION,
};
const size = (p) => stat(p).then((s) => s.size, () => 0);

async function main() {
  const manifest = { generated: new Date().toISOString(), slowRate: SLOW, lines: LINES, voices: [] };
  let made = 0, kept = 0, failed = 0;
  for (const v of VOICES) {
    if (!HAS_KEY[v.provider]()) { console.log(`SKIP ${v.id}: no key for ${v.provider}`); continue; }
    await mkdir(join(CLIPS, v.id), { recursive: true });
    const have = [];
    // Two at a time: ElevenLabs' free plan allows few requests at once.
    for (let i = 0; i < LINES.length; i += 2) {
      await Promise.all(LINES.slice(i, i + 2).map(async (line) => {
        const out = join(CLIPS, v.id, `${line.id}.mp3`);
        try {
          if (!FORCE && (await size(out))) kept++;
          else { await writeFile(out, await withRetry(() => MAKE[v.provider](v, line))); made++; }
          have.push(line.id);
        } catch (e) {
          failed++;
          console.log(`FAIL ${v.id} ${line.id}: ${e.message.slice(0, 200)}`);
        }
      }));
    }
    const { provider, model, name } = v;
    manifest.voices.push({ id: v.id, label: v.label, provider, model: model || name, clips: LINES.map((l) => l.id).filter((id) => have.includes(id)) });
    console.log(`${v.id}: ${have.length}/${LINES.length} clips`);
  }
  await writeFile(join(HERE, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Done: ${made} new, ${kept} kept, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => { console.error(e.message); process.exit(1); });
