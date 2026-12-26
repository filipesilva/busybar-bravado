// Sure Gamble, as in the core set: a hand with red nails holds up a fan of dark cards, and two pale eyes look at you.
// Lady Luck is the big ring on her middle finger: it charges, it flashes, and the cards are no longer the same. Then she winks.
import { type Canvas, type Point, type Rgb, WHITE, add, box, circle, dim, hex, mix, ramp, turned } from "./lib/canvas.ts";
import { TAU, bump, clamp, flash, fract, hash, lerp, loopNoise, smooth, span, track, wrap } from "./lib/math.ts";
import { type Scene, part } from "./lib/scene.ts";

const LOOP_S = 32;
/** The show, once in the loop, in seconds: she looks at her cards, the ring flashes, she looks at you, and winks. */
const FLASH = 3.4;
const CAUGHT = 3.95;
const WINK = 4.5;
/** Small things in between, so that she is calm on the table during a game, but never looks frozen. */
const BLINKS = [0.6, 8.2, 14.2, 21, 28.4];
const SMILE = 17;
const DRUMS = [17.4, 17.94, 26];
const PULSES = [12.4, 24];
const SHEENS = [0, 19.5];
/** The ring charges for this long before it flashes. */
const CHARGE_S = 1.3;

/** In the intro there is only the ring, until it flashes. Its light runs over her face, and she opens her eyes. */
const INTRO_S = 1.5;
const FIRST_FLASH = 0.42;
const WAKE = 0.78;

/** Pixels in a second: how fast the light of the ring runs over the picture. */
const PULSE = 95;

const SKIN = ramp("#140208", "#500C10", "#AC301C", "#F47044", "#FFAC80", "#FFD0AC", "#FFF0E0");
/** The same skin, in the light of the ring. */
const COLD = ramp("#000208", "#001828", "#004468", "#0890C0", "#28D0F8", "#90F0FF", "#D8FCFF");
const STEEL = ramp("#010102", "#0C1013", "#2A3238", "#6E8490", "#D4ECF8", "#FFFFFF");
const CYAN = hex("#10D8FF");
/** The cards: their pale edge, the lacquer of their back, and the silver ornament on it. */
const EDGE = ramp("#040404", "#2A2622", "#6E6860", "#C4BCB0", "#FFFAF2");
const LACQUER = ramp("#040303", "#1C1714", "#3E342D", "#80705F", "#E8DCCC");
const LACE = hex("#94B4B8");
const NAIL = ramp("#200006", "#74040E", "#C40C1A", "#FF4A40", "#FFC8B8");
const INK = hex("#030002");
const IRIS = [hex("#7C8800"), hex("#FAFF80")] as const;
const EYEBALL = hex("#FFF4E8");
const HAIR = hex("#6A3018");

