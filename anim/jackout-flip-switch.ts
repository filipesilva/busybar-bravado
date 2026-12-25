// Flip Switch: the needle of a chrome gauge runs up through the coloured wedges to the red one, which shouts CHEESE IT!!!
// After a harmless run it stops at a blue one, which says THIS IS FINE. Then the picture goes out like an old television.
import { BLACK, type Canvas, H, type Point, type Rgb, W, WHITE, box, dim, either, hex, line, polygon, ramp } from "./lib/canvas.ts";
import { TAU, bump, flash, hash, lerp, smooth, span, wave } from "./lib/math.ts";
import { type Part, type Scene, part } from "./lib/scene.ts";

const RED = hex("#FF0014");
const PHOSPHOR = hex("#A8C8FF");
const STEEL = ramp("#02040C", "#1C2A58", "#7C8CC8", "#FFFFFF");
const GAUGE = {
  /** The middle, below the screen. */
  hub: { x: 44, y: 36.5 },
  /** From the hub to the rim, and how much of that the wedges take. */
  radius: 34.4,
  band: 11,
  /** The angles between the wedges, from left to right. 0 is straight up. */
  edges: [-0.92, -0.71, -0.55, -0.4, -0.25, -0.1, 0.05, 0.2, 0.35, 0.72],
  colors: ["#00E048", "#00B4E8", "#1068FF", "#3A30FF", "#9A20FF", "#FFD000", "#FF8000", "#FF3800"].map(hex).concat([RED]),
};
/** How much wider than high the gauge is. */
const WIDE = 1.9;

/** What the gauge says. All times are in frames. */
interface Verdict {
  /** When each wedge lights up. The last one starts to fill the screen at `zoom`, and 4 frames later it has its words. */
  ticks: number[];
  zoom: number;
  /** The middle of the last wedge. */
  x: number;
  y: number;
  /** Each letter of the words: its left side, and when it comes. */
  words: [letter: string, left: number, at: number][];
  /** If the words slam into the picture, and shake. */
  loud: boolean;
}
const CHEESE_IT: Verdict = {
  ticks: [2, 5, 8, 11, 13, 15, 17, 18, 19],
  zoom: 21,
  x: 65,
  y: 9.5,
  words: [
    ["C", 2, 0], ["H", 9, 0], ["E", 16, 0], ["E", 23, 0], ["S", 30, 0], ["E", 37, 0], ["I", 48, 0], ["T", 51, 0],
    ["!", 59, 3], ["!", 63, 5], ["!", 67, 7],
  ],
  loud: true,
};
const THIS_IS_FINE: Verdict = {
  ticks: [2, 6, 11],
  zoom: 19,
  x: 19,
  y: 9.5,
  words: [["T", 4, 0], ["H", 11, 0], ["I", 18, 0], ["S", 21, 0], ["I", 31, 0], ["S", 34, 0], ["F", 44, 0], ["I", 51, 0], ["N", 54, 0], ["E", 61, 0]],
  loud: false,
};
/** The gauge flips open, by this part of its height. */
const FLIP = [0.4, 0.85, 1.12];
const FILL = 4;
/** The picture goes out. */
const OFF = 77;

/**
 * The colour of the gauge at a point, or null outside of it. `lit` is how bright each wedge is: with more than 1 it pushes the
 * rim up. The rim mirrors its light at the angle `shine`.
 */
function gaugeAt(x: number, y: number, lit: number[], shine: number): Rgb | null {
  const { hub, radius, band, edges, colors } = GAUGE;
  const [dx, dy] = [(x - hub.x) / WIDE, hub.y - y];
  const angle = Math.atan2(dx, dy);
  const wedge = edges.findIndex((edge) => angle < edge) - 1;
  const heat = lit[wedge] ?? 0;
  const far = Math.hypot(dx, dy) - radius - 3 * Math.max(heat - 1, 0);
  if (far > 2.4) return null;
  // Metal is bright where it mirrors a lamp.
  if (far > 0.3) return dim(STEEL(0.16 + 0.95 * bump(angle, -0.45, 0.2) + 0.7 * bump(angle, shine, 0.12)), far > 1.2 ? 1 : 0.4);
  if (far < -band - 0.7) return STEEL(0.15 + 0.85 * bump(angle, -0.4, 0.3) + 0.3 * bump(angle, 0.5, 0.2));
  if (wedge < 0 || far < -band) return BLACK;
  /** The distance to the line at an angle, in pixels of the screen. */
  const toLine = (a: number) => (WIDE * Math.abs(dx * Math.cos(a) - dy * Math.sin(a))) / Math.hypot(WIDE * Math.sin(a), Math.cos(a));
  const seam = Math.min(toLine(edges[wedge]), toLine(edges[wedge + 1]));
  return seam < 0.7 ? BLACK : dim(colors[wedge], heat * (1 + 0.5 * (far / band)));
}

/** Draws the gauge as a camera sees it that looks at (atX, atY), `zoom` times as large. */
function drawGauge(c: Canvas, lit: number[], needle: number, atX: number, atY: number, zoom: number): void {
  const from = (x: number, y: number) => [atX + (x - W / 2) / zoom, atY + (y - H / 2) / zoom] as const;
  c.fine(3, (x, y) => gaugeAt(...from(x, y), lit, needle));

  const { hub, radius } = GAUGE;
  const along = (r: number, side: number): Point => [
    hub.x + (Math.sin(needle) * r + Math.cos(needle) * side) * WIDE,
    hub.y - Math.cos(needle) * r + Math.sin(needle) * side,
  ];
  const shape = polygon(along(radius - 15, 1.1), along(radius + 0.5, 0), along(radius - 15, -1.1));
  c.fill((x, y) => (shape(...from(x, y)) - 1) * zoom, BLACK);
  c.fill((x, y) => shape(...from(x, y)) * zoom, WHITE);
}

