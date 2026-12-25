// Sure Gamble, as in the core set: a hand with red nails holds up a fan of dark cards, and two pale eyes look at you.
// Lady Luck is the big ring on her middle finger: it charges, it flashes, and the cards are no longer the same. Then she winks.
import { BLACK, type Canvas, type Point, type Rgb, WHITE, box, circle, dim, hex, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, flash, fract, hash, lerp, loopNoise, smooth, span, track, wrap } from "./lib/math.ts";
import { type Scene, part } from "./lib/scene.ts";

/** When things happen in the loop, in seconds: she blinks and looks at her cards, the ring flashes, she looks at you, and winks. */
const LOOP_S = 8;
const BLINK = 0.6;
const FLASH = 3.4;
const CAUGHT = 3.95;
const WINK = 4.5;
const SMILE = 6.2;
const DRUM = 6.6;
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
const STEEL = ramp("#04060A", "#1C2834", "#5C7488", "#B8D0E0", "#FFFFFF");
const STONE = ramp("#1C2C3C", "#58788C", "#E0F4FF");
const CYAN = hex("#10D8FF");
const EDGE = hex("#B4C4D4");
const SLATE = hex("#444F58");
const LACE = hex("#3779A0");
const NAIL = [hex("#D80818"), hex("#FF9080")] as const;
const INK = hex("#030002");
const IRIS = [hex("#7C8800"), hex("#FAFF80")] as const;
const EYEBALL = hex("#FFF4E8");
const HAIR = hex("#6A3018");

const add = (a: Rgb, b: Rgb, k = 1): Rgb => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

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
  /** Seconds in the loop, for what never stops. */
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

const RING = { x: 15.5, y: 12, r: 4.5, stone: 2.6 };
const fromRing = (x: number, y: number) => Math.hypot(x - RING.x, y - RING.y);
/** The ring breathes a little when nothing happens. */
const idle = (t: number) => 0.07 + 0.05 * Math.sin((TAU * 4 * t) / LOOP_S);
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

function ringAt(x: number, y: number, { t, since }: Pose): Rgb | null {
  const far = fromRing(x, y);
  if (far > RING.r + 0.8) return null;
  if (far > RING.r || (far > RING.stone && far < RING.r - 1.05)) return BLACK;
  const glow = charge(since);
  if (far < RING.stone) {
    const dome = Math.sqrt(1 - (far / RING.stone) ** 2);
    const shine = bump(Math.hypot(x - RING.x + 0.7, y - RING.y + 0.8), 0, 0.8);
    return add(STONE(0.45 * dome + 0.55 * shine), mix(CYAN, WHITE, 0.4 * glow), Math.max(glow, idle(t)) * (0.3 + 1.2 * dome));
  }
  const angle = Math.atan2(y - RING.y, x - RING.x);
  const lamp = (at: number, wide: number) => bump(wrap(angle - at + Math.PI, TAU), Math.PI, wide);
  const steel = STEEL(0.5 + 0.5 * lamp(-2.4, 0.7) + 0.35 * lamp((TAU * 2 * t) / LOOP_S, 0.4));
  // A point of light runs around the steel, faster and faster.
  const behind = wrap(TAU * 3 * span(since, -CHARGE_S, 0) ** 2 - angle, TAU);
  const spark = since < 0 ? Math.min(3 * glow, 1) * (1.4 * Math.exp(-behind / 0.9) + 1.4 * bump(behind, 0, 0.3)) : 1.2 * flash(since, 0.6);
  return add(steel, mix(CYAN, WHITE, 0.4), spark);
}

/** Three fingers in front of the cards: the middle, the tip, and when it drums. */
const FINGERS = [
  { x: 15.5, tip: 0.6, taps: 0.12 },
  { x: 11.5, tip: 2.6, taps: 0.24 },
  { x: 19.5, tip: 2.6, taps: 0 },
];
const FINGER = 1.5;
function handAt(x: number, y: number, pose: Pose): Rgb | null {
  for (const { x: middle, tip, taps } of FINGERS) {
    const tap = [0, 0.42].reduce((sum, again) => sum + bump(pose.t, DRUM + taps + again, 0.07), 0);
    const [side, down] = [x - middle, y - tip + tap];
    const nail = down > 0 && down < 3.2 ? 1.05 * Math.sin((Math.PI * clamp(down / 3.6 + 0.06)) ** 0.8) : 0;
    const flesh = down > 1.4 ? FINGER * Math.sqrt(clamp((down - 1.4) / 1.6)) : 0;
    const [warm, cold] = [roomlight(pose, x, y), ringlight(pose.since, x, y)];
    if (Math.abs(side) < nail) return lit(mix(...NAIL, bump(side, -0.4, 0.5) * bump(down, 1.8, 0.8)), 0.4, warm, cold);
    if (Math.abs(side) < flesh) return skin(0.86 - 0.34 * smooth((side + 0.3) / 1.6), warm, cold);
    if (down > -0.5 && Math.abs(side) < Math.max(flesh, nail) + 0.6) return BLACK;
  }
  return null;
}

