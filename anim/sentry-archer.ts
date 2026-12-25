// Archer: a statue of a medieval archer, dark indigo with static on all of its edges, aims out of a web of yellow green
// lightning. The light of the web runs into him, and through him into the arrow.
import { BLACK, Canvas, H, type Point, type Rgb, type Shape, W, WHITE, dim, hex, line, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeIn, easeOut, flash, fract, hash, lerp, loopNoise, noise, smooth, span, track, wave, wrap } from "./lib/math.ts";
import { FRAME, STRIKE, type Scene, part } from "./lib/scene.ts";
import { sprite, stamp } from "./lib/sprite.ts";
import { LIGHTS } from "./run-bravado.ts";

/** Changes the colours of a picture, and leaves alone how much it covers. */
function tint(c: Canvas, to: (color: Rgb, x: number, y: number) => Rgb): void {
  c.each((x, y) => {
    const { c: color, a } = c.at(x, y);
    if (a > 0) c.px.set(to(color, x, y).map((v) => v * a), (y * W + x) * 4);
  });
}

/** How far a point is from the middle of a star: points that are equally far lie on a star with four rays. */
const starry = (dx: number, dy: number) => (Math.abs(dx) ** 0.65 + Math.abs(dy) ** 0.65) ** (1 / 0.65);

// ---- time

const LOOP_S = 5.5;
/** How often a wave of light runs into him, and when it reaches his cheek and then the star, as parts of a beat. */
const BEATS = 5;
const BEAT_S = LOOP_S / BEATS;
const CHEEK_AT = 0.5;
const STAR_AT = 0.68;

// ---- the archer

/** The light on his edges, and his dark cloth. */
const COLORS = {
  W: hex("#F0F4FF"), w: hex("#A8E8FF"), C: hex("#48DCFF"), c: hex("#1880C8"), B: hex("#2838D0"),
  V: hex("#B08CFF"), v: hex("#5028D0"), G: hex("#D0FFA8"), g: hex("#58B070"),
  I: hex("#140C58"), k: hex("#080630"),
};
const BOW = hex("#E0D0FF");
/** The light around the arrow, and the star where it crosses the bow, from its rays to its middle. */
const HALO = hex("#4A20D8");
const STARLIGHT = ramp("#000000", "#5A20F0", "#A880FF", "#FFFFFF");
/** His light when it goes out, or comes back. */
const COLD = ramp("#000000", "#180A80", "#2C38F0", "#48B8FF", "#FFFFFF");

/** His head, chest and legs. The columns of all three pictures are those of the screen. */
const BODY = sprite(`
....................wWWw............
...................WWWWWC...........
..................WWWIIII...........
..................WWCIIIC...........
...................CcIIc............
..................IVIIWWW...........
..................IIVIVII...........
..................IIIWIII...........
..................IIVIVII...........
..................cVBcBVc...........
.................CWCwCcWCwWC........
.................kIIk...kIIk........
................gCIk....kICg........
...............gBIk......kIBg.......
..............gBBBk......kBBg.......
`, COLORS);
/** The arm that draws the bow, with its wide sleeve. */
const BACK_ARM = sprite(`
.............GGG....
............gIIIGGG.
............kIIIIII.
............kkIIIII.
.............kIIIk..
..............kIk...
`, COLORS);
const BACK_ARM_Y = 3;
/** The arm that holds the bow. */
const BOW_ARM = sprite(`
.........................wwC........
.........................IICgGGGGvv.
.........................IIckkkkkvv.
.........................kIc........
..........................c.........
`, COLORS);
const BOW_ARM_Y = 5;

/** The row of the arrow, and the columns of his cheek, of the bow, and of the end of the arrow. */
const AIM_Y = 4;
const CHEEK_X = 23;
const GRIP_X = 36;
const TIP_X = 41;
/** The column of the bow in each row, at rest and drawn, and where the string is when it is at rest. */
const RESTING = [35, 35, 36, 36, 36, 36, 36, 36, 36, 35, 35, 35, 34, 34];
const DRAWN = [34, 35, 36, 36, 36, 36, 36, 36, 36, 35, 35, 34, 33, 32];
const STRING_X = 30;

