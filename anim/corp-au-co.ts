// AU Co., The Gold Standard in Clones: a golden building like an egg, set with pink windows, in a violet city at night.
// A light goes around it. When it is behind, the windows beat like a heart, and two of them look at you.
import { type Canvas, H, W, WHITE, circle, dim, hex, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeOut, flash, fract, hash, lerp, overshoot, smooth, span, wave, wrap } from "./lib/math.ts";
import { FRAME, type Scene, framesIn, part } from "./lib/scene.ts";

const LOOP_S = 8;
const INTRO_S = 0.7;
const LOOP = framesIn(LOOP_S) * FRAME;
/** How many times the light goes around the egg in a loop. */
const TURNS = 2;

const GOLD = ramp("#0C0006", "#6A1C08", "#E08200", "#FFB414", "#FFDC5A", "#FFFFFF");
const IVORY = hex("#FFE2B0");
const PINK = hex("#FF1080");
const VIOLET = hex("#4A1CE0");
const NEON = hex("#D070FF");
const LAMPS = ["#B090FF", "#B090FF", "#FF7AE0"].map(hex);
const FLARE = hex("#FFC860");
const CYAN = hex("#18C8FF");
const RED = hex("#FF1408");
const SKY = ramp("#000000", "#0A0430", "#2A0C90");

/** The egg: its middle, its top, its height, its widest half, and how far down that is. */
const EGG = { x: 28.5, top: 1, high: 16.4, half: 8.5, low: 0.58 };
/** The white gallery around the egg starts at this row. */
const GALLERY = 10;
/** The pink windows, from the middle of the egg: two above, three below. */
const WINDOWS = [[-3, 3], [3, 3], [-6, 7], [0, 7], [6, 7]] as const;

/** Where the light is: 0 is in front, a quarter turn is on the right. It is slower in front. */
function sunAt(t: number): number {
  const turn = TAU * ((TURNS * t) / LOOP - 0.12);
  return turn - 0.35 * Math.sin(turn);
}

/** How far the egg goes to each side at a height. */
function halfAt(y: number): number {
  const v = (y - EGG.top) / EGG.high;
  if (v < 0 || v > 1) return 0;
  const [from, bend] = v < EGG.low ? [EGG.low, 1.75] : [1 - EGG.low, 2.2];
  return EGG.half * Math.sqrt(1 - (Math.abs(v - EGG.low) / from) ** bend);
}

/** How much light a point of something round gets. `u` goes from -1 at its left edge to 1. */
const facing = (u: number, sun: number) => Math.max(Math.cos(Math.asin(clamp(u, -1, 1)) - sun), 0);

/** The net of the egg: thin lines between the windows. */
function onNet(dx: number, y: number): boolean {
  const [p, q] = [dx / 6 + (y - 7) / 8, dx / 6 - (y - 7) / 8];
  return Math.min(Math.abs(fract(p) - 0.5), Math.abs(fract(q) - 0.5)) < 0.07;
}

/** The gold. The city puts violet on its dark side, and its whole edge glows when the light is behind it. */
function shell(c: Canvas, sun: number): void {
  const behind = clamp(0.2 - Math.cos(sun));
  c.fine(4, (x, y) => {
    const [dx, half] = [x - EGG.x, halfAt(y)];
    if (Math.abs(dx) > half) return null;
    const near = facing(dx / half, sun);
    const edge = clamp((Math.abs(dx) / half - 0.75) * 5);
    const round = 1 - 0.7 * Math.abs(y / H - 0.4);
    const net = onNet(Math.floor(x) + 0.5 - EGG.x, Math.floor(y)) ? 0.6 : 1;
    const shine = 0.45 * near ** 16 * bump(y, 7, 5);
    const gold = GOLD(net * (0.36 + 0.2 * near * round + shine) + 0.62 * behind * edge);
    return mix(gold, dim(VIOLET, 0.8), 0.7 * edge * clamp(1 - 6 * near) * (1 - behind));
  });
}

/** When the light comes out from behind the egg, and when it goes, it flares at the edge. */
function flare(c: Canvas, sun: number): void {
  const k = bump(Math.cos(sun), 0, 0.3);
  const [x, y] = [EGG.x + Math.sign(Math.sin(sun)) * EGG.half, 7];
  c.glow(circle(x, y + 0.5, 1.2 * k), FLARE, 1.4 * k, 1.3);
  for (let r = -12; r <= 12; r++) c.light(x + r, y, FLARE, 1.5 * k * clamp(1 - Math.abs(r) / (12 * k + 0.5)) ** 2);
}

