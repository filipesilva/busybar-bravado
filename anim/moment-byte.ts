// Byte!: a long maw with a fringe of teeth in hot pink flesh, and in its throat a second mouth that snaps. When it is played, it bites
// three times, once for each net damage: twice with its lips, in a storm of filaments, and then the second mouth takes you.
import { BLACK, type Canvas, H, type Rgb, W, WHITE, dim, hex, line, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeIn, flash, fract, hash, lerp, loopNoise, smooth, span, track } from "./lib/math.ts";
import { type Scene, part } from "./lib/scene.ts";

const INTRO_S = 0.7;
const LOOP_S = 5.6;
const PLAY_S = 3.3;

const FLESH = ramp("#000000", "#10023C", "#40067C", "#A00A8C", "#F01080", "#FF2C98");
const FILAMENT = ramp("#0068C8", "#08B0E8", "#58E8FF", "#C8FCFF", "#FFFFFF");
const TOOTH = ramp("#000000", "#004850", "#10B8B0", "#70FFE8", "#FFFFFF");
const DEEP = hex("#006C88");
const ACID = ramp("#A02800", "#E07800", "#C8D000", "#A8FF20");
const SPARK = hex("#A060FF");

/** The maw goes from the lower left to the upper right corner. */
const TILT = 0.21;
const [COS, SIN] = [Math.cos(TILT), Math.sin(TILT)];
/** How far it reaches to the left and to the right of its middle. */
const [LEFT, RIGHT] = [31, 36];
/** From one filament to the next, how long they are, and how much they lean and sway. */
const PITCH = 3.3;
const LONG = 5.4;
const LEAN = 0.15;
const SWAY = 1.5;
/** Where the second mouth is along the maw. */
const THROAT_AT = 2;

/** Where a tooth is along its lip, how long it is, and how wide its root is. */
type Tooth = readonly [at: number, long: number, wide: number];
/** The teeth of the second mouth, and how far it reaches to each side. */
const UPPER_TEETH: Tooth[] = [[-6, 3, 2], [-3, 4, 2], [0, 4, 2], [3, 4, 2], [6, 3, 2]];
const LOWER_TEETH: Tooth[] = [[-4.5, 3, 2], [-1.5, 4, 2], [1.5, 4, 2], [4.5, 3, 2]];
const JAW = 7.5;

/** The maw at one moment. */
interface Maw {
  /** Half the gap between the lips, in the middle. */
  gape: number;
  /** How hot the filaments and the flesh are, from 0 to 1. */
  heat: number;
  /** Half the height of the second mouth. */
  open: number;
  /** How far something that it swallowed has come along the lips. */
  gulp: number;
  /** Its size, and how far it is shaken off its place. */
  near: number;
  dx: number;
  dy: number;
}
const REST: Maw = { gape: 6, open: 4.6, heat: 0, gulp: 99, near: 1, dx: 0, dy: 0 };

/** How far the lips part at a place along the maw, as a part of the gape. */
const arc = (u: number) => clamp(1 - Math.abs(u / (u < 0 ? LEFT : RIGHT)) ** 2.8) ** 0.6;

/** Half the gap between the lips at a place along the maw. What it swallows makes a bulge. */
const gap = (maw: Maw, u: number) => (maw.gape + 3 * bump(u, maw.gulp, 5)) * arc(u);

/** Where a point of the maw is on the screen: `u` along it, and `v` across. */
const place = ({ near, dx, dy }: Maw, u: number, v: number) =>
  [W / 2 + dx + near * (u * COS + v * SIN), H / 2 + dy + near * (v * COS - u * SIN)] as const;

/** The other way round. */
function inside({ near, dx, dy }: Maw, x: number, y: number) {
  const [sx, sy] = [(x - W / 2 - dx) / near, (y - H / 2 - dy) / near];
  return [sx * COS - sy * SIN, sx * SIN + sy * COS] as const;
}

/** How high the flesh bulges at a point of the screen, from 0 to 1. One lobe is at the upper left, and one at the lower right. */
const lobe = (x: number, y: number, side: number) =>
  clamp(1 - (side < 0 ? ((x - 9) / 25) ** 2 + ((y + 1.5) / 9) ** 2 : ((x - 57) / 22) ** 2 + ((y - 15.5) / 9) ** 2)) ** 0.8;

