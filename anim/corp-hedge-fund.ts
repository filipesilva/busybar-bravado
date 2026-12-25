// Hedge Fund: rich people in a blue haze, around a bright tablet. Its curve climbs, faster and faster, until it breaks
// through the upper edge. The tablet flares up in gold, and everybody raises a glass. Then the next quarter begins.
import { BLACK, type Canvas, H, type Rgb, dim, hex, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeOut, flash, loopNoise, noise, overshoot, smooth, span, wrap } from "./lib/math.ts";
import { FRAME, type Scene, part, seconds } from "./lib/scene.ts";
import { sprite, stamp } from "./lib/sprite.ts";

const LOOP_S = 6.4;
const INTRO_S = 0.7;
const LOOP = seconds(LOOP_S) * FRAME;
/** When the curve jumps up. */
const RISES = [0.3, 0.8, 1.25, 1.65, 2, 2.3, 2.55, 2.75, 2.95];
/** When it breaks through, when the glasses go up once more, and when the next quarter begins. */
const BREAK = 3.3;
const CHEERS = 4.6;
const RETURN = 5.4;
const RETURN_S = 0.4;

/** The middle of the tablet. */
const FOCUS = { x: 35.5, y: 8 };

const HAZE = ramp("#000000", "#040630", "#0C24B0", "#1C7CFF", "#80E0FF");
const SCREEN = ramp("#E4FBFF", "#84E4FF", "#2CA8FF");
const GOLD = ramp("#FFF0A0", "#FFD040", "#FFA800", "#FF8600");
const MONEY = hex("#FFB010");
const HOT: Rgb = [1.6, 1.5, 0.9];

/**
 * The letters of the people: black clothes and hair, silver hair and where it is lit, skin, a mouth, an eye, the side of
 * a face that the tablet lights, implants, a collar, and a red drink and its glass.
 */
const COLD = {
  k: BLACK, h: hex("#4858B0"), l: hex("#A0B0FF"), f: hex("#E86A38"), p: hex("#F09060"), m: hex("#400C06"), e: hex("#C8F8FF"),
  g: hex("#6AC8FF"), c: hex("#A8F4FF"), w: hex("#5C9CFF"), y: hex("#FF1850"), s: hex("#E0F8FF"),
};
const WARM: typeof COLD = { ...COLD, f: hex("#FF8A30"), p: hex("#FFA850"), g: hex("#FFD060"), l: hex("#FFC060"), e: hex("#FFE080"), w: hex("#FFB030") };

const BIOROID = `
  ..kllllkk....
  .kllhhhhkk...
  kllhhhkkffk..
  klhhhkkffffk.
  klhhhkfffefk.
  khhccffffff..
  khhcccfffffk.
  .khhcccfmmk..
  .kkkkcccffk..
  .kkkkkccckk..
  .kkkkkkkk....
  kkkkkkkkkkkk.
  kkkkkkkkkkkkk`;
const LADY = `
  .kkk.........
  kkkkkkkk.....
  .kkkkkkkk....
  .kkkkkfg.....
  .kkkkffg.....
  .kkkkfffg....
  ..kkkfffg....
  ...kkfg......
  ....kff......
  ..kkkkkkk....
  .kkkkkkkkkk..
  .kkkkkkkkkkk.
  .kkkkkkkkk...
  ..kkkkkkk....`;
/** Her hand on the tablet. */
const HAND = `
  ..ff
  kkff
  kkkk`;
const GENT = `
  .....kkkkk..
  ....kkkkkkk.
  ...ffkkkkkk.
  ..gfffkkkkk.
  ..gfffcckkk.
  .gffffcckkk.
  ..gfffckkkk.
  ..gffcckkk..
  ...gfckkk...
  .....wkkk...
  ....wkkkkkk.
  ...kwkkkkkkk
  ..kkkkkkkkkk
  ...kkkkkkkkk`;
const GUEST = `
  ....kkkkkk.
  ...kkkkkkkk
  ..kppkkkkkk
  .kppppkcckk
  .kpeppccckk
  ..pppppcckk
  .kppppckkkk
  ..kmmpckkkk
  ..kppcckkkk
  ..kkcckkkk.
  ....wwkkkk.
  .kkwwkkkkkk
  kkkkkkkkkkk`;
/** An arm with a glass. */
const TOAST = `
  sss.
  yyy.
  yyy.
  .s..
  .s..
  .ff.
  .kk.
  .kk.
  kkk.
  kk..
  kk..`;
const inLoop = (t: number) => wrap(t, LOOP);
/** How golden the light is, from 0 to 1. */
const wealth = (t: number) => easeOut((t - BREAK) / 0.25) * (1 - smooth(span(t, RETURN, RETURN + RETURN_S)));

/** The chart moves one column to the left in this time. When the curve breaks through, it leaps a few columns, and stops. */
const COLUMN_S = 0.224;
const LEAP = 4;
/** How high the curve is in a column, in rows from the bottom of the chart. The last row on the tablet is 7. */
function price(column: number): number {
  const at = column * COLUMN_S;
  if (at > BREAK) return 7 + 2.6 * (at - BREAK) / COLUMN_S;
  return Math.round(1.3 * noise(column * 0.9, 7) + (5.8 * RISES.filter((rise) => at >= rise).length) / RISES.length);
}

