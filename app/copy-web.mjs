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