/** How wide the black fold along the upper lip is. */
const foldAt = (u: number) => lerp(5.5, 1.8, span(u, -LEFT, 2));

/** The flesh at a point of the screen, `out` pixels away from the lips. */
function flesh(x: number, y: number, u: number, side: number, out: number, heat: number, p: number): Rgb {
  const high = lobe(x, y, side);
  const strokes = loopNoise(u * 0.8 - side * out * 0.5 + 30, out * 0.12 + side * 7, p, 1) - 0.5;
  const pink = 0.12 + 0.78 * high * (1 + heat) + 0.35 * strokes * (1.1 - high);
  // The upper lip has a black fold, wide at the lower left end, and behind it a thin skin.
  const fold = side < 0 ? foldAt(u) : 0.4;
  const skin = side < 0 ? 0.65 * bump(out, fold, 0.55) : 0;
  return dim(FLESH(Math.max(pink, skin)), Math.max(clamp((out - fold - 0.3) / 1.2), skin));
}

/** Yellow green hair in the black fold, that the storm blows off the lower left end. */
function tuft(c: Canvas, maw: Maw, p: number): void {
  const strands = 8;
  for (let i = 0; i < strands; i++) {
    const s = i / (strands - 1);
    const at = lerp(-LEFT + 0.5, -15, s);
    const [x0, y0] = place(maw, at, -gap(maw, at) - 0.5);
    const angle = lerp(-3.3, -2.1, s) + 0.35 * Math.sin(TAU * (p * 4 - s * 0.7));
    const long = lerp(3.5, 6.5, hash(i, 61)) * maw.near;
    for (let k = long; k >= 0; k -= 0.5) {
      const bent = angle + 0.04 * k;
      c.paint(x0 + k * Math.cos(bent), y0 + k * Math.sin(bent), ACID(1 - k / long));
    }
  }
}

function drawInside(c: Canvas, maw: Maw, p: number): void {
  c.shade((x, y) => {
    const [u, v] = inside(maw, x, y);
    return dim(DEEP, 0.02 + 0.3 * loopNoise(u * 0.1 + 4, v * 0.9, p, 1) ** 2);
  });
  jaws(c, maw);
}

function drawFlesh(c: Canvas, maw: Maw, p: number): void {
  c.fine(3, (x, y) => {
    const [u, v] = inside(maw, x, y);
    const out = Math.abs(v) - gap(maw, u);
    return out < 0 ? null : flesh(x - maw.dx, y - maw.dy, u, Math.sign(v), out, maw.heat, p);
  });
  // The lips glow.
  c.each((x, y) => {
    const [u, v] = inside(maw, x + 0.5, y + 0.5);
    if (arc(u) <= 0) return;
    const off = Math.abs(gap(maw, u) - Math.abs(v));
    const rim = bump(off, 0, 0.8);
    c.light(x, y, [(0.08 + 0.5 * maw.heat) * rim, 0.55 * rim + 0.06 * Math.exp(-off / 1.4), 0.75 * rim + 0.16 * Math.exp(-off / 1.4)]);
  });
}

interface Hair {
  /** 1 goes up from the root, and -1 goes down. */
  side: number;
  long: number;
  thick: number;
  /** How far it is bent to the right at `k` pixels from the root, which is `s` of its length. */
  bend(s: number, k: number): number;
  color(s: number, cover: number): Rgb;
}
/** Draws a hair row by row from its root. */
function hair(c: Canvas, x0: number, y0: number, { side, long, thick, bend, color }: Hair): void {
  for (let row = 0; row < H; row++) {
    const k = side * (y0 - row - 0.5);
    if (k < -0.5 || k > long) continue;
    const s = clamp(k / long);
    const x = x0 + bend(s, k);
    const half = Math.max(0.5 * lerp(1, 0.5, s) * thick, 0.45);
    for (let col = Math.floor(x - half - 1); col <= x + half + 1; col++) {
      // White at half its light is grey, so the soft edges are blue.
      const cover = clamp((half + 0.3 - Math.abs(col + 0.5 - x)) / 0.45) * clamp(long - k);
      c.paint(col, row, color(s, cover), clamp(1.6 * cover));
    }
  }
}