interface Stance {
  /** How far the bow is bent: 0 at rest, 1 when it is drawn. */
  bent: number;
  /** How far back his hand is, on the same scale. After a shot it is not on the string. */
  hand: number;
  /** How much of the bow is there, from his fist to its ends. */
  bow: number;
  /** How much of the arrow is there, from his hand to its tip. */
  arrow: number;
  /** The size of the star, in pixels. */
  star: number;
  /** How far down he aims, in pixels at the bow. */
  aim: number;
}
const READY: Stance = { bent: 1, hand: 1, bow: 1, arrow: 1, star: 2.4, aim: 0 };

/** How far the arrow, and the arm under it, are moved down in a column. */
const downAt = (x: number, aim: number) => Math.round(aim * clamp((x - CHEEK_X + 4) / (GRIP_X - CHEEK_X + 4)));

/** The archer without his bow. */
function man({ hand, aim }: Stance): Canvas {
  const c = new Canvas();
  // When he draws the bow, his elbow comes out from behind his back.
  stamp(c, BACK_ARM, 0, BACK_ARM_Y, clamp(hand * 6 - 5));
  stamp(c, BACK_ARM, 6 * (1 - hand), BACK_ARM_Y);
  stamp(c, BODY, 0, 0);
  for (let y = 0; y < BOW_ARM.h; y++)
    for (let x = 0; x < BOW_ARM.w; x++) {
      const color = BOW_ARM.at(x, y);
      if (color) c.paint(x, BOW_ARM_Y + y + downAt(x, aim), color);
    }
  return c;
}

/** If a colour is one of the lines on him, and not his dark cloth. */
const isLine = (color: Rgb) => Math.max(...color) > 0.3;
/** Static: how bright a pixel is now. */
const crawl = (x: number, y: number, p: number) => 0.5 + 0.9 * loopNoise(x * 0.7, y * 0.7, p, 14);
/** A wave of light at a place that it passes at `at`. `beat` is how far the beat has come. */
const passing = (beat: number, at: number) => smooth(1.6 * bump(beat, at, 0.06));

/** Light crawls over his edges and runs up from his boots to his cheek, and it glimmers in the folds of his cloth. */
function crackle(him: Canvas, p: number, beat: number): void {
  const breath = 0.15 + 0.2 * wave(p, 2);
  tint(him, (color, x, y) => {
    if (isLine(color)) {
      const far = Math.hypot((x - CHEEK_X) * 0.8, y - AIM_Y);
      return mix(dim(color, crawl(x, y, p)), WHITE, passing(beat, CHEEK_AT * (1 - far / 13)));
    }
    return Math.max(...color) > 0 ? mix(color, COLORS.B, breath * smooth(3 * loopNoise(x * 0.55, y * 0.4, p, 7) - 1.4)) : color;
  });
}

/** The bow. Light runs from its ends to the star. */
function drawBow(c: Canvas, { bent, bow, aim }: Stance, beat: number): void {
  DRAWN.forEach((drawn, y) => {
    const far = Math.abs(y - AIM_Y);
    if (far > bow * 11) return;
    const color = mix(BOW, WHITE, passing(beat, STAR_AT - 0.03 * far));
    const x = Math.round(lerp(RESTING[y], drawn, bent));
    // Two pixels wide, so that the curve has no gaps, but not at his fist.
    for (const side of far > 1 ? [0, 1] : [0]) c.paint(x + side, y + downAt(GRIP_X, aim), color);
  });
}

