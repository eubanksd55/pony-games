// Copies the games from the repo root into www/, which is what the
// app bundles. The games stay where GitHub Pages serves them; this is
// a copy, rebuilt on every sync, never edited by hand.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(here, "www");

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const files = readdirSync(root).filter(f => /\.(html|css|js)$/.test(f));
for (const f of files) cpSync(join(root, f), join(out, f));
console.log(`Copied ${files.length} files to www/: ${files.join(" ")}`);

// The recorded voice: the clips and the manifest the player looks
// them up in. Not review/ (takes waiting for a pick) or the log.
mkdirSync(join(out, "voice"));
cpSync(join(root, "voice", "manifest.json"), join(out, "voice", "manifest.json"));
cpSync(join(root, "voice", "clips"), join(out, "voice", "clips"), { recursive: true });
console.log(`Copied voice/manifest.json and ${readdirSync(join(root, "voice", "clips")).length} clips to www/voice/`);
