// Transcribes audition clips with ElevenLabs speech-to-text (with sound
// tags) and flags any whose words differ from the line, or that has a
// non-speech sound such as a breath or a throat clear. A recogniser can
// mishear a bare word, so a flag is a guide, not a verdict.
//   node --env-file=../../work/spelling-words/.env audition/check.mjs [voice ids]
// The key needs the speech_to_text permission.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const norm = (s) => s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
const LETTER = { a: ["a", "ay", "eh"], e: ["e", "ee"], r: ["r", "are", "ar"] };
// Spelled letters may come back as "b e d" or "bed"; compare loosely.
const spelled = (s) => s.replace(/\b(b|e|d|bee|be|dee)\b/g, "x").replace(/\s/g, "");
export function matches(line, heard) {
  const want = norm(line.text), got = norm(heard);
  if (line.kind === "name") return !!LETTER[want]?.includes(got);
  if (line.id === "spell") return spelled(got) === spelled(want);
  return got === want;
}

// Returns { heard, events } for one mp3 file.
export async function transcribe(file) {
  for (let attempt = 0; ; attempt++) {
    const fd = new FormData();
    fd.append("file", new Blob([await readFile(file)], { type: "audio/mpeg" }), "clip.mp3");
    fd.append("model_id", "scribe_v1");
    fd.append("tag_audio_events", "true");
    fd.append("language_code", "en");
    const r = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: fd,
    });
    if ((r.status === 429 || r.status >= 500) && attempt < 4) {
      await new Promise((s) => setTimeout(s, 2000 * (attempt + 1)));
      continue;
    }
    const j = await r.json();
    if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 160)}`);
    const events = (j.words || []).filter((w) => w.type === "audio_event").map((w) => w.text);
    return { heard: j.text, events };
  }
}

// Checks one clip against its line: { heard, events, ok }.
export async function check(file, line) {
  const t = await transcribe(file);
  return { ...t, ok: matches(line, t.heard) && !t.events.length };
}

async function main() {
  const m = JSON.parse(await readFile(join(HERE, "manifest.json"), "utf8"));
  const only = process.argv.slice(2);
  const lines = Object.fromEntries(m.lines.map((l) => [l.id, l]));
  const jobs = [];
  for (const v of m.voices) if (!only.length || only.includes(v.id)) for (const l of v.clips) jobs.push([v, lines[l]]);
  const results = [];
  for (let i = 0; i < jobs.length; i += 3) {
    await Promise.all(jobs.slice(i, i + 3).map(async ([v, l]) => {
      try { results.push({ v: v.id, l: l.id, ...(await check(join(HERE, "clips", v.id, `${l.id}.mp3`), l)) }); }
      catch (e) { results.push({ v: v.id, l: l.id, err: e.message }); }
    }));
  }
  const bad = results.filter((r) => !r.ok);
  console.log(`${results.length} clips checked, ${bad.length} flagged`);
  for (const r of bad) {
    console.log(`${r.v.padEnd(20)} ${r.l.padEnd(9)} ${r.err || `heard ${JSON.stringify(r.heard)}${r.events.length ? " events " + r.events.join(",") : ""}`}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
