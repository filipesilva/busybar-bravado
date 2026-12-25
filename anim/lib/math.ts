export const TAU = Math.PI * 2;

export const clamp = (v: number, low = 0, high = 1) => Math.min(Math.max(v, low), high);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** How far `v` is from `from` to `to`, kept from 0 to 1. Gives a part of a clip its own time. */
export const span = (v: number, from: number, to: number) => clamp((v - from) / (to - from));

/** Slow at both ends. */
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const easeIn = (t: number) => clamp(t) ** 3;
export const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;
/** Goes past the end and comes back, for things that slam into place. */
export const overshoot = (t: number) => 1 + 2.7 * (clamp(t) - 1) ** 3 + 1.7 * (clamp(t) - 1) ** 2;
/** 1 at time 0, then fades to nothing over about `length`. 0 before. */
export const flash = (t: number, length: number) => (t < 0 ? 0 : Math.exp((-3 * t) / length));
/** From 0 to 1 and back, `cycles` times as p goes from 0 to 1. Whole cycles make a loop. */
export const wave = (p: number, cycles = 1, phase = 0) => 0.5 - 0.5 * Math.cos(TAU * (p * cycles + phase));
/** A soft hill: 1 at `at`, about a third at `width` from it. */
export const bump = (v: number, at: number, width: number) => Math.exp(-(((v - at) / width) ** 2));
/** The part after the point, for negative numbers too. */
export const fract = (v: number) => v - Math.floor(v);
/** From 0 to just under `length`, round and round, for negative numbers too. */
export const wrap = (v: number, length: number) => ((v % length) + length) % length;

/** A value that goes from key to key with an easing. It holds before the first key and after the last. */
export function track(ease: (t: number) => number, ...keys: (readonly [at: number, value: number])[]): (t: number) => number {
  return (t) => {
    const next = keys.findIndex(([at]) => at > t);
    if (next <= 0) return keys.at(next)![1];
    const [[t0, v0], [t1, v1]] = [keys[next - 1], keys[next]];
    return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
  };
}

/** A number from 0 to 1 that is always the same for the same arguments, and looks random. */
export function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Smooth random hills from 0 to 1, about one unit wide. */
export function noise(x: number, y = 0, z = 0): number {
  const [x0, y0, z0] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(x - x0), smooth(y - y0), smooth(z - z0)];
  const plane = (k: number) =>
    lerp(
      lerp(hash(x0, y0, k), hash(x0 + 1, y0, k), u),
      lerp(hash(x0, y0 + 1, k), hash(x0 + 1, y0 + 1, k), u),
      v,
    );
  return lerp(plane(z0), plane(z0 + 1), w);
}

/** Like `noise(x, y)`, changing with p, and the same at p = 0 and p = 1. `speed` is how much it changes. */
export const loopNoise = (x: number, y: number, p: number, speed = 1) =>
  lerp(noise(x, y, p * speed * 4), noise(x, y, (p - 1) * speed * 4), smooth(p));