/** The arrow of light, and the star on it. The wave runs on through its halo. Without an arrow, there is a spark in his hand. */
function drawArrow(c: Canvas, { arrow, hand, star, aim }: Stance, p: number, beat: number): void {
  const from = lerp(STRING_X, CHEEK_X, hand);
  for (let x = Math.round(from); x <= Math.round(lerp(from, TIP_X, arrow)); x++) {
    const y = AIM_Y + downAt(x, aim);
    const flow = 0.55 + 0.9 * loopNoise(x * 0.6 - p * 90, 0, p, 6);
    const halo = mix(dim(HALO, flow), COLORS.V, passing(beat, lerp(CHEEK_AT, STAR_AT, (x - CHEEK_X) / (GRIP_X - CHEEK_X))));
    // It does not cover the lines on him.
    if (x > CHEEK_X + 2 && x < GRIP_X + 3)
      for (const side of [-1, 1]) if (Math.max(...c.at(x, y + side).c) < 0.65) c.paint(x, y + side, halo);
    c.paint(x, y, x > GRIP_X + 3 ? HALO : WHITE);
  }
  if (arrow < 1) return;
  c.each((x, y) => {
    const inside = star - starry(x - GRIP_X, 1.5 * (y - AIM_Y - downAt(GRIP_X, aim)));
    if (inside > 0) c.paint(x, y, STARLIGHT(0.25 + 0.4 * inside), clamp(inside));
  });
}

/** The archer with his bow and his arrow, `t` seconds after the start of the loop. */
function archer(t: number, stance: Stance): Canvas {
  const p = t / LOOP_S;
  const beat = fract(p * BEATS);
  const him = man(stance);
  crackle(him, p, beat);
  drawBow(him, stance, beat);
  drawArrow(him, stance, p, beat);
  return him;
}

/** How much the star grows with each beat, `t` seconds after the start of the loop. */
const flare = (t: number) => 1.6 * flash(wrap(t - STAR_AT * BEAT_S, BEAT_S), 0.45);

// ---- the web

interface Branch {
  k: number;
  points: Point[];
}
const branch = (k: number, ...points: Point[]): Branch => ({ k, points });
/** The branches of the web: how bright each one is, and its way from him to the outside. */
const WEB = [
  branch(1, [10, 5], [8, 6.5], [6.5, 4.5], [3.5, 7.5], [2, 6.5], [-1, 9.5]),
  branch(0.8, [10.5, 2.5], [8.5, 3], [6.5, 0.5], [4, 2], [1.5, -1]),
  branch(0.6, [6.5, 4.5], [4, 2]),
  branch(0.6, [2, 6.5], [0.5, 4], [-1, 3]),
  branch(0.9, [12.5, 13], [10, 10.5], [8.5, 12], [5.5, 10], [3.5, 7.5]),
  branch(0.7, [10, 10.5], [9.5, 8.5], [8, 6.5]),
  branch(0.8, [8.5, 12], [6, 15.5]),
  branch(0.8, [5.5, 10], [3, 13], [1, 11.5], [-1, 14]),
  branch(0.6, [3, 13], [3.5, 15.5]),
  branch(0.5, [17.5, 1], [15, 1], [14, -1]),
  branch(0.6, [26, 1.5], [28.5, 1], [30, -1]),
  branch(0.7, [39.5, 1.5], [42, 1.5], [43.5, -1]),
  branch(0.5, [42, 1.5], [45, 2.5], [49, 0.5]),
  branch(1, [35, 15.5], [37.5, 12.5], [39.5, 11.5], [41, 9], [43, 8.5], [45.5, 7]),
  branch(0.9, [39.5, 11.5], [42.5, 13.5], [45, 11], [47.5, 12], [51, 10]),
  branch(0.6, [42.5, 13.5], [44, 16]),
];
/** The web is teal at the top, and yellow green below. */
const GREEN = ramp("#000000", "#0A3410", "#3C9410", "#A4E418", "#F4FF90");
const TEAL = ramp("#000000", "#062A30", "#0E7070", "#48D0B0", "#D0FFE8");
/** The column where the web and the dark behind it end. */
const WEB_END = 51;
/** The light of the web: it is behind him, so he is brighter. */
const CALM = 0.7;

