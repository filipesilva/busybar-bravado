// Attini: golden leaf-cutter ants with pale outlines. A giant one guards the gate, and its colony marches by with
// glowing pieces of leaf.
import { BLACK, Canvas, type Point, type Rgb, type Shape, W, WHITE, circle, dim, either, hex, line, mix, ramp, ring } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeIn, easeOut, flash, fract, hash, lerp, noise, smooth, span, wrap } from "./lib/math.ts";
import { STRIKE, type Scene, part } from "./lib/scene.ts";
import { sprite, stamp } from "./lib/sprite.ts";

const INTRO_S = 1;
const LOOP_S = 5.2;
const HIT_S = 0.75;
const FIRE_S = 1.1;

/** The outlines: pale, and gold where they are thin. */
const PALE = ramp("#6A2400", "#FF9A10", "#FFD890", "#FFF2DC");
const AMBER = ramp("#2A0A00", "#A04800", "#FF9C08", "#FFC830", "#FFFFFF");
const NEAR = PALE(0.9);
const FAR = hex("#8A4A10");
const DARK = hex("#140500");
const RED = hex("#FF0A28");

const ellipse = (cx: number, cy: number, rx: number, ry: number, tilt = 0): Shape => {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  return (x, y) => {
    const [dx, dy] = [x - cx, y - cy];
    const [u, v] = [(dx * cos + dy * sin) / rx, (dy * cos - dx * sin) / ry];
    const r = Math.hypot(u, v);
    // The distance to the edge, nearly: how far out it is, by how fast that grows here.
    return r < 0.01 ? -Math.min(rx, ry) : ((r - 1) * r) / Math.hypot(u / rx, v / ry);
  };
};

/** A line through points. */
const path = (points: Point[], width: number): Shape => either(...points.slice(1).map((to, i) => line(...points[i], ...to, width)));

/** The same without soft edges, one pixel wide. */
function wire(c: Canvas, points: Point[], color: Rgb): void {
  points.slice(1).forEach((to, i) => {
    const [x0, y0, x1, y1] = [...points[i], ...to].map(Math.floor);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) c.paint(Math.round(lerp(x0, x1, s / steps)), Math.round(lerp(y0, y1, s / steps)), color);
  });
}

/** A part of the body: amber inside, with a pale rim, and dark around it to keep it apart from what is behind. */
function shell(c: Canvas, shape: Shape, [cx, cy]: Point, r: number, shine: number): void {
  c.fill((x, y) => shape(x, y) - 0.8, BLACK, 0.9);
  c.each((x, y) => {
    const deep = -shape(x + 0.5, y + 0.5);
    const cover = clamp(0.5 + deep);
    if (cover === 0) return;
    const rim = clamp(1.05 - (deep - 0.35) / 0.75);
    const gloss = bump(x + 0.5, cx + r * 0.25, r * 0.3) * bump(y + 0.5, cy - r * 0.45, r * 0.25);
    const sheen = bump(x + 0.4 * y, shine, 2.2);
    const amber = AMBER(0.5 - (0.32 * (y + 0.5 - cy)) / r + 0.5 * Math.max(gloss, sheen));
    c.paint(x, y, mix(amber, PALE(cover), rim), cover * 1.5);
  });
}

/** Where the joint of a leg is, between its hip and its foot. `side` is the side to which it bends. */
function knee([ax, ay]: Point, [bx, by]: Point, upper: number, lower: number, side: number): Point {
  const far = Math.hypot(bx - ax, by - ay);
  const d = Math.min(far, upper + lower - 0.01);
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const out = side * Math.sqrt(Math.max(upper * upper - along * along, 0));
  const [ux, uy] = [(bx - ax) / far, (by - ay) / far];
  return [ax + ux * along + uy * out, ay + uy * along - ux * out];
}

