// Draws the clips in anim/ and writes them to src/animations/.
//
//   node tools/anim.ts build [clip...]         all clips, or those whose name starts with one of the arguments
//   node tools/anim.ts sheet out.png shot...   frames as LEDs in one PNG, with their numbers. EVERY=n takes every nth
//                                              frame, and not every 4th. COLS and SIZE set the look
//   node tools/anim.ts gif out.gif shot...     a film of the shots, at the real speed. Needs ffmpeg. SIZE, FPS and
//                                              COLORS make it smaller
//   node tools/anim.ts check [clip...]         what can be measured: lengths, seams, light, flashes
//
//   A shot is a clip, its intro and its loop, or only a section of it, or some frames of that: barrier-bran:loop:0-20.
//   "+" puts clips over each other. The last one says how long the shot is, and the others go on with their loops:
//   run-bravado:loop+barrier-bran:hit+fracter-propeller:intro
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { Canvas, H, LED_GAMMA, W } from "../anim/lib/canvas.ts";
import { type Clip, type Pixels, decode, encode } from "../anim/lib/format.ts";
import { FPS, FRAME, type Part, SECTIONS, type Scene } from "../anim/lib/scene.ts";
import { led, over, png } from "./led.ts";

const root = new URL("../", import.meta.url);
const FILES = readdirSync(new URL("anim/", root)).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3));

function render(part: Part, alpha: boolean): Pixels[] {
  return Array.from({ length: part.frames }, (_, f) => {
    const c = new Canvas();
    if (!alpha) c.clear();
    part.draw(c, f / part.frames, f * FRAME, f);
    return c.pixels();
  });
}

function clipOf(scene: Scene): Clip {
  const alpha = scene.over ?? false;
  const clip: Clip = { width: W, height: H, fps: FPS, mode: alpha ? "rgba" : "rgb", sections: [], frames: [] };
  for (const name of SECTIONS) {
    const part = scene[name];
    if (!part) continue;
    clip.sections.push({ name, start: clip.frames.length, end: clip.frames.length + part.frames - 1 });
    clip.frames.push(...render(part, alpha));
  }
  return clip;
}

/** The clips whose names start with one of `wanted`, or all. */
async function* clips(wanted: string[]): AsyncGenerator<[string, Clip]> {
  for (const name of FILES)
    if (!wanted.length || wanted.some((w) => name.startsWith(w))) yield [name, clipOf((await import(new URL(`anim/${name}.ts`, root).href)).default)];
}

const section = (clip: Clip, name: string) => {
  const found = clip.sections.find((s) => s.name === name);
  if (!found) throw new Error(`no section ${name}: it has ${clip.sections.map((s) => s.name).join(", ")}`);
  return clip.frames.slice(found.start, found.end + 1);
};

/** The frames of the shots, as they look on the bar, and their numbers. */
async function film(shots: string[]): Promise<{ screens: Pixels[]; numbers: number[] }> {
  const screens: Pixels[] = [];
  const numbers: number[] = [];
  const drawn = new Map<string, Clip>();
  /** Where the loop of each clip goes on. */
  const next = new Map<string, number>();
  const clipNamed = async (name: string): Promise<Clip> => {
    if (!drawn.has(name)) for await (const [found, clip] of clips([name])) if (found === name) drawn.set(name, decode(encode(clip)));
    const clip = drawn.get(name);
    if (!clip) throw new Error(`no clip ${name}`);
    return clip;
  };
  for (const shot of shots) {
    const layers = [];
    for (const spec of shot.split("+")) {
      const [name, part = "", range] = spec.split(":");
      const clip = await clipNamed(name);
      const loop = section(clip, "loop");
      const all = part ? section(clip, part) : [...section(clip, "intro"), ...loop];
      const [from, to] = range ? range.split("-").map(Number) : [0, all.length - 1];
      const once = part === "loop" ? [] : all.slice(from, to + 1);
      const start = part === "loop" ? (range ? from : (next.get(name) ?? 0)) : 0;
      layers.push({ name, from, length: to - from + 1, start, once, at: (i: number) => once[i] ?? loop[(start + i - once.length) % loop.length] });
    }
    const top = layers.at(-1)!;
    for (let i = 0; i < top.length; i++) {
      screens.push(layers.reduce((under, l) => over(under, l.at(i)) as Pixels, new Uint8ClampedArray(W * H * 4)));
      numbers.push(top.from + i);
    }
    for (const l of layers) next.set(l.name, l.start + Math.max(top.length - l.once.length, 0));
  }
  return { screens, numbers };
}

const light = (px: Pixels, i: number) =>
  (px[i + 3] / 255) * (0.21 * (px[i] / 255) ** LED_GAMMA + 0.72 * (px[i + 1] / 255) ** LED_GAMMA + 0.07 * (px[i + 2] / 255) ** LED_GAMMA);

/**
 * The most flashes in any second. A flash is a rise and a fall of the light of the whole screen by a tenth or more.
 * More than three can start a seizure in some people: https://www.w3.org/TR/WCAG22/#three-flashes-or-below-threshold
 */