/** How far a point is from a line through `points`, and how far along the line the nearest place is. */
function nearest(points: Point[], x: number, y: number): { off: number; along: number } {
  let best = { off: Infinity, along: 0 };
  let before = 0;
  points.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = points[i];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const at = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / length ** 2);
    const off = Math.hypot(x - lerp(x0, x1, at), y - lerp(y0, y1, at));
    if (off < best.off) best = { off, along: before + at * length };
    before += length;
  });
  return best;
}

/** How much of the web's light a pixel gets: none next to him, so that he always stands in dark air. */
function airAt(him: Canvas, x: number, y: number): number {
  let near = 0;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const share = Math.max(Math.abs(dx), Math.abs(dy)) < 2 ? 1 : 0.5;
      near = Math.max(near, him.at(x + dx, y + dy).a * share);
    }
  return 1 - near;
}

/**
 * The web around him, the dark behind it, and the platform that he stands on, `t` seconds after the start of the loop.
 * `lit` is the share of its light that a pixel shows.
 */
function drawWeb(c: Canvas, him: Canvas, t: number, lit: (x: number, y: number) => number): void {
  const p = t / LOOP_S;
  const shake = (v: number, n: number, axis: number) => v + 0.9 * (loopNoise(n, axis, p, 8) - 0.5);
  const branches = WEB.map(({ k, points }, n) => ({
    k: k * (0.5 + 0.7 * loopNoise(n * 7.3, 0, p, 12)),
    points: points.map(([x, y], i): Point => [shake(x, n * 5.1 + i, 3), shake(y, n * 5.1 + i, 9)]),
  }));
  c.each((x, y) => {
    const cover = clamp((WEB_END - x) / 4 + 0.5);
    const end = clamp((WEB_END - x) / 5);
    let light = 0;
    let rim = 0;
    branches.forEach(({ k, points }, n) => {
      const { off, along } = nearest(points, x + 0.5, y + 0.5);
      const pulse = bump(fract(p * BEATS + hash(n, 3) + along / 24) * 24, 12, 1.6);
      light = Math.max(light, (k + 0.7 * pulse) * Math.max(clamp(1.15 - off), 0.42 * Math.exp(-off / 1.6)));
      rim = Math.max(rim, clamp(2.2 - off));
    });
    light *= 0.9 * end * lerp(0.55, 1, smooth((y - 1) / 4));
    const glow = 0.3 * cover * bump(y, 8, 3.4) * (0.5 + noise(x * 0.12 + 3, y * 0.8, 2));
    const k = Math.max(light, glow) * lit(x, y);
    c.paint(x, y, BLACK, Math.max(cover, 0.85 * rim * end));
    c.light(x, y, mix(GREEN(k), TEAL(k), clamp((4.5 - y) / 4)), airAt(him, x, y));
    const platform = 0.3 + 0.3 * bump(x, 23, 12) + 0.35 * loopNoise(x * 0.35, 5, p, 10);
    if (y === H - 1) c.light(x, y, GREEN(platform * clamp((WEB_END - 3 - x) / 7) * lit(x, y)));
  });
}

// ---- lightning

const BOLT_S = 0.2;
/** A flash of lightning. It lights up, jumps to another way, and cools down through the colours of `glow`. */
function lightning(c: Canvas, from: Point, to: Point, seed: number, age: number, glow = GREEN, halo = 1.6): void {
  if (age < 0 || age > BOLT_S) return;
  const jumped = Number(age >= 0.06);
  const heat = 1 - (jumped ? (age - 0.06) / 0.14 : age / 0.12);
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.round(length / 2.6));
  const points = Array.from({ length: steps + 1 }, (_, i): Point => {
    const aside = i === 0 || i === steps ? 0 : (4.5 * (hash(seed, i, jumped) - 0.5)) / length;
    return [from[0] + (dx * i) / steps - dy * aside, from[1] + (dy * i) / steps + dx * aside];
  });
  c.each((x, y) => {
    const { off } = nearest(points, x + 0.5, y + 0.5);
    const core = clamp(1.1 - off) * heat;
    if (core > 0.25) c.paint(x, y, mix(glow(0.3 + heat), WHITE, clamp(2 * heat - 0.8)), clamp(2.5 * core));
    else c.light(x, y, glow(0.75 * heat * Math.exp(-off / halo)));
  });
}