/** Where the giant stands. Its feet are around this column. */
const STAND = 16.5;
const GROUND = 15.5;
/** Hip and foot from the middle of the thorax, and the lengths of the leg. */
const LEGS = [
  { hip: 1.5, foot: 11.5, upper: 4.6, lower: 7.6, side: 1 },
  { hip: 0, foot: 0.5, upper: 3.2, lower: 4.4, side: -1 },
  { hip: -1.5, foot: -11.5, upper: 4.8, lower: 7.6, side: -1 },
];

/** How far a foot is in front of its place, and above the ground. It pushes back slowly, and swings to the front. */
function step(phase: number): Point {
  const s = fract(phase);
  return s < 0.6 ? [lerp(2, -2, s / 0.6), 0] : [lerp(-2, 2, (s - 0.6) / 0.4), 2 * Math.sin((Math.PI * (s - 0.6)) / 0.4)];
}

interface Pose {
  /** The middle of the thorax. */
  x: number;
  y: number;
  /** How many steps it has made. */
  steps: number;
  /** How far the head is up. */
  nod: number;
  /** The jaws: 0 is closed. */
  open: number;
  /** Where each antenna feels, near and far. */
  feel: Point;
  /** Where a light comes past on its body. */
  shine: number;
  /** How much its eye and its mouth glow. */
  rage: number;
}

/** When the jaws snap, as a part of the loop. */
const CLACKS = [0.4, 0.49];

/** What it does at rest, over the length of the loop. */
function pose(p: number): Pose {
  const q = p - Math.floor(p);
  const wide = Math.max(...CLACKS.map((at) => (q < at ? smooth(span(q, at - 0.06, at - 0.02)) : 1 - span(q, at, at + 0.008))));
  return {
    x: STAND,
    y: 8.1 + 0.35 * Math.sin(TAU * p * 16),
    steps: p * 8,
    nod: 0.5 * Math.sin(TAU * p * 3) + 0.8 * wide,
    open: lerp(0.3 + 0.2 * Math.sin(TAU * p * 7), 1.15, wide),
    feel: [Math.sin(TAU * p * 5), Math.sin(TAU * p * 4 + 1)],
    shine: lerp(-8, 60, span(q, 0.62, 0.8)),
    rage: 0,
  };
}

function leg(c: Canvas, { x, y, steps }: Pose, i: number, far: boolean): void {
  const { hip, foot, upper, lower, side } = LEGS[i];
  const [ahead, up] = step(steps + (i % 2 ? 0.5 : 0) + (far ? 0.5 : 0));
  const from: Point = [x + hip + (far ? 0.8 : 0), y + (far ? 1 : 1.6)];
  const to: Point = [STAND + foot + ahead + (far ? 1.5 : 0), GROUND - up - (far ? 1 : 0)];
  wire(c, [from, knee(from, to, upper, lower, side), to], far ? FAR : NEAR);
}

function antenna(c: Canvas, [x, y]: Point, feel: number, far: boolean): void {
  const [a, b] = [-0.62 + 0.16 * feel, 0.22 + 0.3 * feel];
  const elbow: Point = [x + 3.6 * Math.cos(a), y + 3.6 * Math.sin(a)];
  wire(c, [[x, y], elbow, [elbow[0] + 6.5 * Math.cos(b), elbow[1] + 6.5 * Math.sin(b)]], far ? FAR : NEAR);
}

/** The jaws, like a pair of tongs, with dark around them. */
function jaws(c: Canvas, [x, y]: Point, open: number): void {
  const [upper, lower] = [-1, 1].map((side) => {
    const bend = (dx: number, dy: number, more: number): Point => [x + dx, y + side * (dy + more * open)];
    return {
      back: [bend(0, 0.6, 0.6), bend(2, 1.1, 2.3), bend(5, 0.8, 2.6), bend(6.4, 0, 2.2)],
      inside: [bend(1, 0.3, 1.2), bend(4, 0.2, 2)],
    };
  });
  c.fill(either(path(upper.back, 3.4), path(lower.back, 3.4)), BLACK, 0.9);
  for (const { back, inside } of [upper, lower]) {
    wire(c, inside, AMBER(0.55));
    wire(c, back, NEAR);
  }
}

