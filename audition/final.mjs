// Final round of the voice audition: several takes of every line in each
// finalist voice, each checked by speech-to-text, for final.html. Tests
// what the real pipeline will do: keep the best of a few takes, so a
// voice only has to get a line right once, not first time.
//   node --env-file=../../work/spelling-words/.env audition/final.mjs
// Take 1 is the clip already heard in rounds 1 and 2. Existing takes and
// their checks are kept; pass --force to remake takes 2 and up.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "./check.mjs";
import { LINES, VOICES, make, size } from "./generate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "clips", "final");
const FORCE = process.argv.includes("--force");
const TAKES = 4;
// Picked after round 2 (docs/recorded-voice.md, "Audition results").
const FINALISTS = ["e-hope-v3-tags", "g-sulafat", "g-aoede", "g-kore"];

const md5 = (b) => createHash("md5").update(b).digest("hex");
const load = (p) => readFile(p).then(JSON.parse, () => null);

async function main() {
  const prev = (await load(join(HERE, "final.json")))?.takes || {};
  const result = { generated: new Date().toISOString(), takesPerLine: TAKES, voices: FINALISTS, takes: {} };
  let made = 0, failed = 0, flagged = 0;
  for (const id of FINALISTS) {
    const v = VOICES.find((x) => x.id === id);
    await mkdir(join(OUT, id), { recursive: true });
    // Two lines at a time: ElevenLabs' plan allows few requests at once.
    for (let i = 0; i < LINES.length; i += 2) {
      await Promise.all(LINES.slice(i, i + 2).map(async (line) => {
        const key = `${id}/${line.id}`, takes = [], seen = new Set();
        for (let n = 1; n <= TAKES; n++) {
          const file = join(OUT, id, `${line.id}-${n}.mp3`), rel = `clips/final/${key}-${n}.mp3`;
          const old = prev[key]?.find((t) => t.n === n);
          try {
            if (n === 1) {
              if (!(await size(file))) await copyFile(join(HERE, "clips", id, `${line.id}.mp3`), file);
            } else if (FORCE || !(await size(file))) {
              // A service can return the very same take twice; ask again
              // (up to three more times) for one that differs.
              let audio;
              for (let tries = 0; tries < 4; tries++) {
                audio = await make(v, line);
                if (!seen.has(md5(audio))) break;
              }
              await writeFile(file, audio);
              made++;
            }
            const audio = await readFile(file), hash = md5(audio);
            if (seen.has(hash)) continue; // a duplicate take is dropped
            seen.add(hash);
            const verdict = old && old.hash === hash ? old : { hash, ...(await check(file, line)) };
            if (!verdict.ok) flagged++;
            takes.push({ n, file: rel, hash, heard: verdict.heard, events: verdict.events, ok: verdict.ok });
          } catch (e) {
            failed++;
            console.log(`FAIL ${key} take ${n}: ${e.message.slice(0, 200)}`);
          }
        }
        result.takes[key] = takes;
      }));
    }
    const lines = LINES.map((l) => result.takes[`${id}/${l.id}`] || []);
    const covered = lines.filter((t) => t.some((x) => x.ok)).length;
    console.log(`${id}: ${lines.reduce((a, t) => a + t.length, 0)} takes, ${covered}/${LINES.length} lines with a take that passes the check`);
  }
  await writeFile(join(HERE, "final.json"), JSON.stringify(result, null, 1) + "\n");
  console.log(`Done: ${made} new takes, ${flagged} flagged by the check, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => { console.error(e.message); process.exit(1); });
