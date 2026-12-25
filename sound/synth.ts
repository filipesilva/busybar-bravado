export const RATE = 44100;

/**
 * Gives the sample at a time in seconds from its start. Called for each sample in turn, so it can keep a state.
 * So make one for each place: one `sine(220)` in two places of a `sum` sounds like 440.
 */
export type Voice = (t: number) => number;
/** A value that may change with time. */
type Param = number | ((t: number) => number);
const at = (p: Param, t: number) => (typeof p === "number" ? p : p(t));

/** The pitch of a MIDI note: 69 is the A of 440 Hz. */
export const note = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** Goes from `a` to `b` in `s` seconds, by equal ratios: how a pitch moves. */
export const glide = (a: number, b: number, s: number) => (t: number) => a * (b / a) ** Math.min(t / s, 1);
/** Goes through a row of MIDI notes, each of them `each` seconds long, and slides into the next one. It stays on the last one. */
export const melody = (notes: number[], each: number, slide: number) => (t: number) => {
  const i = Math.min(Math.floor(t / each), notes.length - 1);
  const from = notes[Math.max(i - 1, 0)];
  return note(from + (notes[i] - from) * Math.min((t - i * each) / slide, 1));
};
/** Rises in `attack` seconds, and then falls to a third every `decay` seconds. */
export const hit = (attack: number, decay: number) => (t: number) => Math.min(t / attack, 1) * Math.exp(-Math.max(t - attack, 0) / decay);
/** Swells until `s` seconds, and is gone soon after. */
export const swell = (s: number) => (t: number) => (t < s ? (t / s) ** 2 : Math.exp((s - t) / 0.03));
/** Rises in `up` seconds, stays for `hold`, and then falls to a third every `down` seconds. */
export const hold = (up: number, hold: number, down: number) => (t: number) => Math.min(t / up, 1) * Math.exp(-Math.max(t - up - hold, 0) / down);

export function sine(hz: Param): Voice {
  let phase = 0;
  return (t) => Math.sin(2 * Math.PI * (phase += at(hz, t) / RATE));
}

/** A saw wave. Its corners are rounded, or high notes would whistle. */
export function saw(hz: Param): Voice {
  let phase = 0;
  return (t) => {
    const step = at(hz, t) / RATE;
    phase = (phase + step) % 1;
    const corner = phase < step ? phase / step - 1 : phase > 1 - step ? (phase - 1) / step + 1 : 0;
    return 2 * phase - 1 - (phase < step ? -1 : 1) * corner ** 2;
  };
}
/** Saws that are a little out of tune: each of them plays the pitch times its own number. */
export const saws = (hz: Param, ...parts: number[]): Voice => sum(...parts.map((k) => saw((t) => k * at(hz, t))));
export function pulse(hz: number, duty = 0.5): Voice {
  const [a, b] = [saw(hz), saw(hz)];
  for (let i = 0; i < (duty * RATE) / hz; i++) b(0);
  return (t) => a(t) - b(t);
}

/** White noise, the same for the same seed. */
export function noise(seed = 1): Voice {
  let x = seed * 2654435761;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) | 0;
    return x / 2147483648;
  };
}

/** Clicks at random moments, about `rate` in a second: sparks, drops, sand. */
export function dust(seed: number, rate: number): Voice {
  const chance = noise(seed);
  return () => {
    const v = chance(0);
    return Math.abs(v) < rate / RATE ? Math.sign(v) : 0;
  };
}

/** Clicks in a row, like vocal cords or a motor. With `jitter` they are uneven, which sounds rough. */
export function clicks(hz: Param, jitter: number, seed: number): Voice {
  const chance = noise(seed);
  let [phase, step] = [0, 1];
  return (t) => {
    phase += (at(hz, t) * step) / RATE;
    if (phase < 1) return 0;
    [phase, step] = [phase - 1, 1 + jitter * chance(0)];
    return 1;
  };
}

/** Lets a part of the sound through: below, around or above a pitch. The higher `q`, the more that pitch rings. */
export function filter(kind: "low" | "band" | "high", voice: Voice, hz: Param, q = 0.7): Voice {
  let [low, band] = [0, 0];
  return (t) => {
    const g = Math.tan((Math.PI * Math.min(at(hz, t), 15000)) / RATE);
    const v = (voice(t) - low - band * (g + 1 / q)) / (1 + g * (g + 1 / q));
    band += g * v;
    const mid = band;
    low += g * mid;
    band += g * v;
    const out = low;
    low += g * mid;
    return kind === "low" ? out : kind === "band" ? mid / q : v;
  };
}

/** A tube: what goes in comes back again and again, so that it rings at its pitch. */
export function tube(voice: Voice, hz: Param, keep: number): Voice {
  const line = new Float64Array(2048);
  let i = 0;
  return (t) => {
    const from = Math.max(i - RATE / at(hz, t), 0);
    const [a, b] = [line[Math.floor(from) % line.length], line[Math.ceil(from) % line.length]];
    return (line[i++ % line.length] = voice(t) + keep * (a + (b - a) * (from % 1)));
  };
}