function giant(c: Canvas, pose: Pose): void {
  const at = (x: number, y: number): Point => [pose.x + x, pose.y + y];
  const [gaster, thorax, head] = [at(-9.4, -3.7), at(0, 0), at(8, -2.7 - pose.nod)];
  const mouth: Point = [head[0] + 3.4, head[1] + 1.6];
  const brow: Point = [head[0] + 2.6, head[1] - 2.4];
  for (const i of [0, 1, 2]) leg(c, pose, i, true);
  antenna(c, [brow[0] - 1, brow[1]], pose.feel[1], true);
  shell(c, ellipse(...gaster, 6.2, 4.1, 0.1), gaster, 4.2, pose.shine);
  wire(c, [at(-4.5, -1.2), at(-2, 0)], PALE(1));
  shell(c, ellipse(...thorax, 2.9, 2.2), thorax, 2.4, pose.shine);
  wire(c, [at(2.5, -0.8), at(4, -1.4 - pose.nod)], PALE(1));
  c.fill(circle(mouth[0] + 2.6, mouth[1], 1.2 + 2.4 * pose.open), dim(RED, 0.8 * pose.rage), 0.8);
  jaws(c, mouth, pose.open);
  shell(c, ellipse(...head, 4.4, 3.7, 0.45), head, 3.6, pose.shine);
  const [left, top] = [Math.round(head[0]), Math.round(head[1] - 1.8)];
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) c.paint(left + dx, top + dy, mix(DARK, RED, pose.rage));
  antenna(c, brow, pose.feel[0], false);
  for (const i of [0, 1, 2]) leg(c, pose, i, false);
}

const COLORS = {
  G: hex("#D424B0"),
  g: hex("#780E78"),
  v: hex("#FFD0E8"),
  y: hex("#FFC840"),
  o: hex("#FF9C10"),
  p: hex("#FFE8C4"),
  l: hex("#C06A18"),
};
/** Pieces of leaf. An ant holds one by its stem, at the lower right. */
const LEAVES = [
  `
.GGGG....
GGvGGGG..
gGGvvGGG.
.gGGGvvG.
...gGGGvv
`,
  `
....GGGG.
..GGGvGGG
.GGvvGGGG
GGvGGGGG.
.gGGGGgv.
`,
  `
...GG....
..GvGGG..
.GGGvGvG.
.gvvGvGG.
..gGGvvv.
`,
].map((art) => sprite(art, COLORS));
/** The same ant twice, with its legs in another place. */
const WORKER = [
  [".oo.l.l.oop.", ".l..l..l..l."],
  [".oo..ll.oop.", "l..l..l.l..."],
].map((legs) =>
  sprite(
    `
.yy.....pp..
yooo...pyop.
oooo.ooooo.p
${legs.join("\n")}
`,
    COLORS,
  ),
);
const GAP = 14;
const COLONY = 6;

/** How far something is moved from its place. */
type Moved = (x: number) => Point;
const HOME: Moved = () => [0, 0];

/** Less of a color, that turns to brown and not to grey. */
const warm = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k ** 1.5, b * k ** 3];

/** The small ones walk to the right, and come out from behind the giant. */
function march(c: Canvas, p: number, moved = HOME): void {
  const colony = new Canvas();
  for (let i = 0; i < COLONY; i++) {
    const home = Math.floor(wrap(i * GAP + p * COLONY * GAP, COLONY * GAP)) - 12;
    const [dx, dy] = moved(home);
    const x = home + Math.round(dx);
    stamp(colony, WORKER[(Math.floor(x / 2) + i) & 1], x, 11 + Math.round(dy));
    // A leaf is light: it flies further.
    stamp(colony, LEAVES[i % LEAVES.length], x + Math.round(dx * 0.3), 7 - ((Math.floor(x / 4) + i) & 1) + Math.round(dy * 1.5));
  }
  c.each((x, y) => {
    const { c: color, a } = colony.at(x, y);
    const k = span(x, 26, 32);
    c.paint(x, y, warm(color, k), a * clamp(2 * k));
  });
}