/** Stretches the picture from its middle: 1 leaves it as it is. */
const stretch = (c: Canvas, wide: number, high: number) =>
  c.warp((x, y) => [(x + 0.5 - W / 2) / wide + W / 2 - 0.5, (y + 0.5 - H / 2) / high + H / 2 - 0.5]);

/** The needle jumps from wedge to wedge, a bit too far and back, and at the end the camera goes into the last one. */
function runUp(c: Canvas, f: number, { ticks, zoom, x, y }: Verdict): void {
  const now = Math.max(ticks.findLastIndex((at) => f >= at), 0);
  const needle = GAUGE.edges[now] + 0.08 + ([0.05, -0.02][f - ticks[now]] ?? 0);
  // All of them light up for a moment, as in a car that starts.
  const lit = GAUGE.colors.map((_, i) => (f < (ticks[i] ?? Infinity) ? 0.09 + 0.7 * flash(f, 5) : 0.8 + 0.6 * flash(f - ticks[i], 3)));
  const near = span(f, zoom, zoom + FILL) ** 1.5;
  drawGauge(c, lit, needle, lerp(W / 2, x, smooth(near * 2)), lerp(H / 2, y, smooth(near * 2)), 12 ** near);
  const flip = FLIP[f];
  if (flip) stretch(c, 1, flip);
}

/** Letters 12 pixels high, with strokes that are two pixels wide. */
const LETTERS: Record<string, string> = {
  C: ".####./######/##..##/##..../##..../##..../##..../##..../##..../##..##/######/.####.",
  H: "##..##/##..##/##..##/##..##/##..##/######/######/##..##/##..##/##..##/##..##/##..##",
  E: "######/######/##..../##..../##..../#####./#####./##..../##..../##..../######/######",
  S: ".####./######/##..##/##..../###.../.####./...###/....##/....##/##..##/######/.####.",
  I: "##/##/##/##/##/##/##/##/##/##/##/##",
  T: "######/######/..##../..##../..##../..##../..##../..##../..##../..##../..##../..##..",
  F: "######/######/##..../##..../##..../#####./#####./##..../##..../##..../##..../##....",
  N: "##..##/##..##/###.##/###.##/######/######/##.###/##.###/##..##/##..##/##..##/##..##",
  "!": "##/##/##/##/##/##/##/##/../../##/##",
};
const TOP = 2;
/** How large loud words are in their first frames, and when they stand still: after that, only the !!! shake. */
const SLAM = [1.8, 1.25];
const CALM = 16;

function write(c: Canvas, letter: string, left: number, top: number, color: Rgb): void {
  LETTERS[letter].split("/").forEach((row, y) => [...row].forEach((on, x) => on === "#" && c.paint(left + x, top + y, color)));
}

/** The last wedge, now as large as the screen, `f` frames after its words are there. */
function say(c: Canvas, f: number, { ticks, words, loud }: Verdict): void {
  const color = GAUGE.colors[ticks.length - 1];
  c.fine(3, (x, y) => {
    const ray = wave(Math.atan2(y - H / 2, (x - W / 2) / 2) / TAU, 9, f / 40);
    return dim(color, loud ? lerp(0.55, 1, smooth((ray - 0.35) * 4)) : 0.8);
  });
  const beat = f >> 2;
  const letters = words.filter(([, , at]) => f >= at).map(([letter, left, at], i) => {
    const shakes = loud && (f < CALM || letter === "!");
    return {
      letter,
      left: left + (shakes ? Math.round(hash(beat, 9) * 2 - 1) : 0),
      top: TOP + (!shakes ? 0 : f - at < 2 ? -1 : Math.round(hash(i, beat) * 2 - 1)),
    };
  });
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]])
    for (const { letter, left, top } of letters) write(c, letter, left + dx, top + dy, dim(color, 0.02));
  for (const { letter, left, top } of letters) write(c, letter, left, top, WHITE);
  const near = loud && SLAM[f];
  if (near) stretch(c, near, near);
}

/** The picture gets squeezed into a white line, and the line into a dot, which cools down. `f` counts from the start of that. */
function goOut(c: Canvas, f: number): void {
  if (f < 3) {
    const half = [7, 5, 2][f];
    c.gain([1, 2.5, 5][f]);
    stretch(c, 1, half / (H / 2));
    c.each((x, y) => Math.abs(y + 0.5 - H / 2) > half && c.paint(x, y, BLACK));
    return;
  }
  c.black();
  const wide = lerp(W / 2 + 2, 1, span(f, 4, 8) ** 1.5);
  const heat = 2 * (1 - span(f, 8, 12));
  c.glow(box(W / 2 - wide, H / 2 - 1, W / 2 + wide, H / 2 + 1), PHOSPHOR, heat, 1.2);
  if (f < 8) return;
  // The dot flares up.
  const ray = 7 * flash(f - 8, 4);
  c.glow(either(line(W / 2 - ray, H / 2, W / 2 + ray, H / 2, 1), line(W / 2, H / 2 - ray, W / 2, H / 2 + ray, 1)), PHOSPHOR, heat / 2);
}

const tell = (verdict: Verdict): Part =>
  part(2.9, (c, _p, _t, f) => {
    c.black();
    const words = verdict.zoom + FILL;
    if (f < words) runUp(c, f, verdict);
    else say(c, f - words, verdict);
    if (f >= OFF) goOut(c, f - OFF);
  });

export default {
  over: true,
  intro: tell(CHEESE_IT),
  calm: tell(THIS_IS_FINE),
  loop: { frames: 1, draw: (c) => c.black() },
} satisfies Scene;