function flashes(frames: Pixels[]): number {
  const all = frames.map((px) => px.reduce((sum, _, i) => (i % 4 ? sum : sum + light(px, i)), 0) / (W * H));
  const at: number[] = [];
  let [low, high, rising] = [all[0], all[0], true];
  all.forEach((v, i) => {
    if (rising) {
      if (v > high) high = v;
      else if (high - v >= 0.1 && high - low >= 0.1) {
        at.push(i);
        [low, rising] = [v, false];
      } else if (v < low) low = high = v;
    } else if (v < low) low = v;
    else if (v - low >= 0.1) [high, rising] = [v, true];
  });
  return Math.max(0, ...at.map((a) => at.filter((b) => b >= a && b < a + FPS).length));
}

/** The largest part of the screen that lights up at the same time, within four frames. */
function lit(frames: Pixels[]): number {
  let most = 0;
  frames.forEach((px, f) => {
    for (let k = 1; k <= Math.min(4, f); k++) {
      let count = 0;
      for (let i = 0; i < px.length; i += 4) if (light(px, i) - light(frames[f - k], i) >= 0.1) count++;
      most = Math.max(most, count / (W * H));
    }
  });
  return most;
}

const difference = (a: Pixels, b: Pixels) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;

const [command, ...args] = process.argv.slice(2);
if (command === "build") {
  const dir = new URL("src/animations/", root);
  if (!args.length) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let total = 0;
  for await (const [name, clip] of clips(args)) {
    const file = encode(clip);
    decode(file);
    writeFileSync(new URL(`${name}.anim`, dir), file);
    total += file.length;
    console.log(`${name.padEnd(28)} ${String(clip.frames.length).padStart(4)} frames ${(file.length / 1024).toFixed(0).padStart(5)} KB`);
  }
  console.log(`${(total / 1024 / 1024).toFixed(1)} MB`);
} else if (command === "sheet") {
  const every = Number(process.env.EVERY ?? 4);
  const { screens: all, numbers } = await film(args.slice(1));
  const screens = all.filter((_, i) => numbers[i] % every === 0);
  const labels = numbers.filter((n) => n % every === 0);
  writeFileSync(args[0], png(led(screens, Number(process.env.SIZE ?? 10), Number(process.env.COLS ?? 2), labels)));
  console.log(`${screens.length} frames`);
} else if (command === "gif") {
  const { screens } = await film(args.slice(1));
  const images = screens.map((s) => led([s], Number(process.env.SIZE ?? 10)));
  const { w, h } = images[0];
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${w}x${h}`, "-r", "31.25", "-i", "-", "-vf",
      `fps=${process.env.FPS ?? 25},split[a][b];[a]palettegen=max_colors=${process.env.COLORS ?? 256}:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
      "-loop", "0", args[0]],
    { input: Buffer.concat(images.map((i) => i.rgb)), maxBuffer: 1 << 30 },
  );
  console.log(`${screens.length} frames, ${(screens.length * FRAME).toFixed(1)} s`);
} else if (command === "check") {
  let bad = 0;
  for await (const [name, clip] of clips(args)) {
    const loop = section(clip, "loop");
    const steps = loop.slice(1).map((f, i) => difference(f, loop[i])).sort((a, b) => a - b);
    const usual = steps[Math.floor(steps.length * 0.95)] ?? 0;
    const seam = difference(loop.at(-1)!, loop[0]);
    const mean = loop.reduce((n, px) => n + px.reduce((m, v, i) => m + (i % 4 < 3 ? (v / 255) ** LED_GAMMA : 0), 0), 0) / (W * H * 3 * loop.length);
    const problems = loop.length > 1 && seam > usual * 1.5 + 0.5 ? ["the loop has a seam"] : [];
    const parts = clip.sections.map(({ name: which, start, end }) => {
      const time = `${which} ${((end - start + 1) * FRAME).toFixed(1)} s`;
      if (which === "loop") return `${time} (step ${usual.toFixed(1)}, seam ${seam.toFixed(1)}, light ${(100 * mean).toFixed(0)}%)`;
      const frames = section(clip, which);
      const join = difference(frames.at(-1)!, loop[0]);
      const count = flashes([loop[0], ...frames, ...loop, ...loop]);
      const area = lit([loop[0], ...frames]);
      if (join > usual * 3 + 2) problems.push(`${which} does not run into the loop`);
      if (count > 3) problems.push(`${which}: ${count} flashes in a second`);
      // People press these many times in a second. A small flash is safe at any speed.
      if ((which === "hit" || which === "fire" || /^(fracter|decoder|killer)-/.test(name)) && area > 0.4) problems.push(`${which} lights too much at once`);
      return `${time} (join ${join.toFixed(1)}, lights ${(100 * area).toFixed(0)}%)`;
    });
    bad += problems.length;
    console.log(`${name.padEnd(28)} ${parts.join(", ")}${problems.length ? `  <- ${problems.join(", ")}` : ""}`);
  }
  if (bad) process.exitCode = 1;
} else {
  console.error(readFileSync(new URL(import.meta.url), "utf8").split("\nimport")[0]);
  console.error(FILES.join(" "));
  process.exitCode = 1;
}