/** The fringe. Each filament keeps its length: when the maw shuts, they go through each other, like the teeth of a flytrap. */
function drawFringe(c: Canvas, maw: Maw, p: number): void {
  for (const side of [-1, 1])
    for (let i = Math.ceil(-LEFT / PITCH); i < RIGHT / PITCH; i++) {
      const at = (i + (side > 0 ? 0.5 : 0)) * PITCH;
      const open = arc(at);
      if (open <= 0) continue;
      const [x0, y0] = place(maw, at, side * gap(maw, at));
      // They leave the second mouth free.
      const room = 1 - 0.8 * clamp(1.7 - Math.abs(at - THROAT_AT) / 5) * clamp(maw.gape / 4);
      const long = LONG * lerp(0.75, 1.25, hash(i, side + 5)) * open ** 0.3 * room * maw.near;
      const sway = SWAY * maw.near;
      const pulse = 0.5 * bump(at, lerp(-46, 50, fract(p * 4)), 5);
      hair(c, x0, y0, {
        side,
        long,
        thick: maw.near,
        bend: (s, k) => side * LEAN * k + sway * Math.sin(TAU * (p * 4 - at / 30 - s * 0.2 + side * 0.1)) * s ** 1.3,
        color: (s, cover) => FILAMENT((1 - 0.85 * s + maw.heat + pulse) * cover ** 1.5),
      });
    }
}

/** The whole maw. */
function drawMaw(c: Canvas, maw: Maw, p: number): void {
  drawInside(c, maw, p);
  drawFlesh(c, maw, p);
  tuft(c, maw, p);
  drawFringe(c, maw, p);
}

/** A tooth in whole pixels, from its root at (x, y). It goes down when `side` is -1, and up when it is 1. */
function tooth(c: Canvas, x: number, y: number, side: number, [, long, wide]: Tooth, color: (s: number) => Rgb): void {
  for (let k = 0; k < long; k++) {
    const s = clamp(k / (long - 1));
    const across = Math.max(Math.round(lerp(wide, 0.8, s ** 0.85)), 1);
    const left = Math.round(x - across / 2);
    for (let i = 0; i < across; i++) c.paint(left + i, Math.floor(y) - side * k, color(s));
  }
}

/** The second mouth: a black hole between two rows of long teeth. */
function jaws(c: Canvas, maw: Maw): void {
  const [cx, cy] = place(maw, THROAT_AT, 0);
  const { near } = maw;
  const edge = (a: number, side: number) =>
    cy - a * Math.tan(TILT) + side * near * maw.open * Math.max(1 - Math.abs(a / near / (JAW + 0.4)) ** 2.6, 0) ** 0.5;
  c.each((x, y) => {
    const a = x + 0.5 - cx;
    if (Math.abs(a) < JAW * near && y + 0.5 > edge(a, -1) - 0.4 && y + 0.5 < edge(a, 1) + 0.4) c.paint(x, y, BLACK);
  });
  for (const side of [-1, 1])
    for (const own of side < 0 ? UPPER_TEETH : LOWER_TEETH) {
      const at = own[0] * near;
      tooth(c, cx + at, edge(at, side) - (side > 0 ? 0.5 : 0), side, [at, own[1] * near, own[2] * near], (s) => TOOTH(0.45 + 0.55 * s));
    }
}

/** A thin, jagged line of lightning. It looks different for each `seed`. */
function lightning(c: Canvas, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], seed: number, k: number): void {
  const long = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(Math.round(long / 3), 2);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const aside = i % steps ? 3.6 * (hash(i, seed) - 0.5) : 0;
    return [lerp(x0, x1, i / steps) - ((y1 - y0) / long) * aside, lerp(y0, y1, i / steps) + ((x1 - x0) / long) * aside];
  });
  points.slice(1).forEach(([x, y], i) => {
    const [fromX, fromY] = points[i];
    c.glow(line(fromX, fromY, x, y, 0), SPARK, 0.7 * k, 1);
    const pixels = Math.ceil(Math.max(Math.abs(x - fromX), Math.abs(y - fromY)));
    for (let j = 0; j <= pixels; j++) c.paint(lerp(fromX, x, j / pixels), lerp(fromY, y, j / pixels), WHITE, k);
  });
}