/** The web feeds the star: lightning jumps over the dark between them. */
function feed(c: Canvas, seed: number, age: number): void {
  lightning(c, [45, -1], [GRIP_X + 0.5, AIM_Y + 0.5], seed, age, STARLIGHT, 0.8);
  lightning(c, [43, 9], [GRIP_X + 0.5, AIM_Y + 0.5], seed + 1, age, STARLIGHT, 0.8);
}

// ---- intro: lightning strikes. It draws him line by line, from his boots to his fist, and the arrow ignites last.

const INTRO_S = 1.1;
/** Where the first lightning strikes, between his boots. */
const GROUND: Point = [22, H];
/** The first beat brings the light into the arrow. */
const IGNITES = INTRO_S - (1 - CHEEK_AT) * BEAT_S;
const BURNS = IGNITES + 0.13;
/** When the light that draws him comes by: it climbs to his heart, and runs from there to his head, his elbow and his fist. */
const drawnAt = (x: number, y: number) => 0.06 + 0.03 * (y > 9 ? 14 - y : 5 + 0.6 * Math.abs(x - 22) + 0.5 * (9 - y));

/** He is a black shape in the light until he is drawn. A line is white when it is new, and his dark cloth follows it. */
const reveal = (him: Canvas, t: number) =>
  tint(him, (color, x, y) => {
    const age = t - drawnAt(x, y);
    if (isLine(color)) return age < 0 ? BLACK : mix(WHITE, color, smooth((age - 0.05) / 0.15));
    return age < 0.06 ? BLACK : color;
  });

// ---- loop: a statue with a storm inside.

/** The beat that is stronger than the others: he draws the bow a bit more before it. */
const SURGE = (3 + STAR_AT) * BEAT_S;
const PULL = track(easeOut, [3.1, 0], [3.5, 1 / 6], [SURGE, 1 / 6], [SURGE + 0.25, 0]);
/** Now and then he moves his aim by a pixel. */
const AIM = track(easeOut, [0.7, 0], [0.85, 1], [1.9, 1], [2.05, 0], [2.4, 0], [2.55, -1], [3.1, -1], [3.25, 0]);
/** Lightning far from him: when, from where, and to where. */
const STORM: [at: number, from: Point, to: Point][] = [
  [0.4, [8, -1], [2, H]],
  [1.55, [49, H], [40, 7]],
  [2.75, [0, 2], [8, H]],
  [4.75, [7, -1], [1, 12]],
];

// ---- hit: he turns white, is thrown back, and his bow breaks. Then lightning puts him together again.

const HIT_S = 0.7;
const BEFORE = STRIKE.t - FRAME;
const MENDED = 0.32;
const NEW_ARROW = 0.44;
/** How far his head and his boots are thrown back, in pixels, and how far his arm is thrown up. */
const LEAN = track(easeOut, [BEFORE, 0], [STRIKE.t + 0.1, 9], [0.24, 10], [MENDED, 9], [0.42, 0]);
const SLIDE = track(easeOut, [BEFORE, 0], [STRIKE.t + 0.1, 2], [MENDED, 2], [0.42, 0]);
const RECOIL = track(easeOut, [BEFORE, 0], [STRIKE.t + 0.1, -4], [MENDED, -3], [0.42, 0]);

/** Leans him back from his boots, and tears him into bands that slip to the side by up to `torn` pixels. */
function throwBack(him: Canvas, t: number, frame: number): void {
  const torn = t < MENDED ? 5 * flash(t - STRIKE.t - FRAME, 0.4) : 0;
  const [lean, slide] = [LEAN(t), SLIDE(t)];
  him.warp((x, y) => [x + lerp(lean, slide, y / (H - 2)) - Math.round(torn * (hash(y >> 1, frame >> 1) - 0.5)), y]);
}