/** The cards turn around a point below the screen. `most` is how far one can lean: further, and it is over her eye. */
const FAN = { x: 15.5, y: 16.5, half: 5, gap: 1.5, most: 0.86 };
/** How far each card leans. The first is in front. */
const LEANS = [0, -0.47, 0.46, -0.88, 0.84];
/** The ornament on a card is a leaf with a stem. */
const LEAF = { top: 2, bottom: 8.6, half: 1.9, stem: 3.6 };

/** How much of the ornament is on a point, from 0 to 1. `across` is from the middle of the leaf, `down` from the top of the card. */
function lace(across: number, down: number): number {
  if (down < LEAF.top || down > LEAF.bottom) return 0;
  const line = (far: number) => clamp(1.8 - Math.abs(far) / 0.35);
  const side = LEAF.half * Math.sin(Math.PI * span(down, LEAF.top, LEAF.bottom));
  return Math.max(line(Math.abs(across) - side), down > LEAF.stem ? line(across) : 0);
}

function cardsAt(px: number, y: number, pose: Pose): Rgb | null {
  const { t, since } = pose;
  // After the flash the cards are in many places at once, until they settle in one.
  const wild = since > 0 ? 1 - span(since, 0.05, 0.4) : 0;
  const tick = Math.floor(since * 16);
  const x = px + Math.round(9 * wild * (hash(Math.floor(y / 3), tick, 1) - 0.5));
  const breath = 1 + 0.03 * Math.sin((TAU * 2 * t) / LOOP_S);
  for (const [i, lean] of LEANS.entries()) {
    const angle = Math.min(lean * breath + 0.7 * wild * (hash(i, tick, 2) - 0.5), FAN.most);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [dx, dy] = [x - FAN.x, y - FAN.y];
    const [across, down] = [dx * cos + dy * sin, dy * cos - dx * sin + FAN.y];
    const outside = box(-FAN.half, 0, FAN.half, 60)(across, down);
    if (outside > FAN.gap) continue;
    if (outside > 0) return BLACK;
    const warm = roomlight(pose, x, y) * (1 - 0.3 * Math.abs(lean));
    const cold = ringlight(since, x, y);
    // Twice in the loop a sheen runs over the cards.
    const sheen = bump(wrap(x - y - (2 * 45 * t) / LOOP_S, 45), 22, 5);
    if (outside > -1) return add(dim(EDGE, (1 + 0.5 * sheen) * warm), CYAN, 0.3 * cold);
    // The hand hides the middle of the cards, so the ornament is further out.
    const leaf = lace(across - 1.3 * Math.sign(lean), down);
    const gloss = 0.8 * bump(across, 2.2 - FAN.half, 0.6) * bump(down, 2.2, 0.6);
    return add(dim(add(mix(SLATE, dim(LACE, 1 + sheen), leaf), WHITE, gloss), warm), CYAN, (0.06 + 2 * leaf) * cold);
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
  if (pose.since >= 0) c.glow(circle(RING.x, RING.y, RING.stone), CYAN, 2 * flash(pose.since, 0.3), 6);
}

/** Eyes are never quite still. */
const glance = (t: number) => 0.2 * (loopNoise(3, 0, wrap(t / LOOP_S, 1), 3) - 0.5);
/** Her lids are always a little lowered. */
const LIDS = 0.86;
/** How far she looks away, at her cards: from the left one to the right one, and then at the ring. */
const AWAY = track(
  smooth, [BLINK + 0.35, 0], [BLINK + 0.45, 1.1], [1.75, 1.1], [1.83, 0.55], [2.35, 0.55], [2.43, 0.95], [CAUGHT, 0.95], [CAUGHT + 0.1, 0],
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
    const lids = (late: number) => (LIDS - 0.06 * AWAY(t) - 0.3 * smile) * (1 - shut(t - BLINK - late, 0.2));
    gamble(c, {
      t, since: t - FLASH, dark: false,
      open: [lids(0) * (1 - wink), lids(0.1) * (1 - 0.15 * wink)],
      brows: [0.8 * smile - 0.4 * wink, 0.8 * wink],
      gaze: [glance(t) - 2.1 * AWAY(t), 0.3 * AWAY(t)],
    });
  }),
} satisfies Scene;