/** In the loop: when the second mouth snaps, and when the big one chews. */
const SNAPS = [1.2, 1.6, 4.9];
const CHEWS = [2.6, 3.6];
/** When lightning crawls over the flesh: along the lower right one for the even ones, and along the upper left one for the others. */
const CRACKLES = [0.45, CHEWS[0], CHEWS[0] + 0.05, 1.95, CHEWS[1], 4.3];
const CRACKLE_S = 0.2;
function crackle(c: Canvas, maw: Maw, t: number): void {
  CRACKLES.forEach((start, i) => {
    const age = t - start;
    if (age < 0 || age > CRACKLE_S) return;
    const side = i % 2 ? -1 : 1;
    const at = side > 0 ? lerp(6, 26, hash(i, 41)) : lerp(-20, -6, hash(i, 41));
    const from = place(maw, at, side * (gap(maw, at) + 1));
    const to = [from[0] + side * lerp(9, 16, hash(i, 42)), from[1] + side * lerp(2, 6, hash(i, 43))] as const;
    const beat = Math.floor(age * 16);
    lightning(c, from, to, i * 7 + beat, [1, 0.5, 1, 0.4][beat] ?? 0);
  });
}

/** Sparks jump between the tips of the filaments. */
function arcs(c: Canvas, maw: Maw, f: number): void {
  const beat = Math.floor(f / 3);
  const at = [-22, -13, 13, 21, 28][Math.floor(5 * hash(beat, 71))];
  const tip = maw.gape * arc(at) - 0.6 * LONG;
  if (f % 3 < 2) lightning(c, place(maw, at, -tip), place(maw, at + 4 * (hash(beat, 72) - 0.5), tip), f, 1);
}

/**
 * The second mouth from near by: a slot with round ends, `half` wide to each side and `r` high. Its fangs point to the middle
 * from all around. `long` is how long they are: from `r` on, the upper and the lower ones go into each other. `zap` is how far
 * a spark has come from the middle, between them.
 */
function maul(c: Canvas, half: number, r: number, long: number, pitch: number, light: number, zap: number): void {
  c.fine(4, (px, py) => {
    const [x, y] = [px - W / 2, py - H / 2];
    const end = Math.max(Math.abs(x) - half, 0);
    const m = Math.hypot(end, y);
    if (m > r + 1) return null;
    const spark = bump(Math.abs(x), zap, 7);
    let color: Rgb = dim(FILAMENT(1.2 * spark), clamp(4 * spark));
    let most = 0;
    const fang = (along: number, narrow: number, depth: number) => {
      const s = depth / long;
      const aside = fract(along / pitch) - 0.5;
      const k = 0.88 * (1 - s) + 0.05 - Math.abs(aside) * 2 * narrow;
      if (s > 1 || k <= most) return;
      most = k;
      color = TOOTH(light * (k > 0.35 || aside > 0 ? 0.5 : 0.85));
    };
    if (end > 0) fang(Math.sign(x) * (half + r * Math.atan2(end, -y)), m / r, r - m);
    else {
      fang(x, 1, r + y);
      fang(x + pitch / 2, 1, r - y);
    }
    return color;
  });
}

/** In the play: when the maw tears open, when each bite meets, when the second mouth comes, and when all is dark. */
const TEAR = 0.1;
const BITES = [0.7, 1.24, 1.98];
const LUNGE = 1.58;
const DARK = 2.4;

/** The first two bites. */
function bites(c: Canvas, t: number, f: number, p: number): void {
  const [one, two] = BITES;
  const bite = t < one ? -1 : t < two ? 0 : 1;
  const since = bite < 0 ? 9 : t - BITES[bite];
  const near = track(smooth, [TEAR, 1], [0.24, 1.15], [one, 1.25], [one + 0.24, 1.5], [two, 1.7], [LUNGE, 1.8])(t);
  const gape = track(
    smooth,
    [0, 4], [TEAR, 8.6], [0.24, 8], [0.36, 7], [one - 0.06, 7.8],
    [one, 0], [one + 0.1, 0], [one + 0.24, 8.2], [two - 0.06, 7.6],
    [two, 0], [two + 0.1, 0], [two + 0.24, 8.4],
  )(t);
  // The second mouth snaps first.
  const open = lerp(4.6, 0.8, Math.max(...[one, two].map((at) => bump(t, at - 0.16, 0.05))));
  const shake = (1.3 + 0.7 * bite) * flash(since, 0.25);
  const maw = {
    ...REST,
    gape: gape / near,
    open,
    near,
    heat: Math.max(flash(since, 0.3), flash(t, 0.16)),
    dx: shake * Math.sin(t * 170),
    dy: shake * Math.sin(t * 130),
  };
  drawMaw(c, maw, p);
  if (gape > 6) arcs(c, maw, f);
}