/** A soft line through points, from left to right: the y for an x. */
const curve = (...points: Point[]) => (x: number): number => {
  const next = points.findIndex(([px]) => px > x);
  if (next <= 0) return points.at(next)![1];
  const slope = (i: number) => {
    const [a, b] = [points[Math.max(i - 1, 0)], points[Math.min(i + 1, points.length - 1)]];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const [[x0, y0], [x1, y1]] = [points[next - 1], points[next]];
  const [wide, t] = [x1 - x0, (x - x0) / (x1 - x0)];
  return lerp(y0, y1, smooth(t)) + wide * t * (1 - t) * ((1 - t) * slope(next - 1) - t * slope(next));
};

/** What moves in the picture. */
interface Pose {
  /** Seconds in the loop. */
  t: number;
  /** Seconds since the ring flashed. Before that, less than 0. */
  since: number;
  /** It is dark, until the light of the ring has passed. */
  dark: boolean;
  /** For her eye on the left and the one on the right: how far it is open, and how far the brow is up. */
  open: Point;
  brows: Point;
  /** How far her eyes look away from you. */
  gaze: Point;
}

const RING = { x: 15.8, y: 13.8, r: 2.9 };
const fromRing = (x: number, y: number) => Math.hypot(x - RING.x, y - RING.y);
/** The ring glows a little, and now and then a little more. */
const idle = (t: number) => PULSES.reduce((sum, at) => sum + 0.08 * bump(t, at, 0.6), 0.05);
/** How much the ring glows when it charges, and after the flash. */
const charge = (since: number) => (since < 0 ? span(since, -CHARGE_S, 0) ** 1.5 : flash(since, 1.4));
/**
 * How much of its light falls on a point. Before the flash it shines on what is close. Then a band of light runs over
 * everything, and leaves a glow on what faces the ring.
 */
function ringlight(since: number, x: number, y: number, facing = 1): number {
  const far = fromRing(x, y);
  const close = charge(since) * Math.exp(-Math.max(far - RING.r, 0) / 2.5);
  const late = since - far / PULSE;
  return Math.max(close, smooth(late / 0.04) * Math.max(1 - smooth((late - 0.08) / 0.1), 0.7 * facing * flash(late, 1)));
}
/** How much warm light of the room falls on a point. */
const roomlight = ({ since, dark }: Pose, x: number, y: number) => (dark ? smooth((since - fromRing(x, y) / PULSE) / 0.25) : 1);
/** Something in the warm light of the room, and in the cold light of the ring. */
const lit = (color: Rgb, tone: number, warm: number, cold: number): Rgb =>
  add(dim(color, warm * (1 - clamp(cold)) ** 3), COLD(tone), clamp(cold));
const skin = (tone: number, warm: number, cold: number): Rgb => lit(dim(SKIN(tone), 0.65), tone, warm, cold);

/** The ring is a dome of dark steel. The light of the room is one bright spot on it, and what is cut into it glows. */
function ringAt(x: number, y: number, pose: Pose): Rgb | null {
  const [across, down] = [(x - RING.x) / RING.r, (y - RING.y) / RING.r];
  const far = Math.hypot(across, down);
  if (far > 1) return null;
  const height = Math.sqrt(1 - far ** 2);
  const body = 0.36 * clamp(0.75 * height - 0.45 * across - 0.45 * down);
  const spot = 0.9 * bump(Math.hypot(across + 0.36, down + 0.44), 0, 0.26);
  const rim = 0.5 * bump(far, 0.84, 0.13) * clamp(0.7 * across + 0.7 * down);
  const visor = bump(down - 0.3 * across ** 2, 0.12, 0.09);
  const ribs = 0.42 * height * bump(fract(across / 0.56), 0.5, 0.22) * smooth((down - 0.24) / 0.1);
  const steel = dim(STEEL(0.06 + body + spot + rim + ribs - 0.3 * visor), roomlight(pose, x, y));
  const glow = charge(pose.since);
  // A point of light runs around its edge, faster and faster.
  const behind = wrap(TAU * 3 * span(pose.since, -CHARGE_S, 0) ** 2 - Math.atan2(down, across), TAU);
  const spark = pose.since < 0 ? Math.min(4 * glow, 1.5) * bump(far, 0.78, 0.17) * (Math.exp(-behind / 0.8) + bump(behind, 0, 0.3)) : 0;
  const light = Math.max(glow, idle(pose.t)) * height * (1.2 * visor + 1.3 * glow) + spark;
  return add(steel, mix(CYAN, WHITE, 0.5 * Math.max(glow, spark)), light);
}

/** Her fingers: the tip, how far they lean on the way down, how thick they are, and when they drum. The first is in front. */
const FINGERS = [
  { x: 16, tip: 4.6, lean: 0, thick: 0.92, taps: 0.24 },
  { x: 13, tip: 5.7, lean: -0.14, thick: 0.92, taps: 0.36 },
  { x: 21.6, tip: 9, lean: 0.1, thick: 0.8, taps: 0 },
  { x: 19, tip: 5.5, lean: 0.08, thick: 0.92, taps: 0.12 },
];
/** Half the width of a finger and of its nail, from the tip down. */
const FLESH = curve([1, 0], [1.9, 1.05], [3.8, 1.38], [6, 1.42], [8.5, 1.62], [11, 1.72], [16, 2.05]);
const POLISH = curve([0, 0], [0.9, 0.65], [2, 0.95], [2.9, 0.75], [3.4, 0]);

/** Where a point is on each finger: how far from its middle, how far down from its tip, and how wide finger and nail are there. */
const onFingers = (x: number, y: number, t: number) =>
  FINGERS.map(({ x: middle, tip, lean, thick, taps }) => {
    const tap = DRUMS.reduce((sum, at) => sum + bump(t, at + taps, 0.07), 0);
    const down = y - tip - 1.3 * tap;
    return { side: x - middle - lean * down, down, flesh: thick * FLESH(down), nail: down > 0 ? thick * POLISH(down) : 0 };
  });

function handAt(x: number, y: number, pose: Pose): Rgb | null {
  const [warm, cold] = [roomlight(pose, x, y), ringlight(pose.since, x, y)];
  // The skin is darker next to the ring, and next to a finger in front of it.
  const near = 0.25 * Math.exp(-Math.max(fromRing(x, y) - RING.r, 0) / 0.8);
  let close = 0;
  const fingers = onFingers(x, y, pose.t);
  for (const { side, down, flesh, nail } of fingers) {
    if (Math.abs(side) < nail) {
      const shine = bump(side, -0.4, 0.3) * bump(down, 1.5, 0.55);
      return lit(NAIL(0.46 - 0.2 * side + 0.45 * shine - 0.5 * close), 0.4, warm, cold);
    }
    if (Math.abs(side) >= flesh) {
      if (down > 3) close = Math.max(close, Math.exp((flesh - Math.abs(side)) / 0.8));
      continue;
    }
    const s = side / flesh;
    const round = 0.58 * clamp(0.88 * Math.sqrt(1 - s * s) - 0.45 * s);
    const joint = 0.06 * bump(down, 4.4, 1.2) - 0.1 * bump(down, 6.2, 0.6);
    return skin(0.32 + round + joint - 0.12 * smooth((down - 6) / 8) - near - 0.45 * close, warm, cold);
  }
  // Between the first three it is dark, but it is still skin.
  const [, left, , right] = fingers;
  if (left.side < 0 || right.side > 0 || y < 9) return null;
  const gap = Math.min(...fingers.map(({ side, flesh }) => Math.abs(side) - flesh));
  return skin(0.06 + 0.26 * Math.exp(-gap / 0.4) - near, warm, cold);
}
/** How much light the hand leaves for the cards behind it. Its shadow falls to the right, and down. */
function shade(x: number, y: number, t: number): number {
  const far = onFingers(x - 0.8, y - 0.6, t).map(({ side, down, flesh, nail }) =>
    Math.hypot(Math.max(Math.abs(side) - Math.max(flesh, nail), 0), Math.min(down, 0)));
  return smooth(Math.min(...far) / 2);
}

/** The cards turn around a point below the screen. `most` is how far one can lean: further, and it is over her eye. */
const FAN = { x: 16, y: 18, half: 5.5, most: 1 };
/** Each card: how far it leans, how far it reaches, and when it comes up, because she looks at it. The first is in front. */
const CARDS: { lean: number; reach: number; lifts?: number[] }[] = [
  { lean: -0.1, reach: 18 },
  { lean: -0.7, reach: 16.8, lifts: [1.05, 11.25] },
  { lean: 0.46, reach: 17, lifts: [1.83, 23.35] },
  { lean: 0.96, reach: 15.2 },
];

/** The ornament of a card, from 0 to 1: a crest, and two scrolls that open downwards from it. */
function lace(across: number, down: number): number {
  const crest = bump(Math.hypot(across, (down - 2.6) / 1.4), 0, 0.8);
  const wide = 2.5 * Math.sin(Math.PI * span(down, 2.2, 14) ** 0.85);
  return Math.max(crest, 0.42 * bump(Math.abs(across) - wide, 0, 0.6) * span(down, 2, 3));
}

function cardsAt(px: number, y: number, pose: Pose): Rgb | null {
  const { t, since } = pose;
  // After the flash the cards are in many places at once, until they settle in one.
  const wild = since > 0 ? 1 - span(since, 0.05, 0.4) : 0;
  const tick = Math.floor(since * 16);
  const x = px + Math.round(wild * (9 * hash(Math.floor(y / 3), tick, 1) - 1));
  const breath = 1 + 0.03 * Math.sin((TAU * 8 * t) / LOOP_S);
  let shadow = 1;
  for (const [i, { lean, reach, lifts = [] }] of CARDS.entries()) {
    const angle = Math.min(lean * breath + 0.7 * wild * (hash(i, tick, 2) - 0.5), FAN.most);
    const [across, below] = turned(x - FAN.x, y - FAN.y, angle);
    const up = lifts.reduce((sum, at) => sum + 2 * smooth((t - at) / 0.2) * (1 - smooth((t - at - 0.6) / 0.25)), 0);
    const down = reach + up + below;
    const inside = 0.6 - box(0.6 - FAN.half, 0.6, FAN.half - 0.6, 60)(across, down);
    if (inside < 0) {
      shadow = Math.min(shadow, smooth((-inside - 0.6) / 2.4));
      continue;
    }
    const warm = roomlight(pose, x, y) * lerp(0.04, 1, shadow) * lerp(0.1, 1, shade(x, y, t));
    const cold = ringlight(since, x, y) * lerp(0.2, 1, shadow);
    // Now and then a sheen runs over the cards.
    const sheen = SHEENS.reduce((sum, at) => sum + 0.12 * bump(x - y, 11 * (t - at) - 20, 5), 0);
    // The light of the room is on the two corners, and more on the left one.
    const corner = (way: number) => Math.exp(-Math.hypot(way * across - FAN.half, down) / 5);
    const light = Math.max(corner(-1), 0.7 * corner(1));
    const rim = 1 - smooth((inside - 0.7) / 0.6);
    const edge = EDGE(0.5 + 0.44 * light + sheen);
    const silver = lace(across, down);
    const lacquer = LACQUER(0.18 + smooth((inside - 0.9) / 1.1) * (0.17 + 0.42 * light ** 2) - 0.2 * smooth((down - 1.5) / 9) + sheen);
    const back = add(lacquer, LACE, (1.6 + 0.9 * light + 5 * sheen) * silver);
    return add(dim(mix(back, edge, rim), warm), CYAN, (0.12 + 0.6 * rim + 1.2 * silver) * cold);
  }
  return null;
}

/** Her face is mirrored around this column. `u` is the distance from it, and each curve gives a row for a `u`. */
const NOSE = 51.5;
/** The corners of an eye, and the tip of its wing of lashes. */
const EYE = { inner: 4.2, outer: 15.2, tip: 19 };
/** The lashes of the upper lid, from their top to the edge of the lid, when the eye is open and when it is shut. */
const OPEN = {
  top: curve([4.2, 11.2], [6, 8.6], [8, 7.1], [10, 6.5], [13, 6.4], [16, 6.6], [19, 5.8]),
  edge: curve([4.2, 11.8], [6, 10.2], [8, 9.3], [10, 9.05], [12.5, 9.3], [15.2, 10.9], [16.6, 9.2], [19, 6.4]),
};
const SHUT = {
  top: curve([4.2, 12], [7, 12.5], [10, 12.6], [13, 12.1], [16, 11], [19, 10.7]),
  edge: curve([4.2, 12.3], [7, 13.6], [10, 14.2], [13, 13.8], [16, 12.4], [19, 11]),
};
const LOWER = curve([4.2, 11.8], [7, 12.9], [10, 13.2], [13, 12.6], [15.2, 10.9]);
const BROW = {
  from: 3.8, to: 18.2,
  y: curve([3.8, 4.4], [7, 2.9], [10, 1.9], [13, 1.5], [15.5, 2], [18.2, 3.8]),
  wide: curve([3.8, 1.3], [6, 1.9], [10, 1.6], [15, 1.1], [18.2, 0.4]),
};
/** The iris, when she looks at you. */
const GAZE = { u: 10, y: 10.9, r: 3.1, pupil: 1.25 };
/** The teeth of a comb, from 0 to 1: single lashes. */
const comb = (u: number, every: number, shift: number) => 1 - 2 * Math.abs(fract(u / every + shift) - 0.5);

/** The eyeball, seen from the middle of the iris. `shade` is how much light the lashes let through. */
function eyeAt(dx: number, dy: number, shade: number, warm: number, cold: number): Rgb {
  const glint = 0.5 + 0.5 * clamp(cold);
  if (Math.max(Math.abs(dx + 1), Math.abs(dy + 0.9)) < glint) return mix(dim(WHITE, 0.6 + 1.1 * warm), dim(CYAN, 1.8), clamp(cold));
  const far = Math.hypot(dx, dy);
  if (far < GAZE.pupil) return INK;
  if (far > GAZE.r) return lit(dim(EYEBALL, 0.8 * shade), 0.7 * shade, warm, cold);
  const color = mix(mix(...IRIS, smooth((dy + 1.2) / 2.4)), mix(CYAN, WHITE, 0.3), 0.7 * clamp(cold));
  return dim(color, (far > GAZE.r - 0.5 ? 0.5 : 1.15) * lerp(0.2, 1, shade));
}

function faceAt(x: number, y: number, pose: Pose): Rgb | null {
  const [dx, u] = [x - NOSE, Math.abs(x - NOSE)];
  const [eye, way] = dx < 0 ? [0, -1] : [1, 1];
  const [open, warm] = [pose.open[eye], roomlight(pose, x, y)];
  const edge = lerp(SHUT.edge(u), OPEN.edge(u), open) + (1 - open) * 1.3 * comb(u, 2.2, 0.3) * span(u, 8, 10);
  const top = lerp(SHUT.top(u), OPEN.top(u), open) - open * 0.9 * comb(u, 2.4, 0.1) * span(u, 12, 14);
  if (u > EYE.inner && u < EYE.tip && y > top && y < edge) return INK;
  if (u > 12 && u < 17 && y > LOWER(u) && y < LOWER(u) + 0.3 + 1.5 * comb(u, 2, 0.25)) return INK;
  const cold = ringlight(pose.since, x, y, facing(dx, y));
  if (u > 19 - 0.25 * Math.max(3 - y, 0) ** 1.3) {
    const strand = bump(x + y * 0.1, NOSE - 20.8, 0.5);
    return lit(dim(HAIR, strand), 0.5 * strand, warm, cold * strand);
  }
  if (u > BROW.from && u < BROW.to && Math.abs(y - BROW.y(u) + pose.brows[eye]) < BROW.wide(u) / 2) return INK;
  if (u > EYE.inner && u < EYE.outer && y >= edge && y < LOWER(u)) {
    const shade = smooth((y - edge + 0.3) / 1.6) * (1 - 0.4 * smooth((u - 12) / 2.5));
    return eyeAt(dx - way * GAZE.u - pose.gaze[0], y - GAZE.y - pose.gaze[1], shade, warm, cold);
  }
  const lid = u > EYE.inner && u < 17 && y > OPEN.top(u) && y < edge;
  return skin(lid ? lidTone(u, y) : relief(dx, y), warm, cold);
}
/** How light the skin of the upper lid is. It is painted: dark in the crease and at the lashes, with a shine in the middle. */
const lidTone = (u: number, y: number) => {
  const [across, down] = [span(u, EYE.inner, 17), span(y, OPEN.top(u), SHUT.top(u) + 0.8)];
  return lerp(0.72, 0.4 + 0.42 * bump(across, 0.45, 0.25) * bump(down, 0.55, 0.28), Math.sin(Math.PI * across) ** 0.5);
};
/** How light the skin of her face is. The light comes from the left, and from above. */
function relief(dx: number, y: number): number {
  const [right, u] = [dx > 0, Math.abs(dx)];
  const crease = 0.42 * bump(OPEN.top(u) - y, -0.2, 1) * Math.sin(Math.PI * span(u, 4.5, 17)) ** 0.7;
  const below = u > 6 && u < EYE.outer ? 0.45 * bump(y, LOWER(u) + 0.2, 0.4) : 0;
  const temple = right ? 0.5 * smooth((u - 12) / 8) : 0.28 * smooth((u - 14) / 6);
  const nose = (right ? 0.32 : 0.16) * bump(u, 2.9, 1.3) * smooth((y - 5) / 4);
  const bridge = 0.16 * bump(dx, -0.2, 0.9) * smooth((y - 6) / 5);
  const corner = 0.24 * bump(u, 3.9, 0.9) * bump(y, 12.8, 1.2);
  const cheek = 0.16 * bump(u, 9, 4.5) * smooth((y - 14) / 1.5);
  const bone = 0.14 * bump(u, 12.5, 3) * bump(y, 4.4, 1);
  return 0.8 + bridge + corner + cheek + bone - crease - below - temple - nose;
}
/** How much of her face is turned to the ring, from 0 to 1: her temple, and the left sides of her nose and brows. */
const facing = (dx: number, y: number) =>
  clamp(bump(dx, -18, 5) + 0.7 * bump(dx, -2, 1.3) * smooth((y - 5) / 3) + 0.4 * bump(dx, 4.5, 1.2));

function gamble(c: Canvas, pose: Pose): void {
  c.fine(5, (x, y) => ringAt(x, y, pose) ?? handAt(x, y, pose) ?? cardsAt(x, y, pose) ?? faceAt(x, y, pose));
  if (pose.since >= 0) c.glow(circle(RING.x, RING.y, RING.r - 1), CYAN, 2 * flash(pose.since, 0.3), 6);
}

/** Eyes are never quite still. */
const glance = (t: number) => 0.2 * (loopNoise(3, 0, wrap(t / LOOP_S, 1), 12) - 0.5);
/** Her lids are always a little lowered. */
const LIDS = 0.86;
/** How far she looks away, at her cards: from the left one to the right one, and then at the ring. Later only for a moment. */
const AWAY = track(
  smooth, [0.95, 0], [1.05, 1.1], [1.75, 1.1], [1.83, 0.55], [2.35, 0.55], [2.43, 0.95], [CAUGHT, 0.95], [CAUGHT + 0.1, 0],
  [11, 0], [11.1, 1.1], [12, 1.1], [12.1, 0.8], [12.9, 0.8], [13, 0],
  [23.1, 0], [23.2, 0.55], [24.3, 0.55], [24.4, 0], [30, 0], [30.1, -0.3], [31.2, -0.3], [31.3, 0],
);

/** How far a lid is down, `s` seconds after it starts: it comes down softly, rests, and opens again more slowly. */
const shut = (s: number, rest: number) => smooth(s / 0.3) * (1 - smooth((s - 0.3 - rest) / 0.5));

export default {
  intro: part(INTRO_S, (c, _p, t) => {
    const since = t - FIRST_FLASH;
    const wake = (late: number) => LIDS * smooth((t - WAKE - late) / 0.5);
    gamble(c, {
      t: t - INTRO_S, since: since < 0 ? 2 * since : since, dark: true,
      open: [wake(0), wake(0.12)], brows: [0, 0], gaze: [glance(t - INTRO_S), 0],
    });
  }),
  loop: part(LOOP_S, (c, p) => {
    const t = p * LOOP_S;
    const wink = shut(t - WINK, 0.45);
    const smile = smooth(span(t, SMILE, SMILE + 0.3)) * (1 - smooth(span(t, SMILE + 1, SMILE + 1.5)));
    const lids = (late: number) => (LIDS - 0.06 * AWAY(t) - 0.3 * smile) * BLINKS.reduce((open, at) => open * (1 - shut(t - at - late, 0.2)), 1);
    gamble(c, {
      t, since: t - FLASH, dark: false,
      open: [lids(0) * (1 - wink), lids(0.1) * (1 - 0.15 * wink)],
      brows: [0.8 * smile - 0.4 * wink, 0.8 * wink],
      gaze: [glance(t) - 2.1 * AWAY(t), 0.3 * AWAY(t)],
    });
  }),
} satisfies Scene;