/** Moss in the dark behind the ants, and the run behind that. */
function moss(c: Canvas, k = 1): void {
  c.shade((x, y) => {
    const green = noise(x * 0.35, y * 0.14 + 3) ** 2;
    // The run shows above the small ants.
    const sky = span(x, 36, 52) * (1 - span(y, 3, 6));
    return [0, 0.09 * clamp(green - 0.35), 0, k * lerp(0.97, 0.1, sky)];
  });
}

/** The giant as it is at the start of the loop, in small pieces. When it falls apart, each of them is an ant. */
interface Piece {
  x: number;
  y: number;
  pixels: { x: number; y: number; color: Rgb }[];
}
const PIECES = (() => {
  const still = new Canvas();
  giant(still, pose(0));
  const pieces = new Map<string, Piece>();
  still.each((x, y) => {
    const { c: color, a } = still.at(x, y);
    if (a < 0.5) return;
    const [left, top] = [x - (x % 2), y - (y % 2)];
    const piece = pieces.get(`${left} ${top}`) ?? { x: left + 1, y: top + 1, pixels: [] };
    piece.pixels.push({ x, y, color });
    pieces.set(`${left} ${top}`, piece);
  });
  // The black around the giant is not a piece of it.
  return [...pieces.values()].filter(({ pixels }) => pixels.some(({ color }) => Math.max(...color) > 0));
})();

/** A piece in its place, with some extra light. */
function settled(c: Canvas, { pixels }: Piece, light: number): void {
  for (const { x, y, color } of pixels) c.paint(x, y, dim(color, 1 + 3 * light));
}

/** A tiny ant that is on its way: a head, pale at 1 and amber at 0, and its body behind it. `k` is its light. */
function runner(c: Canvas, [x, y]: Point, [fromX, fromY]: Point, pale = 1, k = 1): void {
  const long = Math.hypot(x - fromX, y - fromY) || 1;
  const [dx, dy] = [(x - fromX) / long, (y - fromY) / long];
  const colors = [AMBER(0.28), AMBER(lerp(0.38, 0.58, pale)), mix(AMBER(0.58), PALE(1), pale)];
  colors.forEach((color, i) => c.paint(x - dx * (2 - i) * 1.2, y - dy * (2 - i) * 1.2, warm(color, k)));
}

/** The giant falls apart where it was struck, and gathers again. */
function scatter(c: Canvas, since: number): void {
  PIECES.forEach((piece, i) => {
    const [dx, dy] = [piece.x - STRIKE.x, piece.y - STRIKE.y];
    const near = Math.exp(-Math.hypot(dx, dy) / 12);
    const angle = Math.atan2(dy, dx - 4) + 0.7 * (hash(i, 1) - 0.5);
    const far = (3 + 16 * near) * (0.3 + 0.7 * hash(i, 2));
    const turn = 0.18 + 0.1 * hash(i, 3);
    const place = (at: number): Point => {
      const out = at < turn ? easeOut(at / 0.14) : 1 - smooth((at - turn) / 0.3);
      const tumble = at * 22 + i;
      const [side, up] = [1.4 * far * Math.cos(angle) + Math.sin(tumble), 0.9 * far * Math.sin(angle) + Math.cos(tumble)];
      return [piece.x + out * side, piece.y + out * up];
    };
    // The blow runs through it: the pieces next to the strike fly first.
    const age = since - 0.03 - Math.hypot(dx, dy) / 260;
    const [now, before] = [place(Math.max(age, 0)), place(Math.max(age - 0.01, 0))];
    if (Math.hypot(now[0] - piece.x, now[1] - piece.y) < 1.2) settled(c, piece, 0.15 * flash(since, 0.16) + 2.5 * near ** 2 * flash(since, 0.14));
    // They are dark until the breaker is gone, so that one sees it.
    else runner(c, now, before, span(since, 0.4, 0.53), lerp(0.3, 1, span(since, 0.38, 0.5)));
  });
}

