// Makes the sounds in sound/ and writes them to src/sounds: all of them, or those whose name starts with one of the arguments.
// To hear one on the computer:
//
//   node tools/sound.ts killer && ffplay -f s16le -ar 44100 -ch_layout mono -autoexit src/sounds/killer-revolver.snd
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { SOUNDS } from "../sound/sounds.ts";
import { RATE } from "../sound/synth.ts";

const wanted = process.argv.slice(2);
const dir = new URL("../src/sounds/", import.meta.url);
if (!wanted.length) rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  if (wanted.length && !wanted.some((w) => name.startsWith(w))) continue;
  const bytes = make().bytes();
  writeFileSync(new URL(`${name}.snd`, dir), bytes);
  console.log(`${name.padEnd(30)} ${(bytes.length / 2 / RATE).toFixed(1)} s ${(bytes.length / 1024).toFixed(0).padStart(4)} KB`);
}
