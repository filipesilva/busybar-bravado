import { hash, smooth, span, track } from "../anim/lib/math.ts";
import {
  RATE, Sound, type Voice, clicks, drive, dust, filter, glide, hit, hold, melody, noise, note, pulse, saw, sine, sum, swell, times, tube,
} from "./synth.ts";

/** A short noise around a pitch. */
const crack = (seed: number, hz: number, q: number, decay: number) => times(filter("band", noise(seed), hz, q), hit(0.0005, decay));
/** Something heavy lands. */
const thud = (seed: number, hz: number, decay: number) => drive(times(filter("low", noise(seed), hz), hit(0.001, decay)), 4);
/** Air that rushes by, from one pitch to another. */
const whoosh = (seed: number, from: number, to: number, seconds: number) =>
  times(filter("band", noise(seed), glide(from, to, seconds), 1.5), swell(seconds * 0.8));
/** Two saws that are a little out of tune, behind a filter that opens or closes. */
const synth = (hz: number, from: number, to: number, seconds: number) =>
  filter("low", sum(saw(hz * 0.996), saw(hz * 1.004)), glide(from, to, seconds), 1.2);

/** A blast, and what comes back from the walls. */
function blast(s: Sound, start: number, body: number, tail: number, gain: number): void {
  s.add(start, 0.5, times(filter("low", drive(times(noise(1), hit(0.0003, body)), 9), glide(15000, 900, 0.25)), gain));
  s.add(start, tail * 6, times(filter("low", noise(2), glide(6000, 600, 0.8)), (t) => 0.6 * gain * hit(0.012, tail)(t)));
  for (const [i, late] of [0.071, 0.118, 0.187].entries())
    s.add(start + late, 0.4, times(thud(20 + i, 3200 - i * 700, 0.05), (0.2 * gain) / (1 + i * 0.6)));
}
/** Splinters of glass: fewer and fewer of them. */
function glass(s: Sound, start: number, seconds: number, count: number, gain: number): void {
  s.add(start, 0.1, times(filter("high", noise(3), 3000), (t) => gain * hit(0.0005, 0.02)(t)));
  for (let i = 0; i < count; i++) {
    const [hz, loud] = [2200 + 7200 * hash(i, 2), gain * (0.15 + 0.5 * hash(i, 3))];
    const ring = hit(0.0004, 0.012 + 0.05 * hash(i, 4));
    s.add(start + seconds * hash(i, 1) ** 2.2, 0.25, times(sum(sine(hz), times(sine(hz * 1.47), 0.6), crack(i + 1, hz, 3, 0.002)), (t) => loud * ring(t)));
  }
}
/** The ground shakes. */
function quake(s: Sound, start: number, seconds: number, gain: number): void {
  const shake = filter("low", noise(9), 36);
  const ground = filter("low", drive(sum(noise(1), times(dust(2, 480), 5.5)), 0.8), glide(326, 566, seconds));
  s.add(start, seconds * 1.25, times(ground, (t) => gain * (0.35 + 8.6 * Math.abs(shake(t))) * hold(seconds * 0.45, seconds * 0.35, seconds * 0.15)(t)));
}
/** A raven. */
function caw(s: Sound, start: number, pitch: number, gain: number): void {
  const throat = (hz: number) => {
    const [cords, breath] = [clicks((t) => pitch * (1 - 0.6 * t), 0.17, 2), noise(4)];
    return filter("band", (t) => 13 * cords(t) + breath(t), hz, 8);
  };
  s.add(start, 0.4, times(drive(sum(throat(1300), throat(1560), times(throat(3400), 0.4)), 0.75), (t) => gain * hold(0.025, 0.2, 0.05)(t)));
}

/** Teeth that close on something hard. */
function bite(s: Sound, start: number, gain: number): void {
  for (let i = 0; i < 55; i++)
    s.add(start + 0.14 * hash(i, 1) ** 0.82, 0.03, times(drive(crack(i + 40, 720 + 4300 * hash(i, 2), 2.8, 0.0021), 1.3), gain * (0.3 + 0.7 * hash(i, 3))));
  s.add(start, 0.25, times(thud(7, 550, 0.028), 0.7 * gain));
  s.add(start, 0.05, times(crack(3, 3500, 2, 0.004), 2 * gain));
}
/** Electricity that jumps over, in fits and starts. */
function zap(s: Sound, start: number, seconds: number, gain: number): void {
  const arc = filter("high", drive(sum(noise(6), times(dust(7, 2400), 1.2), times(clicks(134, 0, 8), 12)), 2.4), 800);
  const jump = (t: number) => (hash(Math.floor(t * 110), 2) < 0.5 ? 0.5 + hash(Math.floor(t * 110), 3) : 0.06);
  s.add(start, seconds * 1.4, times(arc, (t) => 0.7 * gain * jump(t) * hold(0.001, seconds * 0.7, seconds * 0.15)(t)));
  s.add(start, 0.3, times(saw(glide(7500, 700, 0.1)), (t) => 0.25 * gain * hit(0.001, 0.05)(t)));
}
/** A stone on a wooden board. */
function clack(s: Sound, start: number, gain: number): void {
  s.add(start, 0.02, times(noise(1), (t) => gain * hit(0.0002, 0.0012)(t)));
  for (const [i, hz] of [760, 1360, 3300].entries()) s.add(start, 0.25, times(sum(times(crack(i + 2, hz, 5, 0.012), 3), times(sine(hz), (t) => 0.4 * hit(0.0004, 0.012)(t))), gain / (1 + i * 0.4)));
  s.add(start, 0.3, times(crack(9, 250, 3, 0.052), 3.4 * gain));
}

/** A gauge that flips open, and its needle, which goes from wedge to wedge like a ratchet. */
function gauge(s: Sound, ticks: number[]): void {
  s.add(0, 0.05, times(crack(1, 1900, 1.2, 0.006), 1.4));
  s.add(0.03, 0.05, times(crack(2, 900, 1.5, 0.01), 1.2));
  for (const [i, at] of ticks.entries())
    for (const [k, late] of [0, 0.011, 0.02].entries())
      s.add(at + late, 0.03, times(crack(3 + i * 3 + k, 1900 - 350 * k, 1.1, 0.003), 1.6 - 0.4 * k));
}
/** An old television that goes out. */
function switchOff(s: Sound, off: number): void {
  s.add(off, 0.45, times(sine(glide(7500, 700, 0.25)), (t) => 0.5 * hit(0.002, 0.1)(t)));
  s.add(off, 0.3, times(filter("low", noise(9), glide(7000, 300, 0.2)), (t) => 0.7 * hit(0.001, 0.07)(t)));
  s.add(off + 0.02, 0.3, times(thud(10, 700, 0.05), 0.8));
}
/** Something very big goes by under water: a push of pressure, and a deep tone that falls. */
function surge(s: Sound, start: number, hz: number, decay: number, gain: number): void {
  s.add(start, decay * 5, times(drive(times(sine(glide(hz * 2.4, hz, 0.06)), hit(0.004, decay)), 6), (t) => 0.8 * gain * hit(0.002, decay * 1.4)(t)));
  s.add(start, decay * 5, times(filter("band", noise(Math.round(hz)), glide(1500, 260, decay), 1.2), (t) => 2.4 * gain * hit(0.008, decay)(t)));
}
/** A pitch that goes up in `up` seconds, and down again in `down`. */
function arch(from: number, top: number, to: number, up: number, down: number): (t: number) => number {
  const [rise, fall] = [glide(from, top, up), glide(top, to, down)];
  return (t) => (t < up ? rise(t) : fall(t - up));
}
/** A voice and its echo from the ground, which comes later and later: how a jet sounds that flies away. `late` goes up to 0.02 s. */
function flyby(voice: Voice, late: (t: number) => number, gain: number): Voice {
  const past = new Float64Array(1024);
  let i = 0;
  return (t) => {
    const v = (past[i % 1024] = voice(t));
    const back = late(t) * RATE;
    const [n, part] = [Math.floor(back), back % 1];
    const echo = past[(i - n + 1024) % 1024] * (1 - part) + past[(i - n + 1023) % 1024] * part;
    i++;
    return v + gain * echo;
  };
}
/** A missile: a thump in its tube, and a motor that lights up, tears the air, and gets away. The lower the pitch, the heavier it is. */
function launch(s: Sound, start: number, seed: number, pitch: number, gain: number): void {
  s.add(start, 0.2, times(drive(crack(seed, 380 * pitch, 2.5, 0.035), 6), 0.8 * gain));
  s.add(start, 0.1, times(crack(seed, 1700 * pitch, 0.7, 0.008), 2 * gain));
  const [lit, gone] = [0.13 / pitch, 0.6 / pitch];
  const tone = arch(800 * pitch, 4600 * pitch, 780 * pitch, lit, gone);
  const fuel = sum(noise(seed + 1), times(clicks((t) => 105 * pitch - 30 * t, 0.5, seed + 2), 8));
  const motor = drive(sum(filter("band", fuel, tone, 1.9), times(filter("low", noise(seed + 3), 900 * pitch), 0.45)), 2.4);
  const push = sum(times(hit(0.8 * lit, 0.14 / pitch), 0.75), times(hold(0.1, 0.2, 0.2), 0.12));
  s.add(start + 0.01, 1.2, times(flyby(motor, glide(0.0004, 0.0035, gone), 0.55), (t) => gain * push(t)));
}
/** An explosion that is far away: no crack, but a boom that rolls. */
function strike(s: Sound, start: number, seed: number, size: number, gain: number): void {
  s.add(start, 0.9, times(filter("low", drive(times(noise(seed), hit(0.002, 0.08 * size)), 8), glide(3800, 330, 0.35)), 1.1 * gain));
  const roll = filter("low", sum(noise(seed + 1), times(dust(seed + 2, 260), 7)), glide(1700, 320, 0.7));
  s.add(start, 1, times(roll, (t) => 0.9 * gain * hold(0.03, 0.08, 0.16 * size)(t)));
}
/** A horn as large as a building: low, wide and dirty. */
function horn(s: Sound, start: number, n: number, seconds: number, gain: number): void {
  const reeds = sum(...[0.5, 0.503, 0.994, 1, 1.007, 1.498].map((k) => saw(note(n) * k)));
  const mouth = filter("low", reeds, arch(260, 2100, 340, 0.12, seconds), 1.3);
  s.add(start, seconds * 1.4, times(drive(mouth, 0.9), (t) => gain * hold(0.05, seconds * 0.5, seconds * 0.25)(t)));
}