/** A wave of light from the place where it was struck. */
function shock(c: Canvas, since: number): void {
  if (since < 0 || since > 0.25) return;
  c.glow(ring(STRIKE.x, STRIKE.y, 3 + 80 * since, 1), AMBER(0.6), 1.2 * flash(since, 0.25));
  c.glow(circle(STRIKE.x, STRIKE.y, 2.6), AMBER(0.6), 4 * flash(since, 0.1), 1.2);
}

/** Where the trails of ants come in, and where each of them bends. */
const TRAILS: { from: Point; via: Point }[] = [
  { from: [-3, 13], via: [8, 8] },
  { from: [-3, 3], via: [10, 13] },
  { from: [14, -4], via: [0, 6] },
  { from: [44, -4], via: [34, 11] },
  { from: [76, 3], via: [44, 0] },
  { from: [76, 12], via: [42, 15] },
  { from: [34, 20], via: [30, 2] },
];
const RUN_S = 0.24;

/** The ants come in trails from all sides, and build the giant, from its feet up. */
function gather(c: Canvas, t: number): void {
  PIECES.forEach((piece, i) => {
    const { from, via } = TRAILS[Math.floor(hash(i, 1) * TRAILS.length)];
    const start = -0.2 + 0.34 * ((GROUND - piece.y) / 16) + 0.1 * hash(i, 2);
    const s = (t - start) / RUN_S;
    if (s < 0) return;
    if (s >= 1) return settled(c, piece, 0.5 * flash(t - start - RUN_S, 0.12) + bump(piece.x, lerp(-10, 50, span(t, 0.42, 0.67)), 3));
    const place = (at: number): Point => {
      const q = 1 - (1 - at) ** 1.4;
      const [a, b, d] = [(1 - q) ** 2, 2 * q * (1 - q), q * q];
      return [a * from[0] + b * via[0] + d * piece.x, a * from[1] + b * via[1] + d * piece.y + 0.8 * Math.sin(at * 16 + i)];
    };
    runner(c, place(s), place(s - 0.03));
  });
}

/** The huge jaws are wide open, then shut, and then let go. */
const LUNGED = 0.11;
const SNAP = 0.19;
const RELEASE = 0.62;
const MAW = 30;

/** The huge jaws: two hooks with teeth, amber inside a pale outline. */
function maw(c: Canvas, [x0, y0]: Point, length: number, open: number): void {
  const huge = new Canvas();
  const thick = 0.115 + 0.4 / length;
  for (const side of [-1, 1]) {
    const [cos, sin] = [Math.cos(0.2 * open), Math.sin(0.2 * open)];
    // Shut, the hooks are flat, so that the teeth meet.
    const flat = lerp(1, 0.55, clamp(1 - open));
    huge.fine(3, (x, y) => {
      const [dx, dy] = [(x - x0) / length, (side * (y - y0)) / length];
      const [along, out] = [dx * cos + dy * sin, dy * cos - dx * sin];
      if (along < 0 || along > 1) return null;
      const back = 0.235 * flat * Math.sin(Math.PI * along ** 0.72) - 0.025;
      const teeth = along > 0.38 && along < 0.93 ? 0.09 * (1 - fract((along - 0.38) * 7.3)) : 0;
      const front = back - thick * (1 - along) ** 0.5 - 0.01 - teeth;
      const edge = Math.min(back - out, out - front) * length;
      if (edge < -0.9) return null;
      if (edge < 0) return [...BLACK, 0.85];
      return [...(edge < 0.9 || out - front < teeth ? PALE(1) : AMBER(0.62 - 2 * (back - out))), 1];
    });
  }
  // Its soft edges are amber and not grey.
  c.each((x, y) => {
    const { c: [r, g, b], a } = huge.at(x, y);
    c.paint(x, y, [r, g * r, b * r * r], a);
  });
}