export const times = (voice: Voice, k: Param): Voice => (t) => voice(t) * at(k, t);
export const sum = (...voices: Voice[]): Voice => (t) => voices.reduce((s, v) => s + v(t), 0);
/** Pushes a voice into its limits. It gets overtones, so that the small speaker of the bar can play low notes. */
export const drive = (voice: Voice, k: number): Voice => (t) => Math.tanh(voice(t) * k);

/** Leaves what is between -1 and 1 as it is. What is louder gets rounded off, and never reaches the limit of 16 bits. */
const rounded = (v: number) => (Math.abs(v) < 1 ? v : Math.sign(v) * (1 + 0.05 * Math.tanh((Math.abs(v) - 1) / 0.05)));

export class Sound {
  readonly samples: Float64Array;
  readonly level: number;
  readonly top?: number;
  private behind?: Sound;
  /** How many samples the fade at the end takes. Without a short one at both ends, it clicks. */
  private fadeOut = 900;
  /**
   * @param level - How loud its loudest place gets: 1 is as loud as the bar can play.
   * @param top - What counts as the loudest place, for sounds that have to match each other. Without it, the sound is measured.
   */
  constructor(seconds: number, level = 1, top?: number) {
    this.samples = new Float64Array(Math.round(seconds * RATE));
    this.level = level;
    this.top = top;
  }

  /** Adds a voice that starts at `start`, and fades out in the last quarter of `seconds`. */
  add(start: number, seconds: number, voice: Voice): this {
    const from = Math.round(start * RATE);
    const count = Math.min(Math.round(seconds * RATE), this.samples.length - from);
    for (let i = 0; i < count; i++) this.samples[from + i] += voice(i / RATE) * Math.min((4 * (count - i)) / count, 1);
    return this;
  }

  /** Adds a voice that sounds from the start to the end. */
  fill(voice: Voice): this {
    this.samples.forEach((_, i) => (this.samples[i] += voice(i / RATE)));
    return this;
  }

  /** Repeats what is there every `late` seconds, each time weaker and duller. */
  echo(late: number, keep: number): this {
    const delay = Math.round(late * RATE);
    let dull = 0;
    for (let i = delay; i < this.samples.length; i++) {
      dull += 0.35 * (this.samples[i - delay] - dull);
      this.samples[i] += keep * dull;
    }
    return this;
  }

  /** The walls around it: many echoes that get weaker. */
  room(seconds: number, mix: number): this {
    const wet = new Float64Array(this.samples.length);
    for (const delay of [1557, 1617, 1491, 1422, 1277, 1356]) {
      const line = new Float64Array(delay);
      const keep = 0.001 ** (delay / RATE / seconds);
      let dull = 0;
      this.samples.forEach((s, i) => {
        const out = line[i % delay];
        dull = out * 0.7 + dull * 0.3;
        line[i % delay] = s + dull * keep;
        wet[i] += out / 6;
      });
    }
    wet.forEach((w, i) => (this.samples[i] += w * mix));
    return this;
  }

  /** Makes all of it louder or softer. */
  shape(k: (t: number) => number): this {
    this.samples.forEach((s, i) => (this.samples[i] = s * k(i / RATE)));
    return this;
  }

  /** What is between two moments, as a sound of its own. It goes on in the next file, so its fade must not be heard. */
  cut(from: number, to: number): Sound {
    const out = new Sound(to - from, this.level, this.top);
    const start = Math.round(from * RATE);
    out.samples.set(this.samples.subarray(start, start + out.samples.length));
    out.fadeOut = 60;
    return out;
  }

  /** Lets another sound go on behind this one, and is cut where the other ends. The louder this one is, the more the other gives way. */
  over(behind: Sound): this {
    this.behind = behind;
    return this;
  }

  /** The samples, from -1 to 1. What the speaker of the bar cannot play is cut, and the rest is as loud as its level says. */
  private finished(): Float64Array {
    const clean = filter("high", (t) => this.samples[Math.round(t * RATE)], 160);
    const out = this.samples.map((_, i) => clean(i / RATE));
    const top = this.top ?? out.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    const fade = (i: number) => Math.min(i / 60, (out.length - 1 - i) / this.fadeOut, 1);
    return out.map((s, i) => ((this.level * Math.tanh((1.6 * s) / top)) / Math.tanh(1.6)) * fade(i));
  }

  /** As the bar plays it: 16 bits, one channel. The last four bits are zero, which nobody hears, and it makes the package a quarter smaller. */
  bytes(): Uint8Array {
    const [front, back] = [this.finished(), this.behind?.finished() ?? []];
    let loud = 0;
    const out = Int16Array.from({ length: back.length || front.length }, (_, i) => {
      const s = front[i] ?? 0;
      loud = Math.max(Math.abs(s), loud * Math.exp(-1 / (0.2 * RATE)));
      return 16 * Math.round((31000 / 16) * rounded(s + (1 - 0.7 * loud) * (back[i] ?? 0)));
    });
    return new Uint8Array(out.buffer);
  }
}