/** All of him glows, his dark cloth too: white from the strike, then colder, and blue when lightning mends him. */
function glow(him: Canvas, t: number): void {
  const heat = clamp(Math.max(1 - (t - STRIKE.t) / 0.3, t < MENDED ? 0.3 : 0, 0.5 - Math.abs(t - MENDED - 0.08) / 0.18));
  tint(him, (color) => mix(color, COLD(Math.max(heat, 0.8 * Math.max(...color))), clamp(4 * heat)));
}

/** The two halves of his bow tumble off to the left, `t` seconds after the strike. */
function brokenBow(c: Canvas, t: number): void {
  const age = t / 0.42;
  if (age < 0 || age > 1) return;
  for (const [side, length, y0] of [[-1, 5, 2], [1, 9, 9]]) {
    const turn = TAU / 4 + side * 5.5 * t;
    const [x, y] = [lerp(35, 5, easeOut(t / 0.6)), y0 + side * 4 * age + 14 * age * age];
    for (let at = -length / 2; at <= length / 2; at += 0.5)
      c.paint(x + at * Math.cos(turn), y + at * Math.sin(turn), STARLIGHT(1.1 - 0.5 * age), clamp(3 - 3 * age));
  }
}

/** Shards of the bow, from where it was, and sparks of the arrow. They fly off to the left. */
function splinters(c: Canvas, t: number): void {
  for (let i = 0; i < 40; i++) {
    const life = 0.25 + 0.3 * hash(i, 13);
    const ofBow = i % 2 === 0;
    const row = (i >> 1) % DRAWN.length;
    const [x0, y0] = ofBow ? [DRAWN[row], row] : [lerp(CHEEK_X, TIP_X, hash(i, 14)), AIM_Y];
    const [dx, dy] = [-20 - 38 * hash(i, 12), (y0 - STRIKE.y) * 0.8 + 18 * (hash(i, 15) - 0.5)];
    // Each is a short line: where it is, and where it was a moment ago.
    for (const ago of [0.024, 0.012, 0]) {
      const age = t - ago;
      if (age < 0 || age > life) continue;
      const far = easeOut(age / 0.6);
      const color = ofBow ? STARLIGHT(1.1 - 0.7 * Math.sqrt(age / life) - 8 * ago) : COLD(1.1 - 0.5 * (age / life) - 14 * ago);
      c.paint(x0 + dx * far, y0 + dy * far + 30 * age * age, color, clamp(3 - (3 * age) / life));
    }
  }
}

// ---- fire: the arrow takes all the light with it, and pierces the run. Then lightning brings him the next one.

const FIRE_S = 1.15;
const LOOSE = FRAME;
const IMPACT = 4 * FRAME;
const BURNS_OUT = 0.42;
const NEXT = 0.5;
/** His hand stays back for a moment, and then goes to the string. */
const HAND = track(easeOut, [LOOSE, 1], [LOOSE + 0.06, 1.17], [0.22, 1.1], [NEXT - 0.03, 0]);
/** How far he has drawn the next arrow. He is ready when the beat reaches the star. */
const redrawn = (t: number) => smooth(span(t, NEXT + 0.04, FIRE_S - (1 - STAR_AT) * BEAT_S));

/** Takes a share of the light out of him, so that he gets cold. */
const cool = (him: Canvas, k: number) => tint(him, (color) => mix(color, COLD(Math.max(...color) * (1 - 0.8 * k)), clamp(2 * k)));

/** The arrow in the air, larger than on the bow. */
const FLYING = sprite(`
vvvv...........WW.....
.vvvv...........WWW...
..wWWWWWWWWWWWWWWWWWWW
.vvvv...........WWW...
vvvv...........WW.....
`, { v: hex("#7A30FF"), w: hex("#D8B8FF"), W: WHITE });
/** Where it goes through the run, and the column of its tip then. */
const HIT_X = 60;
const HIT_Y = 6.5;
const STUCK_X = 68;
/** How long it takes to swing up and down once, when it is stuck. */
const SWING_S = 0.108;