/** Beams of light that fan out from above, and turn slowly. They reach `reach` pixels from the tablet. `glow` is its own light. */
function haze(c: Canvas, p: number, reach: number, glow: number): void {
  c.shade((x, y) => {
    const angle = Math.atan2(x - FOCUS.x, y + 14) / TAU;
    const beam = 0.6 * loopNoise(angle * 44 + 50, 0, p, 1) + 0.4 * loopNoise(angle * 90 + 90, 0, p, 1.5);
    const far = Math.hypot((x - FOCUS.x) / 46, (y - 4) / 26);
    const beside = Math.max(Math.abs(x - FOCUS.x) - 8, Math.abs(y - FOCUS.y) - 5, 0);
    const lit = clamp(0.62 - 0.36 * far + 0.95 * (beam - 0.5), 0.27) * (1 - 0.8 * Math.exp(-beside / 1.6));
    return HAZE(lit * clamp((reach - beside) / 10) + glow * Math.exp(-beside / 6));
  });
}

/** A ring of gold that runs through the haze when the curve breaks through. It is dark next to it, because gold on blue looks grey. */
function ring(c: Canvas, t: number): void {
  const r = 4 + 95 * (t - BREAK);
  if (r < 4 || r > 60) return;
  const ridge = (x: number, y: number, wide: number) => bump(Math.hypot(x - FOCUS.x, (y - FOCUS.y) * 1.4), r, wide);
  c.shade((x, y) => [0, 0, 0, clamp(1.3 * ridge(x, y, 6))]);
  c.shade((x, y) => [...dim(MONEY, 1.3 - r / 60), clamp(1.6 * ridge(x, y, 2.5))]);
}

/** The tablet with its chart. `wide` is how far it is turned to us, from 0 to 1. */
function tablet(c: Canvas, t: number, wide = 1): void {
  const gold = wealth(t);
  const now = Math.floor((t < BREAK ? t : BREAK + LEAP * COLUMN_S * easeOut((t - BREAK) / 0.2)) / COLUMN_S);
  const flare = t < BREAK ? 0 : flash(t - BREAK, 0.6);
  // Light runs up the curve, and out of the tablet.
  const shine = wrap(t - BREAK, 0.65) * 34 - 4;
  c.fine(4, (px, py) => {
    const [x, y] = [(px - FOCUS.x) / wide, py - FOCUS.y];
    const u = x + Math.round(y * 0.28);
    const [col, up] = [Math.floor(u + 7.5), 3 - Math.floor(y)];
    const [last, line] = [price(now - 14 + col), price(now - 13 + col)];
    const inside = col >= 0 && col < 14 && up >= 0;
    if (inside && up <= line && up >= Math.min(last + 1, line)) return mix(hex("#FF4A00"), HOT, gold * (0.6 + 0.6 * bump(col, shine, 2)));
    if (Math.abs(u) > 8 || Math.abs(y) > 5 || (Math.abs(u) > 7 && Math.abs(y) > 4)) return null;
    if (inside && up < line) return mix(GOLD(0.6 - 0.05 * up), HOT, 0.7 * flare);
    const words = (up === 7 && col > 0 && col < 6) || (up === 5 && col > 0 && col < 4);
    return mix(words ? hex("#1C70FF") : SCREEN((y + 5) / 10), mix(dim(GOLD(0.9), 0.35), HOT, flare), gold);
  });
}

/** `away` is how far the people still are from their places, and from the light. */
function people(c: Canvas, t: number, away: number): void {
  const gold = wealth(t);
  const lit = clamp(1.2 - away / 10);
  const colors = Object.fromEntries(Object.entries(COLD).map(([k, cold]) => [k, dim(mix(cold, WARM[k as keyof typeof COLD], gold), lit)]));
  const show = (art: string, x: number, y: number) => stamp(c, sprite(art, colors), x, y);
  const raised = overshoot((t - BREAK - 0.15) / 0.35) * (1 - smooth(span(t, RETURN - 0.2, RETURN + 0.2)));
  const cheers = Math.abs(t - CHEERS) < 0.12 ? 3 : 0;
  if (raised > 0) for (const x of [25, 43]) show(TOAST, x, H - 13 * raised - cheers);
  const looksUp = t > BREAK && t < RETURN;
  show(LADY, 16 - away, looksUp || t < 1.65 || t > 5.9 ? 2 : 3);
  if (raised <= 0) show(HAND, 25 - away, 10);
  show(GENT, 45 + away, t > 0.8 && t < 2.55 ? 3 : 2);
  show(BIOROID, -1 - away, looksUp ? 3 : 4);
  show(GUEST, (t > 1.25 && t < 5 ? 60 : 61) + away, looksUp ? 3 : 4);
}

/** `t` is the time in the loop. `on` is how far the scene is switched on, from 0 to 1. */
function party(c: Canvas, t: number, on = 1): void {
  const now = inLoop(t);
  const tick = now - (RISES.findLast((at) => now >= at) ?? now - LOOP);
  haze(c, t / LOOP, 80 * on - 10, 0.25 * flash(tick, 0.35) + 0.8 * (1 - on) ** 2);
  ring(c, now);
  // It turns round to the next chart.
  const turned = Math.min(easeOut(on * 2), Math.abs(now - RETURN) / (RETURN_S / 2));
  tablet(c, now > RETURN ? now - LOOP : now, Math.sin((Math.PI / 2) * turned));
  people(c, now, Math.round(14 * (1 - easeOut(on * 1.3))));
}

export default {
  intro: part(INTRO_S, (c, p, t) => party(c, t - seconds(INTRO_S) * FRAME, p)),
  loop: part(LOOP_S, (c, _p, t) => party(c, t)),
} satisfies Scene;