/** A sound as a voice, to drive or to filter all of it together. */
const played = (s: Sound): Voice => (t) => s.samples[Math.round(t * RATE)] ?? 0;
/** The motor of a chain saw: explosions that ring in its exhaust. `rev` is how many there are in a second. */
function engine(seconds: number, rev: (t: number) => number): Voice {
  const [spark, air] = [clicks(rev, 0.065, 3), noise(53)];
  let [count, puff] = [0, 0];
  const bangs = new Sound(seconds).add(0, seconds, (t) => {
    // No two explosions in a row are the same, which makes it growl.
    const bang = spark(t) && [1, 0.63, 0.84, 0.54][count++ % 4];
    puff = puff * Math.exp(-200 / RATE) + bang;
    return 8 * bang + 1.7 * puff * air(t);
  });
  const ring = (hz: number, q: number, gain: number) => times(filter("band", played(bangs), (t) => hz * (0.85 + rev(t) / 630), q), gain);
  return sum(ring(270, 3.2, 1.2), ring(567, 2.9, 2.4), ring(1230, 2.9, 1.3), ring(2670, 1.5, 0.35), times(saw(rev), 0.75));
}
/** A bubble of air in water: a short tone that rises. */
function bubble(s: Sound, start: number, hz: number, gain: number): void {
  const ring = 6 / hz;
  s.add(start, ring * 5, times(sine((t) => hz * (1 + (0.2 * t) / ring)), (t) => gain * hit(0.002, ring)(t)));
}
/** A blade of a propeller goes by under water: a wave, and the bubbles that it tears loose. `mouth` is the pitch that it is loudest at. */
function blade(s: Sound, start: number, seconds: number, mouth: number, seed: number): void {
  const push = (t: number) => Math.sin(Math.PI * Math.min(t / seconds, 1)) ** 1.5;
  for (const k of [1, 2])
    s.add(start, seconds * 1.34, times(filter("band", noise(seed + k), (t) => k * mouth * (0.65 + 0.7 * push(t)), 1.5), (t) => (0.56 / k ** 0.6) * push(t)));
  for (let i = 0; i < 18; i++)
    bubble(s, start + 0.45 * seconds * hash(seed, i, 2), mouth * 3.4 ** (2 * hash(seed, i, 1) - 1), 0.2 + 0.48 * hash(seed, i, 3));
}

/** A sixteenth note of the music, at 112 beats a minute. The BUSY Bar can only change files every 2048 samples, and 46 times that is one bar. */
const STEP = (46 * 2048) / 16 / RATE;
const BAR = 16 * STEP;
/** How long the echoes go on after the last bar of a file. The next file can come a little late. */
const TAIL = 0.2;

/** The chords of the music: a bass, the three voices of the pad, and the two low and three high tones of the arpeggio. */
interface Chord { bass: number; pad: number[]; tones: number[] }
/** An m is a minor chord. In the last two, one voice of D minor climbs from its A to B flat, and to B. */
const Dm: Chord = { bass: 50, pad: [57, 62, 65], tones: [62, 69, 74, 76, 81] };
const Bb: Chord = { bass: 46, pad: [58, 62, 65], tones: [62, 65, 72, 74, 77] };
const Gm: Chord = { bass: 43, pad: [58, 62, 67], tones: [62, 70, 74, 77, 79] };
const Eb: Chord = { bass: 51, pad: [58, 63, 67], tones: [67, 70, 74, 77, 79] };
const Am: Chord = { bass: 45, pad: [57, 60, 64], tones: [64, 69, 72, 76, 79] };
const Dm_Bb: Chord = { bass: 50, pad: [58, 62, 65], tones: [62, 69, 74, 77, 81] };
const Dm_B: Chord = { bass: 50, pad: [59, 62, 65], tones: [62, 69, 74, 77, 81] };

/**
 * One bar of the music. `open` is how far its filters are open, in octaves. The rows have sixteen steps, and a dot is a rest.
 * For the arpeggio, the numbers are the tones of the chord; `toneAt` may change a low one just before the next chord. For the
 * others, - is soft, x is loud, ^ is louder or an octave higher, and ~ holds on. Nobody hears a soft beat: it only pushes the pad and the arpeggio down.
 */