/** The arrow flies, sticks in the run and quivers, and burns out from its feathers to its tip. */
function loosed(c: Canvas, t: number): void {
  if (t < LOOSE) return;
  const flown = clamp(t / IMPACT);
  const tail = Math.round(lerp(TIP_X, STUCK_X, flown)) - FLYING.w + 1;
  const top = Math.round(lerp(AIM_Y, HIT_Y, flown)) - 2;
  const trail = flash(t - LOOSE, 0.3);
  c.fill(line(GRIP_X + 2, AIM_Y + 0.5, tail + 3, top + 2.5, 1), mix(COLORS.v, COLORS.V, trail), trail);
  const swing = 4.5 * Math.cos((TAU * (t - IMPACT)) / SWING_S) * flash(t - IMPACT, 0.6);
  const burnt = lerp(-8, FLYING.w, span(t, BURNS_OUT, BURNS_OUT + 0.12));
  // It comes out of the bow, and bends where it is not held.
  for (let x = Math.max(0, GRIP_X + 1 - tail); x < FLYING.w; x++) {
    const bend = Math.round(swing * clamp((HIT_X - tail - x) / 14) ** 2);
    const heat = clamp((x - burnt) / 8);
    for (let y = 0; y < FLYING.h; y++) {
      const color = FLYING.at(x, y);
      if (color) c.paint(tail + x, top + y + bend, mix(COLORS.v, color, heat), 3 * heat);
    }
  }
}

/** The lights of the run fly apart in shreds: where each is from, how far it flies, and how long it glows. */
const SHREDS = Array.from({ length: 45 }, (_, i) => {
  const [x, y] = [lerp(47, W, hash(i, 31)), 3.2 * (i % 5) + 1.6];
  const far = (4 + 14 * hash(i, 33)) / Math.hypot(x - HIT_X, y - HIT_Y);
  return { x, y, dx: far * (x - HIT_X), dy: far * (y - HIT_Y), life: 0.2 + 0.14 * hash(i, 34), color: LIGHTS[i % 5] };
});

/** What the arrow does to the run, `t` seconds after it hits: a burst, shreds that fly and fall, and rings of shock, seen from the side. */
function pierce(c: Canvas, t: number): void {
  if (t < 0) return;
  for (const { x, y, dx, dy, life, color } of SHREDS) {
    if (t > life) continue;
    // Each is a short line: where it is, and where it was a moment ago.
    for (const ago of [0.05, 0.035, 0.02, 0]) {
      const age = Math.max(t - ago, 0);
      const out = easeOut((age + FRAME) / 0.3);
      c.paint(x + dx * out, y + dy * out + 70 * age * age, dim(color, (1.8 - 20 * ago) * (1 - t / life)), 4 - (4 * t) / life);
    }
  }
  for (const [swings, k] of [[0, 2.6], [1, 2], [2, 1.5]]) {
    const age = t - swings * SWING_S;
    const ring: Shape = (x, y) => 0.7 * Math.abs(Math.hypot((x - HIT_X) / 0.45, y - HIT_Y) - 2 - 60 * age) - 0.4;
    if (age >= 0) c.glow(ring, STARLIGHT(0.75 - 2.5 * age), k * flash(age, 0.35));
  }
  const size = 10 * flash(t, 0.2);
  c.each((x, y) => {
    const inside = size - starry(x - HIT_X, y - Math.floor(HIT_Y));
    if (inside > 0) c.paint(x, y, STARLIGHT(0.3 + 0.35 * inside), inside);
  });
}