/** A jagged line of red lightning, that can be white-hot inside. */
function bolt(c: Canvas, from: Point, to: Point, seed: number, k: number, white: number): void {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  const steps = Math.ceil(long / 3.5);
  const points = Array.from({ length: steps + 1 }, (_, i): Point => {
    const off = i % steps ? (4 * (hash(seed, i) - 0.5)) / long : 0;
    return [from[0] + (dx * i) / steps - dy * off, from[1] + (dy * i) / steps + dx * off];
  });
  c.glow(path(points, 0.8 + k), RED, 0.7 * k, 0.6);
  wire(c, points, mix(dim(RED, k), WHITE, white));
}

const SHOCK_S = 0.42;
/** Red lightning from the place where the jaws have met. It jumps every other frame. */
function shocks(c: Canvas, [x, y]: Point, since: number, frame: number): void {
  if (since < 0 || since > SHOCK_S) return;
  const seed = Math.floor(frame / 2);
  const k = 1.1 - 0.8 * (since / SHOCK_S);
  for (let i = 0; i < 6; i++) {
    const turn = ((i + 0.8 * hash(seed, i, 1)) / 6) * TAU;
    bolt(c, [x, y], [x + 24 * Math.cos(turn), y + 15 * Math.sin(turn)], seed * 10 + i, k, flash(since, 0.13));
  }
  c.glow(circle(x, y, 2.2), mix(RED, WHITE, 0.5), 2.5 * flash(since, 0.12), 1.5);
}

export default {
  over: true,
  intro: part(INTRO_S, (c, _p, t) => {
    moss(c, span(t, -0.08, 0.04));
    march(c, (t - INTRO_S) / LOOP_S, () => [-80 * (1 - easeOut(span(t, 0.25, INTRO_S))), 0]);
    gather(c, t);
  }),
  loop: part(LOOP_S, (c, p) => {
    moss(c);
    march(c, p);
    giant(c, pose(p));
  }),
  hit: part(HIT_S, (c, _p, t) => {
    const since = t - STRIKE.t;
    moss(c);
    march(c, (t - HIT_S) / LOOP_S, (x) => {
      const force = 9 * Math.exp(-Math.abs(x - 22) / 18) * Math.sin(Math.PI * span(since, 0, 0.45));
      return [0.8 * force, -force];
    });
    if (since < 0) giant(c, { ...pose(0), x: STAND - 1, nod: 1, open: 1.2 });
    else scatter(c, since);
    shock(c, since);
  }),
  fire: part(FIRE_S, (c, _p, t, frame) => {
    const p = (t - FIRE_S) / LOOP_S;
    const reach = smooth(span(t, -0.02, LUNGED)) * (1 - smooth(span(t, RELEASE, 0.88)));
    const shut = span(t, SNAP - 0.04, SNAP + 0.01) * (1 - span(t, RELEASE, RELEASE + 0.1));
    const calm = span(t, 0.75, 1);
    const at = pose(p);
    moss(c);
    march(c, p, () => [t < 0.4 ? 90 * easeIn(t / 0.15) : -90 * (1 - easeOut(span(t, 0.65, FIRE_S - 0.03))), 0]);
    giant(c, { ...at, x: at.x + 5 * reach, open: lerp(1.2, at.open, calm), rage: 1 - calm });
    const mouth: Point = [at.x + 5 * reach + 9.5, 7.5];
    shocks(c, [mouth[0] + 3 + MAW, 7.5], t - SNAP, frame);
    if (reach > 0.12) maw(c, mouth, 4 + MAW * reach, 1 - shut + 0.25 * flash(t - SNAP - 0.03, 0.2) * Math.sin(t * 90) ** 2);
    const shake = Math.round(1.6 * flash(t - SNAP, 0.25) * (frame % 2 ? 1 : -1));
    if (shake) c.warp((x, y) => [clamp(x + shake, 0, W - 1), y]);
  }),
} satisfies Scene;