/** The second mouth comes out of the deep, waits, and shuts. */
function swallow(c: Canvas, t: number): void {
  const since = t - BITES[2];
  const come = easeIn(span(t, LUNGE, LUNGE + 0.16));
  const shut = easeIn(span(since, -0.07, 0));
  const light = since < 0 ? 0.85 : 0.75 * (1 - span(since, 0.14, 0.4)) + 1.2 * flash(since, 0.08);
  const r = lerp(lerp(5, 9.6, come), 8.6, shut);
  const long = lerp(lerp(2.8, 7, come), 14, shut);
  maul(c, lerp(6, 27, come), r, long, lerp(3.4, 11, come), light, since < 0 ? -99 : 200 * since);
  if (since < 0) return;
  const jolt = 2 * flash(since, 0.3);
  c.warp((x, y) => [x + jolt * Math.sin(t * 170), y + jolt * Math.cos(t * 140)]);
}

/** It waits, and it is hungry: the second mouth opens slowly and snaps, and the big one chews. */
function wait(c: Canvas, p: number, t: number): void {
  const [one, two, last] = SNAPS;
  const [bite, again] = CHEWS;
  const gape = track(
    smooth,
    [0, REST.gape], [1, 5.7], [2.4, 6.6], [bite - 0.1, 6.6], [bite, 3], [bite + 0.15, 3],
    [again - 0.2, 5.6], [again - 0.1, 5.6], [again, 3.4], [again + 0.12, 3.4], [4.6, 6.2], [LOOP_S, REST.gape],
  )(t);
  const open = track(
    smooth,
    [0, REST.open], [0.7, 5.2], [one - 0.08, 5.2], [one, 1], [one + 0.08, 1], [two - 0.08, 4.4], [two, 1], [two + 0.12, 1],
    [2.25, 5], [bite - 0.1, 5.2], [bite, 1.2], [bite + 0.2, 1.2], [again - 0.3, 4.4], [again - 0.1, 4.4], [again, 1.2],
    [again + 0.15, 1.2], [4.35, 5.2], [last - 0.08, 5.2], [last, 1], [last + 0.1, 1], [LOOP_S, REST.open],
  )(t);
  const hit = Math.max(...CHEWS.map((at) => flash(t - at, 0.2)));
  const maw = { ...REST, gape, open, heat: 0.6 * hit, dy: Math.round(1.2 * hit * Math.cos(t * 130)) };
  drawMaw(c, maw, p);
  crackle(c, maw, t);
}

const scene: Scene = {
  intro: part(INTRO_S, (c, _p, t, f) => {
    const p = (t - INTRO_S) / LOOP_S;
    const gape = track(smooth, [0.06, 0.2], [0.35, 7], [INTRO_S, REST.gape])(t);
    const open = track(smooth, [0.2, 0.8], [0.45, 5], [INTRO_S, REST.open])(t);
    drawMaw(c, { ...REST, gape, open, heat: flash(t, 0.3) }, p);
    // Without this, somebody who hammers the buttons here makes the whole screen flash.
    c.gain(smooth(t / 0.4));
    if (t < 0.2) lightning(c, place(REST, -30, 0), place(REST, lerp(-10, 34, span(t, 0, 0.1)), 0), f, 1 - span(t, 0.1, 0.2));
  }),
  loop: part(LOOP_S, wait),
  play: part(PLAY_S, (c, _p, t, f) => {
    const p = (t - PLAY_S) / LOOP_S;
    if (t < LUNGE + 0.16) bites(c, t, f, p);
    if (t >= LUNGE && t < DARK) swallow(c, t);
    if (t < DARK) return;
    const gape = track(smooth, [2.9, 0.2], [3.15, 6.4], [PLAY_S, REST.gape])(t);
    const open = track(smooth, [3, 0.8], [PLAY_S, REST.open])(t);
    drawMaw(c, { ...REST, gape, open, gulp: lerp(-4, 44, span(t, DARK + 0.1, 2.9)) }, p);
    // The light runs out from the middle.
    const reach = 16 * span(t, DARK - 0.03, DARK + 0.2);
    c.each((x, y) => c.paint(x, y, BLACK, 1 - clamp((reach - Math.hypot((x - W / 2) / 3.2, y - H / 2)) / 3)));
  }),
};
export default scene;