/** When all the windows beat like a heart. */
const HEART = [1.7, 2.65];
const beat = (t: number) => flash(t, 0.4) + 0.8 * flash(t - 0.24, 0.5);
/** The windows light up in a circle, two times. Then the upper two stay on, and blink. */
const CIRCLE = { from: 5.3, step: 0.12, order: [0, 1, 4, 3, 2] };
const EYES = { from: 6.45, to: 7.4, blink: 6.95 };

/** How bright a window is, by its number. */
function glow(i: number, t: number, sun: number): number {
  const shine = 0.7 * facing(WINDOWS[i][0] / EGG.half, sun) ** 6;
  const heart = HEART.reduce((sum, at) => sum + beat(t - at), 0);
  const chase = [0, 5].reduce((sum, round) => sum + flash(t - CIRCLE.from - CIRCLE.step * (round + CIRCLE.order.indexOf(i)), 0.4), 0);
  const watched = smooth(span(t, CIRCLE.from, CIRCLE.from + 0.2)) * (1 - smooth(span(t, EYES.to, EYES.to + 0.3)));
  const eyes = i < 2 && t > EYES.from && t < EYES.to && Math.abs(t - EYES.blink) > 0.06 ? 0.9 : 0;
  return lerp(0.4, 0.02, watched) + shine + heart + chase + eyes;
}

/** Each window is a diamond that lights the gold around it. */
function windows(c: Canvas, lit: (i: number) => number): void {
  WINDOWS.forEach(([dx, y], i) => {
    const [x, k] = [EGG.x + dx, lit(i)];
    for (let v = -2; v <= 2; v++)
      for (let u = -2; u <= 2; u++) {
        const far = Math.abs(u) + Math.abs(v);
        if (far === 0) c.paint(x, y, mix(dim(PINK, 0.1), [1.4, 0.7, 1.1], clamp(k)));
        else if (far === 1) c.paint(x + u, y + v, dim(PINK, clamp(0.08 + 1.1 * k)));
        else if (far === 2 && Math.abs(dx + u) < halfAt(y + v + 0.5)) c.light(x + u, y + v, PINK, 0.14 * clamp(k));
      }
  });
}

/** The golden knob, and all that is white: the collar under it, the gallery, and its legs. White has violet shadows. */
function stonework(c: Canvas, sun: number): void {
  const stone = (u: number, k: number) => mix(dim(VIOLET, 0.3), dim(IVORY, 0.85), Math.max(facing(u, sun) ** 1.2, 0.35) * k);
  for (let x = -1; x <= 1; x++) c.paint(EGG.x + x, 0, GOLD(0.35 + 0.5 * facing(x / 2, sun)));
  for (let x = -2; x <= 2; x++) c.paint(EGG.x + x, 1, stone(x / 3, 1));
  for (let x = Math.floor(EGG.x - EGG.half) - 1; x <= EGG.x + EGG.half + 1; x++) {
    const u = (x + 0.5 - EGG.x) / (EGG.half + 1.5);
    c.paint(x, GALLERY, stone(u, 1));
    c.paint(x, GALLERY + 1, x % 2 ? stone(u, 0.6) : GOLD(0.08));
  }
  for (const side of [-1, 1])
    for (let y = GALLERY + 2; y < H; y++) c.paint(EGG.x + side * (9.4 + 0.35 * (y - GALLERY - 2) ** 1.4), y, stone(side * 0.8, 0.8));
}

/** Each tower: its left edge, how wide it is, its roof, and what is on it. */
const TOWERS = [
  { left: 0, wide: 5, roof: 7 },
  { left: 6, wide: 5, roof: 3, neon: true },
  { left: 12, wide: 5, roof: 8 },
  { left: 41, wide: 4, roof: 6 },
  { left: 60, wide: 5, roof: 6, mast: true },
  { left: 66, wide: 6, roof: 2 },
];

/** The towers. `up` is how far the one at x has come out of the ground. */
function city(c: Canvas, p: number, up: (x: number) => number): void {
  c.shade((_x, y) => dim(SKY((y / H) ** 1.6), 0.8));
  TOWERS.forEach(({ left, wide, roof, neon, mast }, i) => {
    const top = Math.round(lerp(H + 4, roof, up(left + wide / 2)));
    for (let y = top; y < H; y++)
      for (let x = left; x < left + wide; x++) {
        const [col, floor] = [x - left, y - top];
        c.paint(x, y, dim(VIOLET, col === 0 || floor === 0 ? 0.62 : 0.13));
        if (col === 0 || col % 2 || floor === 0 || floor % 2) continue;
        const id = hash(i + 3, col, floor);
        const on = id < 0.45 || (id > 0.6 && fract(p * (id > 0.8 ? 2 : 1) + id * 37) < 0.5);
        if (on) c.paint(x, y, LAMPS[Math.floor(id * 97) % LAMPS.length]);
      }
    for (let y = top + 1; neon && y < H; y++) {
      const bend = y > top + 4 ? 1 : 0;
      c.paint(left + 2 + bend, y, dim(NEON, 0.55 + 0.6 * wave(p, 4, y / 26) ** 4));
    }
    for (let y = top - 3; mast && y < top; y++) c.paint(left + 2, y, y === top - 3 ? dim(RED, 0.15 + wave(p, 6) ** 4) : dim(VIOLET, 0.6));
  });
}

