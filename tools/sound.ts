// Makes the sounds in sound/ and writes them to src/sounds: all of them, or those whose name starts with one of the arguments.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { SOUNDS } from "../sound/sounds.ts";
import { RATE } from "../sound/synth.ts";

const wanted = process.argv.slice(2);
for (const w of wanted) if (!Object.keys(SOUNDS).some((name) => name.startsWith(w))) throw new Error(`no sound ${w}`);
const dir = new URL("../src/sounds/", import.meta.url);
if (!wanted.length) rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  if (wanted.length && !wanted.some((w) => name.startsWith(w))) continue;
  const bytes = make().bytes();
  writeFileSync(new URL(`${name}.snd`, dir), bytes);
  console.log(`${name.padEnd(30)} ${(bytes.length / 2 / RATE).toFixed(1)} s ${(bytes.length / 1024).toFixed(0).padStart(4)} KB`);
}
