// Transcribes every audition clip with sound-event tags and flags any
// clip whose words differ from the line, or that has a non-speech sound.
import { readFile } from "node:fs/promises";
const ROOT = new URL("./", import.meta.url).pathname;
const m = JSON.parse(await readFile(ROOT + "manifest.json", "utf8"));
const only = process.argv.slice(2);
const lines = Object.fromEntries(m.lines.map(l => [l.id, l]));
const norm = s => s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
const LETTER = { a: ["a", "ay", "eh"], e: ["e", "ee"], r: ["r", "are", "ar"], b: ["b", "be", "bee"], d: ["d", "dee"] };
function ok(line, heard) {
  const want = norm(line.text), got = norm(heard);
  if (line.kind === "name") return LETTER[want]?.includes(got);
  // Spelled letters may come back as "b e d" or "bed"; compare loosely.
  if (line.id === "spell") return got.replace(/\b(b|e|d|bee|dee|be)\b/g, "x").replace(/\s/g, "") === want.replace(/\b(b|e|d)\b/g, "x").replace(/\s/g, "");
  return got === want;
}
const jobs = [];
for (const v of m.voices) if (!only.length || only.includes(v.id)) for (const l of v.clips) jobs.push([v, lines[l]]);
const results = [];
async function one([v, l]) {
  for (let a = 0; a < 4; a++) {
    const fd = new FormData();
    fd.append("file", new Blob([await readFile(`${ROOT}clips/${v.id}/${l.id}.mp3`)], { type: "audio/mpeg" }), "c.mp3");
    fd.append("model_id", "scribe_v1"); fd.append("tag_audio_events", "true"); fd.append("language_code", "en");
    const r = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: fd });
    if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 2000 * (a + 1))); continue; }
    const j = await r.json();
    if (!r.ok) return results.push({ v: v.id, l: l.id, err: `${r.status} ${JSON.stringify(j).slice(0, 120)}` });
    const events = (j.words || []).filter(w => w.type === "audio_event").map(w => w.text);
    return results.push({ v: v.id, l: l.id, heard: j.text, events, ok: ok(l, j.text) && !events.length });
  }
}
for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(one));

const bad = results.filter(r => !r.ok);
console.log(`${results.length} clips checked, ${bad.length} flagged`);
for (const r of bad) console.log(`${r.v.padEnd(20)} ${r.l.padEnd(9)} ${r.err || `heard ${JSON.stringify(r.heard)}${r.events.length ? " events " + r.events.join(",") : ""}`}`);