const FOUNTAIN = { x: 52, high: 12 };
/** The arcs in which the water falls: how far to each side, and from how far up the jet. */
const ARCS = [{ reach: 8.3, from: 1 }, { reach: 4.8, from: 0.62 }];
const DROPS = 5;

/** A jet of water, and drops with short tails that fall from it to both sides, and fade. `k` is how strong it is. */
function fountain(c: Canvas, p: number, k: number): void {
  const tall = FOUNTAIN.high * k * (0.85 + 0.15 * wave(p, 4));
  for (let y = 0; y < tall; y++) {
    const flow = clamp(tall - y) * (0.6 + 0.4 * wave(p * 32 - y * 0.3));
    c.light(FOUNTAIN.x, H - 1 - y, mix(CYAN, WHITE, 0.3 + (0.7 * y) / tall), flow);
    for (const side of [-1, 1]) c.light(FOUNTAIN.x + side, H - 1 - y, CYAN, 0.6 * flow * (1 - y / tall));
  }
  const drop = (reach: number, high: number, s: number, light: number) => {
    const y = H - high * (1 + 0.5 * s - 1.5 * s * s);
    for (const side of [-1, 1]) c.spark(FOUNTAIN.x + 0.5 + side * reach * s, y, mix(WHITE, CYAN, clamp(0.3 + s)), light * (1.1 - 0.85 * s));
  };
  for (const { reach, from } of ARCS)
    for (let i = 0; i < DROPS; i++)
      for (const tail of [0, 1, 2]) {
        const s = fract(p * 13 + i / DROPS) - tail * 0.04;
        if (s > 0) drop(reach, tall * from, s, k * (0.95 - 0.3 * tail));
      }
  for (let x = -10; x <= 10; x++) {
    const ripple = 0.15 + 0.4 * wave(p * 8 + x * 0.31);
    c.light(FOUNTAIN.x + x, H - 1, CYAN, k * ripple * (1 - Math.abs(x) / 11));
  }
}

/** Flying cars: how high, which way, and when they come. */
const CARS = [{ y: 1, way: -1, at: 0.1 }, { y: 3, way: 1, at: 3.4 }];
const CAR_SPEED = 36;
function car(c: Canvas, { y, way, at }: (typeof CARS)[number], t: number): void {
  const gone = Math.round(wrap(t - at, LOOP) * CAR_SPEED) - 8;
  if (gone > W + 16) return;
  const x = way > 0 ? gone : W - gone;
  for (let i = 1; i < 9; i++) c.light(x - way * (2 + i), y + 1, RED, 0.5 * Math.exp(-i / 3));
  for (let i = 1; i < 7; i++) c.light(x + way * (2 + i), y + 1, hex("#FFD870"), 0.6 * Math.exp(-i / 2.5));
  for (const dx of [-1, 0, 1]) c.paint(x + dx, y, hex("#8090FF"));
  for (const dx of [-2, -1, 0, 1, 2]) c.paint(x + dx, y + 1, dx * way === 2 ? WHITE : dx * way === -2 ? RED : hex("#3A48C0"));
}

/** `t` is the time in the loop. `on` is how far the scene has come on, from 0 to 1. */
function night(c: Canvas, t: number, on = 1): void {
  const now = wrap(t, LOOP);
  const p = now / LOOP;
  const sun = on < 1 ? lerp(-1.95, sunAt(0), easeOut(on)) : sunAt(now);
  city(c, p, (x) => overshoot((on - 0.05 - Math.abs(x - EGG.x) / 120) / 0.5));
  fountain(c, p, overshoot((on - 0.35) / 0.6));
  for (const it of CARS) car(c, it, now);
  shell(c, sun);
  windows(c, (i) => glow(i, now, sun) + 1.2 * (1 - on) ** 2);
  stonework(c, sun);
  flare(c, sun);
}

export default {
  intro: part(INTRO_S, (c, p, t) => night(c, t - framesIn(INTRO_S) * FRAME, p)),
  loop: part(LOOP_S, (c, _p, t) => night(c, t)),
} satisfies Scene;