type Bar = [
  chord: Chord, open: number, arpeggio: string, bass: string, beat: string, ticks: string, hiss: string, data: string,
  line?: number, pad?: string,
];
const NONE = "................";
const PARTS: Bar[][] = [
  // The net at night.
  [
    [Dm, 0, "0120130140130121", "-.x.-.x.-.x.-.x.", "x...x...x...x...", "...x..xx...x..x.", NONE, NONE],
    [Dm, 0.5, "0140130120130121", "-.x.-.x.-.x.-.x.", "x...x...x...x...", "...x..xx...x..x.", NONE, "............x~~."],
    [Bb, 1.25, "0120130140130121", "-.x.-.x.-.x.-.x.", "x...x...x...x...", "...x..xx...x..x.", "..x...x...x...x.", NONE],
    [Bb, 1.2, "0140130120130121", "-.x.-.x.-.x.-.x.", "x...x...x...x...", "...x..xx...x..x.", "..x...x...x...x.", "..........x~~~~."],
    [Gm, 0.9, "2013014013012010", "-.x--.x--.x--.x-", "x...x...x...x...", "...x..xx...x..x.", ".-x-.-x-.-x-.-x-", NONE, 74],
    [Gm, 1.2, "4013012013012010", "-.x--.x--.x--.x-", "x...x...x...x...", "...x..xx...x..x.", ".-x-.-x-.-x-.-x-", "........x~~~~~~.", 72],
    [Eb, 1.25, "2013014013012010", "-.x.-.x.-.x.-.x.", "x...-...x...-...", "...x..xx...x..x.", NONE, "..........x~~~~.", 70],
    [Eb, 0.5, "4013012013012010", "-.x.-.x.-.x.-.x.", "x...-...x...-...", "...x..xx...x..x.", NONE, "..........x~~~~.", 70],
  ],
  // The bass runs, and a voice climbs in the dark.
  [
    [Dm, 0.6, "4.....3.........", "x-^--^--^--^-^-^", "x...x...x...x...", "....x..x....x..x", NONE, NONE],
    [Dm_Bb, 0.8, "......2.....3...", "--^--^--^--^-^-^", "x...x...x...x...", "....x..x....x..x", NONE, NONE],
    [Dm_B, 1, "4.....3.........", "x-^--^--^--^-^-^", "x...x...x...x...", "....x..x....x..x", "..x...x...x...x.", NONE],
    [Dm_Bb, 0.9, "......3.....2...", "--^--^--^--^-^-^", "x...x...x...x...", "....x..x....x..x", "..x...x...x...x.", "..........x~~~~."],
    [Gm, 0.8, "0123401234012340", "-.x--.x--.x--.x-", "x...x...x...x...", "....x..x....x..x", ".-x-.-x-.-x-.-x-", NONE],
    [Gm, 1.1, "1234012340123401", "-.x--.x--.x--.x-", "x...x...x...x...", "....x..x....x..x", ".-x-.-x-.-x-.-x-", "............x~~."],
    [Bb, 1.2, "0123401234012340", "-.x--.x--.x--.x-", "x...x...x...x...", "....x..x....x..x", "..x...x...x...x.", NONE],
    [Bb, 0.9, "1234012340123401", "--^--^--^--^-^-^", "x...x...x...x...", "....x..x....x..x", "..x...x...x...x.", "......x~......x~"],
  ],
  // Half as fast, and the bass leaves holes.
  [
    [Am, 1, "0.1.2.3.4.3.2.1.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "....x.......x...", NONE],
    [Am, 0.9, "0.1.2.3.4.3.2.1.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "....x.......x...", NONE],
    [Gm, 0.7, "0.1.2.3.4.3.2.1.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "....x.......x...", NONE],
    [Gm, 0.5, "0.1.2.3.4.3.2.1.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "....x.......x...", "............x~~."],
    [Dm, 0.5, "4.3.2.1.0.1.2.3.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "..x.x.x...x.x.x.", NONE],
    [Dm, 0.7, "4.3.2.1.0.1.2.3.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "..x.x.x...x.x.x.", NONE],
    [Bb, 0.8, "4.3.2.1.0.1.2.3.", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "..x.x.x...x.x.x.", NONE],
    [Bb, 0.5, "4.3.2.1.01234321", "x~.x~.x~......-.", "x.......x.......", "....x..x....x...", "..x.x.x...x.x.x.", "..........x~~~~~"],
  ],
  // The pad alone, in pulses. Then the others come back, one by one.
  [
    [Gm, 2.2, NONE, "-~~~~~~~........", "x...............", "...x..xx...x..x.", NONE, NONE, 0, "^-^^-^^-^-^^-^^-"],
    [Gm, 2.1, NONE, NONE, NONE, "...x..xx...x..x.", NONE, NONE, 0, "^-^^-^^-^-^^-^^-"],
    [Eb, 1.8, NONE, "-~~~~~~~........", NONE, "...x..xx...x..x.", NONE, NONE, 0, "^-^^-^^-^-^^-^^-"],
    [Eb, 1.3, NONE, NONE, NONE, "...x..xx...x..x.", NONE, "........x~~~~~~.", 0, "^-^^-^^-^-^^-^^-"],
    [Dm, 0.6, "2...3...4...3...", "-.x.-.x.-.x.-.x.", "x...-...x...-...", "...x..xx...x..x.", NONE, NONE, 0, "x-xx-xx-x-xx-xx-"],
    [Dm, 0.7, "2.0.3.0.4.0.3.0.", "-.x.-.x.-.x.-.x.", "x...-...x...-...", "...x..xx...x..x.", "..x...x...x...x.", NONE, 0, "x-xx-xx-x-xx-xx-"],
    [Am, 0.9, "2013014013012010", "-.x--.x--.x--.x-", "x...x...x...x...", "...x..xx...x..x.", "..x...x...x...x.", NONE],
    [Am, 1.1, "4013012013012010", "-.x--.x--.x--.x-", "x...x...x...x...", "...x..xx...x..x.", ".-x-.-x-.-x-.-x-", "x..x..x..x..x~~~"],
  ],
  // A new chord in each bar, a slow line above it, and data everywhere.
  [
    [Bb, 1, "3210321032103210", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", "..x...x...x...x.", "......^~......^~", 74],
    [Am, 1.2, "3210321032103210", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", "..x...x...x...x.", "..............^~", 72],
    [Gm, 1.4, "3210321032103210", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", "..x...x...x...x.", "......^~......^~", 70],
    [Dm, 1.2, "3210321032103210", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", "..x...x...x...x.", "..........^~~~~.", 69],
    [Bb, 1.1, "4321432143214321", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", ".-x-.-x-.-x-.-x-", "......^~......^~", 77],
    [Am, 1.3, "4321432143214321", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", ".-x-.-x-.-x-.-x-", "..............^~", 76],
    [Gm, 1.4, "3210321032103210", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", "..x...x...x...x.", "......^~......^~", 74],
    [Eb, 0.8, "3210321032103210", "-.-^-.-^-.-^-.-^", "x...x...x...x...", "..x..x....x..x..", "..x...x...x...x.", "..........^~~~~~", 70],
  ],
];

/** A value that changes with time. */
type Curve = (t: number) => number;
/** The notes in a row of the score: the step that each one starts at, its sign, and how many steps it lasts. */
const notesIn = (row: string) =>
  [...row.matchAll(/[-x^]~*/g)].map(({ 0: note, index }) => ({ i: index, sign: note[0], length: note.length }));
/** The wave of the bass. A pulse of a fifth has no fifth overtone: that is a major third, which rubs against the minor chords. */
const reed = (n: number) => pulse(note(n), 0.2);
/** Each beat pushes the pad and the arpeggio down for a moment. */
function pushOf(beats: string): Curve {
  const since = [...beats].map((_, i) => i - (beats.slice(0, i + 1).match(/[-x]\.*$/)?.index ?? -Infinity));
  const push = hit(0.012, 0.11);
  return (t) => push((since[Math.floor(t / STEP)] ?? Infinity) * STEP + (t % STEP));
}

/** If a note is a semitone away from a voice of the pad, in any octave. */
const rubs = (n: number, { pad }: Chord) => pad.some((voice) => [1, 11].includes(Math.abs(n - voice) % 12));
/** What the arpeggio plays on step `i`. Its last low tones in a chord also have to fit the next one, or their echo rubs against it. */
function toneAt(i: number, tone: number, chords: Chord[]): number {
  const [now, soon] = [chords[i >> 4], chords[(i + 4) >> 4]];
  const others = [soon.tones[tone], now.tones[tone], ...now.tones.slice(2)];
  return (tone < 2 && others.find((n) => !rubs(n, now) && !rubs(n, soon))) || now.tones[tone];
}
/** The arpeggio on a soft saw, with its echo. After the chords of its bars comes the one that they lead to. */
function arpeggio(s: Sound, row: string, chords: Chord[], open: Curve, push: Curve): void {
  let n = 0;
  const notes = [...row].map((tone, i) => (n = tone === "." ? n : toneAt(i, +tone, chords)));
  const hz = melody(notes, STEP, 0.002);
  const gate = hold(0.004, 0.08, 0.022);
  const loud = (t: number) => {
    const i = Math.floor(t / STEP);
    return (row[i] ?? ".") === "." ? 0 : (notes[i] > 71 ? 1 : 0.78) * gate(t % STEP);
  };
  const saws = sum(saw((t) => 0.993 * hz(t)), saw((t) => 1.007 * hz(t)));
  const plucked = filter("low", times(saws, loud), (t) => 560 * open(t) * (1 + 2.2 * Math.exp(-(t % STEP) / 0.045)), 2.2);
  s.fill(times(plucked, (t) => 0.27 * (1 - 0.35 * push(t))));
  s.echo(3 * STEP, 0.35);
}
/** Three dark voices that slide from chord to chord. */
function pad(s: Sound, row: string, chords: Chord[], open: Curve, push: Curve): void {
  const loud = [...row].map((sign) => (sign === "-" ? 0.5 : sign === "x" ? 1 : 1.7));
  for (const i of [0, 1, 2]) {
    const hz = melody(chords.map((chord) => chord.pad[i]), BAR, 0.15);
    const saws = sum(...[0.9952, 1.0007, 1.0051].map((k) => saw((t) => k * hz(t))));
    let gate = loud[0];
    const gated = (t: number) => (gate += 0.006 * ((loud[Math.floor(t / STEP)] ?? gate) - gate));
    s.fill(times(filter("low", saws, (t) => 430 * open(t) ** 0.8, 0.75), (t) => 0.12 * gated(t) * (1 - 0.55 * push(t))));
  }
}
/** A slow line above the chords. Its notes swell and fade, one in each bar. */
function line(s: Sound, notes: (number | undefined)[]): void {
  for (const [bar, n] of notes.entries()) {
    if (!n) continue;
    const saws = sum(...[0.998, 1.002].map((k) => saw((t) => k * note(n) * (1 + 0.003 * Math.sin(31 * t)))));
    s.add(bar * BAR, BAR, times(filter("low", saws, 1000, 0.8), (t) => 0.09 * smooth(t / 0.6)));
  }
}
/** A burst of data: grains at pitches that jump about. With `drop` they get lower on the way, like something that rushes by. */
function data(s: Sound, start: number, seconds: number, grain: number, gain: number, drop = 1): void {
  const seed = Math.round(start * 1000);
  for (let i = 0; i * grain < seconds; i++) {
    if (hash(i, seed) > 0.75) continue;
    const hz = (1100 + 3200 * hash(i >> 1, seed)) * drop ** ((2 * i * grain) / seconds - 1);
    s.add(start + i * grain, 0.03, times(crack(i + 1, hz, 6, grain / 5), gain * (0.4 + 0.6 * hash(i, seed, 1))));
  }
}
/** The music has no drums, but a machine: a bass, a muted pulse on the beat, ticks, hisses, and bursts of data. */
function machine(s: Sound, chords: Chord[], basses: string, beats: string, ticks: string, hisses: string, bursts: string): void {
  for (const { i, sign, length } of notesIn(basses)) {
    const long = (length - 1) * STEP;
    const bass = filter("low", reed(chords[i >> 4].bass + (sign === "^" ? 12 : 0)), (t) => 380 + 900 * Math.exp(-t / 0.05), 1);
    s.add(i * STEP, 0.45 + long, times(bass, (t) => (sign === "-" ? 0.33 : 0.55) * hold(0.004, long, 0.09)(t)));
  }
  for (const { i, sign } of notesIn(beats)) if (sign === "x") s.add(i * STEP, 0.2, times(crack(1, 360, 1.3, 0.03), 2));
  for (const { i } of notesIn(ticks)) s.add(i * STEP, 0.03, times(crack(i % 16, 2200 + 2600 * hash(i % 16, i >> 5), 5, 0.0035), 1.1));
  for (const { i, sign } of notesIn(hisses))
    s.add(i * STEP, 0.06, times(filter("high", noise(i), 6500), (t) => (sign === "-" ? 0.1 : 0.24) * hit(0.001, 0.014)(t)));
  for (const { i, sign, length } of notesIn(bursts)) data(s, i * STEP, length * STEP, 0.03, sign === "^" ? 1.4 : 0.8);
}

/** An empty sound for the music. They all have the same scale, so that each instrument is as loud in one file as in the next. */
const music = (seconds: number) => new Sound(seconds, 0.38, 1.9);
/** The music gets quiet for a moment at the end of a file, so that nobody hears the cut. Then its echoes fade. */
const breath = (end: number): Curve => track(smooth, [end - 0.1, 1], [end, 0.4], [end + TAIL, 0]);

/** Eight bars of the music. They lead to the bar that comes after them. */
function part(bars: Bar[], next: Bar): Sound {
  const [arpeggios, basses, beats, ticks, hisses, bursts] = [2, 3, 4, 5, 6, 7].map((i) => bars.map((bar) => bar[i]).join(""));
  const chords = bars.map(([chord]) => chord);
  const octaves = track((t) => t, ...[...bars, next].map(([, open], i) => [i * BAR, open] as const));
  const open = (t: number) => 2 ** octaves(t);
  const push = pushOf(beats);
  const end = bars.length * BAR;
  const s = music(end + TAIL);
  arpeggio(s, arpeggios, [...chords, next[0]], open, push);
  pad(s, bars.map((bar) => bar[9] ?? "x".repeat(16)).join(""), chords, open, push);
  line(s, bars.map((bar) => bar[8]));
  machine(s, chords, basses, beats, ticks, hisses, bursts);
  return s.room(1.1, 0.25).shape(breath(end));
}
/**
 * What goes on behind an effect: one bar of the music. It comes after any chord and before any other, so it only has D and A,
 * which fit them all. It has no beat, or people would hear that the beat jumps. At the start of a run, it rises from nothing.
 */
function bed(rises: boolean): Sound {
  const chord = { bass: 50, pad: [57, 62, 69], tones: [62, 69, 74, 81] };
  const open = glide(rises ? 0.2 : 1.7, 1.7, BAR);
  const s = music(BAR + TAIL);
  arpeggio(s, "0120130120130121", [chord, chord], open, () => 0);
  pad(s, "x", [chord], open, () => 0);
  const breathing = breath(BAR);
  return s.room(1.1, 0.25).shape((t) => breathing(t) * (rises ? Math.min(t / BAR, 1) ** 1.5 : 1));
}

/** A plug that goes in: it scrapes, snaps into place, and the current is on. */
function plug(s: Sound): void {
  s.add(0, 0.05, times(crack(1, 2600, 1.2, 0.006), 2.2));
  s.add(0, 0.3, times(thud(3, 1500, 0.03), 0.8));
  s.add(0.04, 0.1, times(crack(2, 850, 1.6, 0.014), 3.3));
  const current = drive(sum(times(clicks(100, 0, 3), 14), times(noise(4), 0.4)), 2);
  s.add(0.04, 0.2, times(filter("band", current, 1700, 0.8), (t) => 0.9 * hold(0.002, 0.03, 0.025)(t)));
}

/** A strong current: it lets a voice through in bursts, two for each of its turns. The higher `sharp`, the shorter they are. */
function current(voice: Voice, turns: Curve, sharp = 3): Voice {
  const turn = sine(turns);
  return times(voice, (t) => 0.12 + Math.abs(turn(t)) ** sharp);
}
/** A slab of stone as large as a house lands. */
function slab(s: Sound, start: number, gain: number): void {
  const parts = [[240, 0.16, 5], [370, 0.12, 4.5], [590, 0.07, 3.5], [1100, 0.03, 3]].map(([hz, decay, loud]) => times(crack(hz, hz, 2.5, decay), loud));
  s.add(start, 0.9, times(drive(sum(...parts), 2.5), gain));
}
/** Light runs through his hand: a dull blow, and a wave of current that gets brighter on its way. */
function throb(s: Sound, start: number): void {
  const push = hold(0.1, 0.03, 0.075);
  const wave = current(drive(filter("band", noise(9), 420, 0.9), 9), () => 55);
  s.add(start, 0.3, times(thud(8, 460, 0.045), 0.8));
  s.add(start, 0.6, times(filter("low", wave, (t) => 260 + 2300 * push(t), 1), (t) => 1.2 * push(t)));
}
/** A pearl comes out of the light: a chord of glass and breath that opens slowly and closes again, a push of deep water, and bubbles. */
function pearl(s: Sound, start: number, notes: number[], gain: number): void {
  const open = hold(0.24, 0.05, 0.2);
  for (const n of notes)
    for (const k of [1, 2, 3, 4]) {
      const hz = k * note(n);
      const tone = sum(times(sum(sine(0.997 * hz), sine(1.003 * hz)), 0.3), times(filter("band", noise(n + k), hz, 34), 14));
      // Each overtone flickers at its own pace, like light under water, and comes later and goes earlier than the one below it.
      const flicker = sine(2.6 + 1.7 * k);
      s.add(start, 1.2, times(tone, (t) => ((gain * open(t) ** ((k + 1) / 2)) / k) * (0.65 + 0.35 * flicker(t))));
    }
  s.add(start, 0.9, times(drive(sine(glide(147, 73.4, 0.3)), 2.5), (t) => 0.4 * gain * open(t) ** 2));
  for (let i = 0; i < 14; i++) {
    const [late, hz, loud] = [1, 2, 3].map((k) => hash(i, notes[0], k));
    bubble(s, start + 0.07 + 0.3 * late, 380 + 1100 * hz ** 2, 1.1 * gain * (0.3 + 0.7 * loud));
  }
}
/** A glint runs over a wet pearl: water that glitters, and no clean tones. */
function glint(s: Sound, start: number, seconds: number, gain: number): void {
  const pass = (t: number) => Math.sin(Math.PI * Math.min(t / seconds, 1)) ** 2;
  for (const [i, hz] of [1900, 2750, 3700, 5200].entries())
    s.add(start, seconds, times(filter("band", noise(70 + i), (t) => hz * (1 + 0.15 * pass(t)), 24), (t) => (20 * gain * pass(t)) / (1 + 0.4 * i)));
  s.add(start, seconds, times(filter("band", noise(80), (t) => 2200 + 3600 * pass(t), 1.5), (t) => 0.45 * gain * pass(t)));
}
/** The growl of something huge. Its cords clap slowly and unevenly, and each clap lets go a puff of breath. `mouth` is how far it is open. */
function growl(seconds: number, cords: Curve, mouth: Curve): Voice {
  const [clap, air] = [clicks(cords, 0.4, 11), noise(12)];
  let puff = 0;
  const breath = new Sound(seconds).add(0, seconds, (t) => {
    puff = puff * Math.exp(-260 / RATE) + clap(t);
    return (0.25 + puff) * air(t);
  });
  const throat = [240, 570, 900, 1230, 1560].map((hz, i) => times(filter("band", played(breath), hz, 6.5), 3 / (1 + 0.7 * i)));
  return filter("low", drive(sum(...throat), 3), mouth, 1.3);
}
/** A door of steel shuts on bones. Many low tones close together are a heavy plate; a few would be a bell. */
function slam(s: Sound, start: number, gain: number): void {
  const door = new Sound(1.2);
  for (let i = 0; i < 13; i++)
    door.add(0, 1, times(filter("band", noise(60 + i), 110 * 1.08 ** i * (0.94 + 0.12 * hash(i, 9)), 16), (t) => 2.2 * hit(0.001, 0.2)(t)));
  door.add(0, 1, times(thud(8, 700, 0.1), 0.5));
  for (let i = 0; i < 10; i++)
    door.add(0.12 * hash(i, 5) ** 1.4, 0.08, times(drive(crack(80 + i, 450 + 1900 * hash(i, 6), 3.5, 0.006), 4), 0.65 - 0.035 * i));
  s.add(start, 1.2, times(drive(played(door), 4.5), gain));
}

export const SOUNDS: Record<string, () => Sound> = {
  /** A shot and its echo, and the hammer that is cocked again. */
  "killer-revolver"() {
    const s = new Sound(1.3);
    blast(s, 0, 0.03, 0.2, 1);
    for (const [i, at] of [0.22, 0.27, 0.34].entries()) s.add(at, 0.05, times(crack(30 + i, 2600 + 500 * i, 4, 0.004), 0.35 + 0.15 * i));
    return s.room(0.9, 0.5);
  },
  /** A chain saw bites into glass. It revs up at once, against the load, screams, and is already on its way when it comes free. */
  "decoder-buzzsaw"() {
    const [s, motor] = [new Sound(0.95, 0.9), new Sound(0.95)];
    // In a run the bar is up to 0.1 s late with a sound. So the saw comes free at 0.25 s here, and not at 0.31 s as in the picture.
    const rev = track(smooth, [0, 100], [0.2, 262], [0.25, 257], [0.6, 180]);
    motor.add(0, 0.95, drive(engine(0.95, rev), 1.9));
    const body = filter("band", played(motor), 430, 0.8);
    const teeth = (seed: number, hz: number) => filter("band", noise(seed), (t) => hz * (0.7 + rev(t) / 310), 8);
    const chain = sum(times(teeth(2, 1770), 2.1), times(teeth(5, 3360), 1.3), times(filter("high", noise(3), 1350), 0.5));
    const cut = sum(
      times(sum(played(motor), times(body, 0.9)), hold(0.015, 0.24, 0.14)),
      times(drive(chain, 3), (t) => 0.75 * hold(0.03, 0.22, 0.18)(t)),
    );
    // The teeth catch on the ice and shake the saw, until the ice gives way.
    const shake = sine(30);
    s.add(0, 0.95, times(cut, (t) => 1 - 0.25 * (1 - shake(t)) * (1 - span(t, 0.12, 0.22))));
    s.add(0, 0.2, times(thud(8, 1000, 0.03), 0.5));
    s.add(0.01, 0.4, times(filter("band", sum(noise(6), times(dust(7, 1500), 7)), 4600, 0.8), (t) => 0.13 * hold(0.003, 0.18, 0.05)(t)));
    glass(s, 0.01, 0.36, 45, 0.35);
    return s.room(0.4, 0.15);
  },

  /** The propeller of a ship: a wet growl in fast waves, one for each blade. It bites, gets faster, and leaves in a rush of foam and bubbles. */
  "fracter-propeller"() {
    const [s, water] = [new Sound(1), new Sound(1)];
    const blades = track(smooth, [0, 22], [0.32, 42], [0.9, 18]);
    const mouth = track(smooth, [0, 620], [0.075, 330], [0.33, 620], [0.85, 260]);
    const level = track(smooth, [0, 0.1], [0.05, 0.4], [0.085, 1], [0.16, 1], [0.26, 0.7], [0.4, 0.7], [0.92, 0]);
    for (let t = 0, i = 0; t < 0.95; t += 1 / blades(t)) blade(water, t, 1 / blades(t), mouth(t), (i += 2));
    const motor = times(filter("band", clicks((t) => 2 * blades(t), 0.1, 4), mouth, 1.6), 24);
    s.add(0, 1, times(drive(sum(played(water), motor), 2), level));
    s.add(0.45, 0.55, times(filter("low", sum(noise(9), times(dust(10, 1900), 4)), glide(5000, 1200, 0.5)), (t) => 0.25 * hold(0.12, 0.05, 0.14)(t)));
    for (let i = 0; i < 12; i++) bubble(s, 0.4 + 0.038 * i + 0.03 * hash(i, 1), 350 + 900 * hash(i, 2) ** 1.5, 0.15 + 0.25 * hash(i, 3));
    return s.room(0.4, 0.18);
  },

  /** The ground shakes, the giant rises and slams into place, his ravens fly up, and his eyes light up. */
  "barrier-bran"() {
    const s = new Sound(1.9);
    quake(s, 0, 1.1, 1);
    s.add(0, 0.4, times(thud(3, 900, 0.08), 0.8));
    caw(s, 0.34, 311, 0.9);
    s.add(0.52, 0.4, times(thud(4, 700, 0.1), 0.9));
    s.add(0.67, 1, times(synth(note(38), 2600, 300, 0.7), (t) => 0.16 * hit(0.02, 0.28)(t)));
    caw(s, 0.86, 290, 1.1);
    return s.room(1.2, 0.35);
  },
  /** The current in him rises, and a giant hand slams down. Light throbs through it three times, and it is gone. */
  "barrier-bran-fire"() {
    const s = new Sound(1.95);
    const [slam, lift, home] = [0.224, 1.44, 1.74];
    s.add(0, 0.3, times(filter("band", current(noise(4), glide(30, 110, slam)), glide(420, 2400, slam), 1), (t) => (0.6 + 6 * t) * hold(0.004, slam - 0.024, 0.006)(t)));
    // First the heel of the hand, and then the fingers.
    slab(s, slam, 1.2);
    slab(s, slam + 0.055, 0.8);
    surge(s, slam, 95, 0.2, 0.9);
    strike(s, slam, 50, 1.4, 0.8);
    zap(s, slam, 0.22, 0.35);
    // Stones that it has knocked loose.
    for (let i = 0; i < 30; i++) s.add(slam + 0.06 + 0.6 * hash(i, 1) ** 1.6, 0.06, times(crack(i + 5, 350 + 1300 * hash(i, 2), 3, 0.014), 1.6 * hash(i, 3)));
    for (const at of [0.52, 0.84, 1.16]) throb(s, at);
    s.add(lift, 0.4, times(filter("band", current(noise(5), glide(60, 24, 0.3)), glide(1300, 300, 0.3), 0.9), (t) => 1.8 * hold(0.03, 0.03, 0.09)(t)));
    s.add(home, 0.2, times(thud(6, 420, 0.05), 0.5));
    return s.room(1.2, 0.35);
  },
  /** Many small legs, and two jaws that click. */
  "gate-attini"() {
    const s = new Sound(1.2);
    const whole = 0.45;
    for (let i = 0; i < 130; i++) {
      const at = 0.95 * hash(i, 1) ** 1.3;
      s.add(at, 0.03, times(crack(i + 1, 1800 + 3800 * hash(i, 2), 5, 0.003), (0.25 + 0.75 * hash(i, 3)) * (at < whole ? Math.min(at / 0.2 + 0.2, 1) : 0.4)));
    }
    const rasp = clicks(glide(70, 110, whole), 0.1, 2);
    s.add(0.05, 0.9, times(filter("band", times(rasp, 14), glide(2300, 3300, whole), 6), (t) => 0.5 * swell(whole - 0.05)(t) * (t % 0.21 < 0.13 ? 1 : 0.1)));
    for (const [i, at] of [whole, whole + 0.07].entries()) s.add(at, 0.1, times(crack(200 + i, 1300 + 500 * i, 3, 0.01), 1.6));
    return s.room(0.3, 0.25);
  },
  /** It lunges, and its mandibles snap shut. */
  "gate-attini-fire"() {
    const s = new Sound(1.2);
    s.add(0, 0.24, times(whoosh(1, 700, 5200, 0.2), 1.1));
    bite(s, 0.192, 1);
    zap(s, 0.2, 0.37, 0.7);
    return s.room(0.4, 0.25);
  },
  /** Three strokes of lightning, a bow that is drawn, and an arrow that lights up. */
  "sentry-archer"() {
    const s = new Sound(1.7);
    for (const [i, at] of [0, 0.1, 0.2].entries()) {
      zap(s, at, 0.13 + i * 0.06, 1);
      s.add(at, 0.2, times(crack(7 + i, 2600 - i * 500, 0.7, 0.016), 2.2));
    }
    s.add(0.02, 1.4, times(filter("low", drive(sum(noise(1), times(dust(2, 300), 6)), 1.5), glide(1500, 260, 1)), (t) => 0.9 * hold(0.01, 0.25, 0.3)(t)));
    const [draw, arrow, star] = [0.32, 0.55, 0.68];
    for (let i = 0; i < 16; i++) {
      const p = i / 16;
      s.add(arrow - (arrow - draw) * (1 - p) ** 1.6, 0.05, times(crack(50 + i, 900 + 900 * p + 500 * hash(i, 1), 9, 0.006), 0.5 + 0.8 * p));
    }
    s.add(arrow, 0.2, times(whoosh(4, 900, 6500, star - arrow), 1));
    zap(s, star, 0.16, 0.6);
    s.add(star, 0.9, times(filter("high", noise(3), glide(1200, 5200, 0.3)), (t) => 0.5 * hit(0.004, 0.16)(t)));
    return s.room(1, 0.35);
  },
  /** The string, the arrow in the air, a dry hit, and the shaft that quivers. Then a spark, and the bow creaks. */
  "sentry-archer-fire"() {
    const s = new Sound(1.15);
    const [there, spark, drawn] = [0.128, 0.5, 0.8];
    s.add(0, 0.2, times(drive(sum(saw(glide(300, 180, 0.05)), times(noise(1), 0.4)), 1.5), (t) => 0.4 * hit(0.001, 0.02)(t)));
    // The arrow falls in pitch, and is silent just before the hit.
    for (const [from, to, q, gain] of [[2800, 700, 2.5, 1.2], [1300, 340, 7, 1.6]])
      s.add(0.01, there, times(filter("band", noise(q), glide(from, to, there - 0.01), q), (t) => gain * hold(0.03, 0.045, 0.015)(t)));
    const wood = [[300, 3.5, 0.045, 4], [550, 3.5, 0.035, 3.5], [930, 3.5, 0.022, 2.5], [2400, 1.2, 0.004, 1.4]].map(([hz, q, decay, gain]) => times(crack(hz, hz, q, decay), gain));
    s.add(there, 0.3, drive(sum(...wood, times(thud(5, 1000, 0.022), 0.8)), 1.3));
    const shaft = sum(...[[820, 4.2], [1370, 3.4], [2350, 2.8]].map(([hz, gain]) => times(filter("band", noise(hz), hz, 25), gain)));
    const swing = sine(glide(34, 27, 0.3));
    s.add(there + 0.01, 0.45, times(shaft, (t) => (0.5 + 0.5 * swing(t)) * hit(0.004, 0.08)(t)));
    s.add(spark, 0.12, times(filter("high", sum(noise(9), times(dust(10, 900), 6)), 2600), (t) => 0.12 * hit(0.001, 0.02)(t)));
    for (let i = 0; i < 14; i++) s.add(drawn - (drawn - spark - 0.05) * (1 - i / 14) ** 1.5, 0.05, times(crack(50 + i, 900 + 60 * i + 400 * hash(i, 1), 9, 0.006), 0.45));
    return s.room(0.35, 0.2);
  },
  /** The runner plugs in, the world falls away, data rushes by, and it opens up: the net, dark and wide, in the first chord of the music. */
  "run-bravado"() {
    const s = new Sound(2);
    /** When the second wave of lights passes. */
    const pass = 0.74;
    s.add(pass - 0.03, 0.6, times(filter("band", noise(6), glide(6500, 500, 0.4), 1), (t) => 1.4 * hold(0.03, 0.01, 0.09)(t)));
    s.add(pass, 0.6, times(drive(times(sine(glide(300, 70, 0.16)), hit(0.004, 0.15)), 3), 0.7));
    s.add(pass, 1.3, times(filter("low", reed(Dm.bass), glide(1500, 400, 0.6), 1.4), (t) => 0.2 * hold(0.03, 0.5, 0.5)(t)));
    for (const n of Dm.pad) s.add(pass - 0.05, 1.4, times(synth(note(n), 300, 1100, 0.9), (t) => 0.1 * hold(0.7, 0.6, 0.2)(t)));
    for (const [i, at] of [1.33, 1.6, 1.73].entries()) s.add(at, 0.04, times(crack(60 + i, 3100 + 900 * i, 5, 0.004), 1.4));
    // Only the net is wide: what comes before it stays close and dry.
    s.room(1.8, 0.6);
    plug(s);
    const falls = 0.085;
    const fall = glide(4, 0.2, 0.5);
    const world = sum(...Dm.pad.flatMap((n) => [1, 1.009].map((k) => saw((t) => k * note(n) * fall(t)))));
    s.add(falls, 0.75, times(filter("low", world, glide(8000, 700, 0.5), 1.2), (t) => 0.17 * hold(0.02, 0.25, 0.12)(t)));
    const tunnel = filter("band", tube(noise(9), glide(2600, 110, 0.55), 0.93), glide(5200, 700, 0.55), 0.8);
    s.add(falls, 0.7, times(tunnel, (t) => 0.36 * hold(0.04, 0.3, 0.1)(t)));
    for (const [i, at] of [0.15, 0.29, 0.405, 0.495, 0.56, 0.605, 0.64].entries()) data(s, at, 0.13 - i * 0.008, 0.011, 3.5 + 0.6 * i, 0.35);
    return s;
  },
  /** A ray burns a hole into the server, and the pressure rushes out: hot gas in pulses that get weaker, over a rough current. */
  "breach-pinhole-threading"() {
    const s = new Sound(2);
    const [ray, hole] = [0.14, 0.26];
    s.add(0.03, 0.3, times(thud(1, 500, 0.05), 0.7));
    s.add(ray, 0.2, times(sine(glide(7600, 1500, hole - ray)), (t) => 0.5 * hold(0.004, 0.1, 0.02)(t)));
    s.add(ray, 0.2, times(whoosh(1, 6500, 1600, hole - ray), 1.3));
    s.add(hole, 0.1, times(crack(3, 3200, 0.8, 0.014), 3));
    s.add(hole, 0.7, times(thud(2, 1600, 0.12), 1.65));
    s.add(hole, 0.5, times(drive(times(sine(glide(320, 90, 0.12)), hit(0.001, 0.12)), 5), 1.2));
    /** From when to when each pulse rises and then falls, in seconds after the hit, and how strong it is. */
    const pulses = [[0.02, 0.07, 0.29, 0.66, 1], [0.65, 0.81, 0.9, 1.5, 0.6]];
    const pressure = (t: number) =>
      Math.max(...pulses.map(([from, full, falls, gone, k]) => k * smooth(span(t, from, full)) * smooth(span(t, gone, falls))));
    /** A part of the hiss. The more pressure there is, the higher it sounds. */
    const jet = (seed: number, low: number, high: number, q: number) =>
      filter("band", noise(seed), (t) => low + (high - low) * pressure(t), q);
    const gas = sum(jet(4, 1750, 4200, 1.2), times(jet(5, 840, 2100, 8), 1.2), times(jet(8, 350, 1150, 0.9), 0.4));
    s.add(hole, 1.74, times(gas, (t) => 1.25 * pressure(t)));
    const current = filter("band", clicks(glide(61, 49, 1.74), 0.12, 6), (t) => 380 + 900 * pressure(t), 2.5);
    s.add(hole, 1.74, times(drive(current, 28), (t) => 1.4 * (0.35 + pressure(t)) * hold(0.03, 1, 0.5)(t)));
    return s.room(0.9, 0.22);
  },
  /** The needle ticks up to CHEESE IT, the alarm goes, and the set is switched off. */
  "jackout-flip-switch"() {
    const s = new Sound(3.1);
    gauge(s, [0.064, 0.16, 0.256, 0.352, 0.416, 0.48, 0.544, 0.576, 0.608]);
    s.add(0.66, 0.2, times(whoosh(12, 700, 5200, 0.17), 0.9));
    const [alarm, off] = [0.8, 2.464];
    s.add(alarm, off - alarm, times(filter("low", sum(pulse(note(75), 0.5), pulse(note(80), 0.5)), 5000), (t) => 0.42 * (t % 0.17 < 0.1 ? 1 : 0.05)));
    switchOff(s, off);
    return s.room(0.3, 0.2);
  },
  /** The needle stops at THIS IS FINE, two calm chords say so, and the set is switched off. */
  "jackout-flip-switch-calm"() {
    const s = new Sound(3.1);
    gauge(s, [0.064, 0.192, 0.352]);
    s.add(0.6, 0.2, times(whoosh(12, 700, 3000, 0.14), 0.6));
    for (const [i, chord] of [[62, 69, 77], [58, 65, 74]].entries())
      for (const n of chord) s.add(0.76 + i * 0.32, 1.4, times(synth(note(n), 2600, 500, 0.4), (t) => 0.13 * hold(0.012, 0.12 + 0.5 * i, 0.16)(t)));
    switchOff(s, 2.464);
    return s.room(0.6, 0.3);
  },
  /** Data rushes in, faster and faster, and the current gets rough. Silence. Then the stone discharges, sparks run away, and it beats twice more. */
  "steal-hermes"() {
    const s = new Sound(3);
    const [collapse, hush, burst] = [1.056, 1.184, 1.344];
    /** The hum of a current: saws that are a little out of tune, without what the speaker cannot play. */
    const hum = (hz: (t: number) => number) => filter("high", sum(...[1, 1.007, 2.003].map((k) => saw((t) => k * hz(t)))), 190);
    /** The current jumps over. */
    const arc = (seed: number, hz: Curve) => current(noise(seed), hz, 6);

    for (const [i, [at, k]] of [[burst, 1], [burst + 0.4, 0.45], [burst + 0.925, 0.28]].entries()) {
      const falls = hold(0.001, 0.2 * k, 0.2);
      const crash = times(filter("band", noise(i + 1), glide(3500, 600, 0.3), 0.7), (t) => 5 * hold(0.0005, 0.05 * k, 0.1)(t));
      const boom = times(sine(glide(520, 120, 0.05)), (t) => 6 * hit(0.001, 0.08)(t));
      const arcs = times(filter("low", arc(i + 10, glide(150, 50, 0.5)), glide(9000, 1500, 0.6)), (t) => 4 * falls(t));
      const drone = times(filter("low", hum(glide(200, 100, 0.2)), glide(6000, 900, 0.6)), (t) => 0.8 * falls(t));
      s.add(at, 1.65, times(drive(sum(crash, boom, arcs, drone), 1), k));
      zap(s, at, 0.3 * k, 0.6 * k);
    }
    for (let i = 0; i < 45; i++) {
      const far = i / 45;
      s.add(burst + 0.1 + 0.95 * far ** 1.7, 0.04, times(crack(40 + i, 2400 + 4200 * hash(i, 1), 2.5, 0.004), 3 * (1 - far) * (0.3 + 0.7 * hash(i, 2))));
    }
    s.room(1.4, 0.4);

    // After the room, or its echoes would fill the silence.
    const near = (t: number) => Math.min(t / hush, 1) ** 2;
    const stop = (t: number) => (t < hush ? 1 : Math.exp((hush - t) / 0.006));
    const load = (t: number) => 100 * 2 ** near(t);
    const rising = sum(times(hum(load), (t) => 1.2 + 2 * near(t)), times(arc(4, load), (t) => 5 * near(t)));
    s.add(0, 1.6, times(filter("low", drive(rising, 1), (t) => 900 * 2 ** (3 * near(t)), 1.2), (t) => (0.2 + 0.28 * near(t)) * stop(t)));
    s.add(0, 1.6, times(filter("band", clicks((t) => 12 * 2 ** ((4.2 * t) / hush), 0.7, 5), 3400, 1.2), (t) => 4 * stop(t)));
    for (let i = 0; i < 10; i++) {
      const [at, travel] = [0.3 + (collapse - 0.3) * (1 - (1 - i / 9) ** 2), 0.32 - 0.02 * i];
      s.add(at - Math.min(travel, at), 0.5, times(whoosh(30 + i, 900, 5200, Math.min(travel, at) / 0.8), 0.5));
      s.add(at, 0.06, times(crack(20 + i, 1300 + 200 * i, 2, 0.008), 0.65));
    }
    s.add(collapse, 0.5, times(whoosh(9, 500, 7000, (hush - collapse) / 0.8), (t) => 1.1 * stop(t + collapse)));
    return s;
  },
  /** The sight locks on. Four missiles leave, and hit, the last one with all it has. A horn: the corp has scored. */
  "score-orbital-superiority"() {
    const s = new Sound(3.5);
    s.add(0, 0.5, times(filter("band", noise(1), glide(1900, 420, 0.3), 2), (t) => 1.6 * hold(0.012, 0.06, 0.09)(t)));
    for (const [at, seconds] of [[0.128, 0.03], [0.224, 0.03], [0.32, 0.03], [0.416, 0.07]])
      s.add(at, seconds + 0.03, times(drive(sum(pulse(1244, 0.3), pulse(1318, 0.3)), 0.8), (t) => 0.3 * hold(0.002, seconds, 0.006)(t)));
    launch(s, 0.512, 10, 1, 0.95);
    launch(s, 0.736, 20, 1.3, 0.95);
    launch(s, 0.928, 30, 0.9, 1);
    launch(s, 1.248, 40, 0.65, 1.2);
    strike(s, 1.504, 50, 0.8, 0.9);
    strike(s, 1.664, 60, 1, 0.9);
    strike(s, 1.888, 70, 1.1, 1);
    const last = 2.4;
    s.add(1.95, last - 1.97, times(filter("band", noise(85), glide(3000, 1000, 0.42), 6), (t) => 5 * swell(0.42)(t)));
    strike(s, last, 80, 2.6, 1.7);
    blast(s, last, 0.1, 0.45, 0.6);
    quake(s, last, 1.05, 2.6);
    horn(s, last + 0.1, 38, 0.75, 0.55);
    launch(s, 2.88, 90, 1.1, 0.45);
    return s.room(1.4, 0.3);
  },
  /** A dive through eight layers, under more and more water. A touch, everything is sucked away, and in the hush of the deep two pearls glow. */
  "moment-deep-dive"() {
    const s = new Sound(4.15);
    const [reached, touch, dark, back] = [1.87, 2.112, 2.43, 3.82];
    /** When the diver goes through each layer, as in the clip. */
    const layer = (i: number) => 0.35 + (0.3 * (1 - 0.82 ** i)) / (1 - 0.82);
    s.add(0, 0.4, times(thud(1, 900, 0.06), 0.9));
    s.add(0, 0.7, times(filter("band", times(dust(2, 300), 7), 1300, 1.5), hold(0.03, 0.12, 0.12)));
    /** The water that rushes by falls at first, and rises as the dive gets faster, until it stops at once. */
    const pitch = (t: number) => (t < 0.7 ? glide(3000, 320, 0.7)(t) : glide(320, 5600, reached - 0.7)(t - 0.7));
    const rush = (t: number) => (0.5 * Math.exp(-t / 0.2) + 0.1 + 0.9 * (t / reached) ** 2.5) * Math.min(Math.max((reached - t) / 0.012, 0), 1);
    s.add(0, reached * 1.4, times(filter("band", noise(3), pitch, 1.1), (t) => 1.7 * rush(t)));
    s.add(0, reached * 1.4, times(filter("band", noise(4), (t) => 0.31 * pitch(t), 7), (t) => 4 * rush(t)));
    for (let i = 0; i < 8; i++) surge(s, layer(i), 200 - 12 * i, 0.12 - 0.008 * i, 0.8 + 0.05 * i);
    s.room(1, 0.3);

    // After the room, or its echoes would fill the silence.
    surge(s, touch, 100, 0.1, 1.2);
    s.add(touch, 0.3, times(thud(5, 1100, 0.07), 0.9));
    const drain = dark - touch;
    s.add(touch, drain * 1.4, times(filter("band", noise(9), glide(5200, 520, drain), 1.4), (t) => 2.4 * (1 + (2 * t) / drain) * swell(drain)(t)));
    s.add(touch, drain * 1.4, times(filter("band", noise(10), glide(1700, 230, drain), 7), (t) => 7 * swell(drain)(t)));

    // The second pearl is lower than the first, so that it does not sound like a prize. Two low notes rub against each other.
    const deep = new Sound(4.15);
    const pressure = filter("low", drive(sum(sine(73.4), times(sine(77), 0.7)), 2.5), 600);
    deep.add(dark, 1.5, times(pressure, (t) => 0.4 * hold(0.3, 0.7, 0.2)(t)));
    pearl(deep, 2.48, [69, 76], 0.4);
    pearl(deep, 2.67, [65, 72], 0.4);
    glint(deep, 2.95, 0.3, 0.14);
    glint(deep, 3.21, 0.3, 0.13);
    s.add(0, 4.15, played(deep.room(2, 0.8)));
    s.add(back, 0.33, times(filter("band", noise(12), arch(420, 1100, 500, 0.14, 0.17), 1.2), (t) => 0.3 * Math.sin((Math.PI * t) / 0.33) ** 2));
    return s;
  },
  /** A stone hits the board, the others rattle, silence. Then a dark blow, current that runs over the board, and the stones turn. */
  "moment-myoshu"() {
    const s = new Sound(3.1);
    const [stone, wave, edges] = [0.16, 0.928, 1.54];
    s.add(0, 0.2, times(whoosh(1, 500, 1800, 0.17), 0.4));
    clack(s, stone, 1.6);
    for (let i = 0; i < 14; i++) s.add(stone + 0.04 + 0.22 * hash(i, 1), 0.03, times(crack(60 + i, 1500 + 2200 * hash(i, 2), 5, 0.004), 0.5 * (1 - 0.6 * hash(i, 3))));

    surge(s, wave, 92, 0.34, 1.2);
    s.add(wave, 0.6, times(thud(4, 1100, 0.12), 1.2));
    // A gong that is low and dirty: noise that rings, and no clean tones.
    for (const [i, hz] of [196, 283, 431, 640, 905].entries()) s.add(wave, 2.4, times(filter("band", noise(20 + i), hz, 26), (t) => (8 * hit(0.005, 1 - 0.12 * i)(t)) / (1 + 0.3 * i)));
    const run = edges - wave;
    const current = drive(sum(saw(123), saw(124.7), times(noise(8), 0.8), times(dust(9, 1500), 6)), 1.6);
    const jump = (t: number) => 0.45 + 0.55 * hash(Math.floor(t * (30 + 60 * Math.min(t / run, 1))), 2);
    const grow = (t: number) => (t < run ? 0.15 + 0.85 * (t / run) ** 1.5 : Math.exp((run - t) / 0.16));
    s.add(wave, run * 2.4, times(filter("band", current, glide(500, 6500, run), 1.6), (t) => 4.2 * jump(t) * grow(t)));
    for (const [i, at] of [1.088, 1.184, 1.312, 1.44, 1.568].entries())
      for (let k = 0; k < 3; k++) clack(s, at + 0.014 * k * (1 + hash(i, k)), 1.4 - 0.3 * k);
    s.add(edges, 1.8, times(filter("low", sum(noise(6), noise(7)), glide(8000, 400, 1.3)), (t) => 0.8 * hit(0.02, 0.5)(t)));
    return s.room(1.2, 0.3);
  },
  /** Something huge growls and bites twice. It draws its breath, waits, and shuts like a door of steel. In the dark it growls on. */
  "moment-byte"() {
    const [lunge, hush, last] = [1.34, 1.8, 1.98];
    const hunt = new Sound(2.7);
    // Seven notes start as one, and spread until they rub against each other.
    const near = (t: number) => Math.min(t / hush, 1);
    const strings = [-0.5, -0.22, 0, 0.17, 0.4, 0.62, 0.85].map((k) => saw((t) => 147 * 2 ** (k * near(t))));
    hunt.add(0, 2.7, times(filter("low", sum(...strings), glide(500, 1150, hush), 0.9), (t) => 0.1 * (0.25 + 0.75 * near(t) ** 2)));
    // Each growl is lower and rougher than the one before it, and the last one stutters like a bad signal.
    hunt.add(0, 1, times(growl(1, glide(95, 70, 0.7), arch(900, 2200, 800, 0.24, 0.4)), (t) => 0.38 * hold(0.08, 0.36, 0.08)(t)));
    hunt.add(0.84, 0.7, times(growl(0.7, glide(72, 50, 0.4), arch(700, 2000, 800, 0.14, 0.24)), (t) => 0.48 * hold(0.1, 0.16, 0.06)(t)));
    const stutter = (t: number) => 0.4 + 0.6 * hash(Math.floor(t * 60), 2);
    const roar = growl(1.1, glide(56, 28, 0.5), glide(600, 4000, hush - lunge));
    hunt.add(lunge, 1.1, times(roar, (t) => 1.25 * (0.1 + swell(hush - lunge)(t)) * stutter(t)));
    const breath = filter("band", sum(noise(2), times(dust(3, 700), 5)), glide(450, 3200, hush - lunge), 1.3);
    hunt.add(lunge, 0.7, times(breath, (t) => 0.7 * swell(hush - lunge)(t)));
    zap(hunt, 0, 0.2, 0.55);
    for (const [i, at] of [0.7, 1.24].entries()) {
      hunt.add(at - 0.16, 0.05, times(drive(crack(70 + i, 1900, 3, 0.006), 3), 0.5));
      bite(hunt, at, 0.85 + 0.1 * i);
      hunt.add(at, 0.4, times(thud(8 + i, 620, 0.06), 0.8 + 0.1 * i));
      zap(hunt, at + 0.02, 0.16, 0.35);
    }
    hunt.room(0.7, 0.18);

    const s = new Sound(3.5);
    slam(s, last, 1.15);
    bite(s, last, 0.5);
    s.room(1.6, 0.3);
    zap(s, last + 0.03, 0.2, 0.3);
    s.add(0, 2.7, times(played(hunt), (t) => (t < hush ? 1 : Math.exp((hush - t) / 0.005))));
    s.add(2.36, 1.14, times(growl(1.3, glide(42, 19, 1), arch(500, 1050, 380, 0.35, 0.6)), (t) => 0.62 * hold(0.28, 0.2, 0.22)(t)));
    return s;
  },
};

/** The run goes on. The app plays the parts one after the other, round and round. */
for (const [i, bars] of PARTS.entries()) SOUNDS[`music-synthwave-${i + 1}`] = () => part(bars, PARTS[(i + 1) % PARTS.length][0]);
/** The bar plays one sound at a time, so each sound of a run also comes with the music behind it. */
const OF_A_RUN = /^(run|breach|barrier|sentry|gate|fracter|killer|decoder)-/;
for (const [name, make] of Object.entries(SOUNDS))
  if (OF_A_RUN.test(name)) SOUNDS[`${name}-music`] = () => make().over(bed(name.startsWith("run-")));