const scene: Scene = {
  over: true,
  intro: part(INTRO_S, (c, _p, t) => {
    const loop = t - INTRO_S;
    const him = archer(loop, {
      ...READY,
      bow: span(t, 0.42, IGNITES),
      arrow: easeOut(span(t, IGNITES, BURNS)),
      star: READY.star + flare(loop) + 4 * flash(t - BURNS, 0.4),
    });
    reveal(him, t);
    drawWeb(c, him, loop, (x, y) => {
      // The light of the first lightning runs out from where it strikes.
      const since = t - 0.03 - Math.hypot(0.7 * (x - GROUND[0]), y - GROUND[1]) / 110;
      return clamp(since / 0.06) * (CALM + 2 * flash(since, 0.4));
    });
    c.draw(him);
    lightning(c, [25, -1], GROUND, 3, t, GREEN, 3.5);
    lightning(c, [6, -1], [11, H], 4, t - 0.1);
    lightning(c, [44, -1], [39, H], 8, t - 0.2);
    feed(c, 30, t - BURNS + 0.03);
  }),
  loop: part(LOOP_S, (c, _p, t, frame) => {
    const strain = PULL(t);
    const surge = flash(t - SURGE, 0.5);
    const him = archer(t, {
      ...READY,
      // The ends of the bow tremble.
      bent: 1 + strain * (1 + 1.2 * (hash(frame >> 1) - 0.5)),
      hand: 1 + strain,
      star: READY.star + flare(t) + 2.5 * surge,
      aim: AIM(t),
    });
    drawWeb(c, him, t, () => CALM + 0.5 * surge);
    c.draw(him);
    STORM.forEach(([at, from, to], i) => t > at && lightning(c, from, to, i + 20, t - at + 0.03));
    feed(c, 32, t - SURGE + 0.03);
  }),
  hit: part(HIT_S, (c, _p, t, frame) => {
    const struck = t >= STRIKE.t;
    const him = archer(t - HIT_S, {
      ...READY,
      bow: struck ? span(t, NEW_ARROW - 0.1, NEW_ARROW) : 1,
      arrow: struck ? easeOut(span(t, NEW_ARROW, NEW_ARROW + 0.06)) : 1,
      star: READY.star + (struck ? 3 * flash(t - NEW_ARROW - 0.06, 0.2) : 2),
      aim: RECOIL(t),
    });
    if (struck) {
      throwBack(him, t, frame);
      glow(him, t);
    }
    drawWeb(c, him, t - HIT_S, () => lerp(0.3, CALM, easeIn(span(t, 0.2, 0.55))));
    brokenBow(c, t - STRIKE.t);
    splinters(c, t - STRIKE.t);
    c.draw(him);
    lightning(c, [4, -1], [16, 6], 5, t - MENDED);
    lightning(c, [43, -1], [26, 6], 6, t - MENDED - 0.04);
  }),
  fire: part(FIRE_S, (c, _p, t) => {
    const loose = t >= LOOSE;
    const light = loose ? lerp(0.35, 1, smooth(span(t, 0.15, 0.6))) : 1.3;
    const him = archer(t - FIRE_S, {
      ...READY,
      bent: loose ? redrawn(t) + 0.8 * Math.cos((t - LOOSE) * 70) * flash(t - LOOSE, 0.45) : 1,
      hand: t < NEXT ? HAND(t) : redrawn(t),
      arrow: loose && t < NEXT ? 0 : 1,
      star: READY.star + (loose ? flare(t - FIRE_S) + 3 * flash(t - NEXT, 0.3) : 3),
    });
    cool(him, clamp(1 - light));
    const dark = t < IMPACT ? 0 : 1 - smooth(span(t, 0.52, 0.85));
    c.shade((x) => [0, 0, 0, dark * smooth(span(x, 34, 46))]);
    pierce(c, t - IMPACT);
    drawWeb(c, him, t - FIRE_S, () => CALM * light);
    c.draw(him);
    lightning(c, [44, -1], [GRIP_X + 0.5, AIM_Y + 0.5], 9, t - NEXT + 0.03);
    loosed(c, t);
    const jolt = Math.round(2 * Math.cos((t - IMPACT) * 90) * flash(t - IMPACT, 0.15));
    c.warp((x, y) => [clamp(x - jolt, 0, W - 1), y]);
  }),
};

export default scene;
