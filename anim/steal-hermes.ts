// Hermes: a stone that glows in a dark ring with horns, in the middle of a circuit. The data of the agenda runs along the traces into the
// stone, faster and faster, until everything trembles and falls into it. For a moment all is dark but one point. Then the stone discharges,
// and its light takes over the whole board. After that it beats like a heart, and the last of the data trickles in.
import { BLACK, type Canvas, type Point, type Rgb, W, WHITE, circle, hex, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, easeIn, flash, hash, lerp, loopNoise, noise, span, track } from "./lib/math.ts";
import { FRAME, type Scene, part } from "./lib/scene.ts";
import { sprite } from "./lib/sprite.ts";

/** When all light starts to fall into the stone, when it is dark, and when the stone discharges. */
const COLLAPSE = 1.056;
const HUSH = 1.184;
const BURST = 1.344;
const INTRO_S = 3;

const LOOP_S = 3.6;
const BEATS = 3;

/** The LED in the middle of the stone. */
const [CX, CY] = [W / 2, 7];

const HEAT = ramp("#000000", "#004058", "#0078B0", "#10C0FF", "#A0F6FF", "#FFFFFF");
const VIOLET = ramp("#000000", "#2C1488", "#6C46FF", "#9A70FF", "#FFFFFF");
const BLUE = hex("#1828FF");

// ---------------------------------------------------------------- the circuit

/** A trace, which turns by 45 degrees. `away` counts the columns from the stone. */
interface Trace {
  from: number;
  to: number;
  /** Its row in each column. */
  row: (away: number) => number;
  /** The middle of the pad at its end. */
  pad?: Point;
}
const trace = (points: Point[], pad?: Point): Trace =>
  ({ from: points[0][0], to: points.at(-1)![0], row: track((t) => t, ...points), pad });

const EDGE = W / 2;
const RIGHT = [
  trace([[6, 7], [12, 7], [15, 4], [23, 4], [26, 1], [EDGE, 1]]),
  trace([[6, 7], [12, 7], [15, 10], [26, 10], [29, 7], [EDGE, 7]]),
  trace([[5, 10], [7, 10], [10, 13], [EDGE, 13]]),
  trace([[5, 4], [7, 4], [10, 1], [18, 1]], [20, 1]),
  trace([[31, 4], [EDGE, 4]], [29, 4]),
];
/** All traces. Those on the left are the ones on the right, after half a turn. */
const TRACES = [1, -1].flatMap((side) =>
  RIGHT.map((one) => ({ ...one, place: (away: number, row: number): Point => [CX + side * away, CY + side * (row - CY)] })),
);
/** The light of the traces when nothing runs along them. */
const REST = 0.3;

/** Light that runs along the traces: a pulse on all of them, or a packet of data on one. */
interface Wave {
  /** When it passes a column. The stone is at 0. */
  pass: (away: number) => number;
  power: number;
  /** How long the trace glows behind it. */
  fade: number;
  /** The trace of a packet. */
  on?: number;
}

/** Where a pulse starts, just outside of the ring. */
const START = 9;
const pulse = (at: number, power: number, speed: number, fade: number): Wave => ({
  pass: (away) => at + Math.max(away - START, 0) / speed,
  power,
  fade,
});

/** The stone pulls: a packet gets faster on its way in. */
const packet = (at: number, travel: number, on: number, power: number, fade: number): Wave => ({
  pass: (away) => at - travel * (1 - (1 - away / (EDGE + 5)) ** 0.6),
  power,
  fade,
  on,
});

/** The front of a pulse is an arrow: the farther up or down, the later it comes. */
const arrow = (away: number, row: number) => away + 0.6 * Math.abs(row - CY);

/** How long the front of a wave is, and one bit of a packet. */
const FRONT_S = 0.16;
const BIT_S = 0.024;
/** How much light the waves give to a place on trace `i`. */
const lightOf = (waves: Wave[], t: number, i: number, away: number, row: number) =>
  waves.reduce((most, { pass, power, fade, on }) => {
    const since = t - pass(arrow(away, row));
    if (since < 0 || (on ?? i) !== i) return most;
    const off = on !== undefined && hash(Math.floor(since / BIT_S), on, 5) < 0.45;
    return Math.max(most, power * Math.max(flash(since, FRONT_S) * (off ? 0.3 : 1.1), 0.5 * flash(since, fade)));
  }, 0);

function circuit(c: Canvas, t: number, waves: Wave[], rest: number): void {
  TRACES.forEach(({ from, to, row, pad, place }, i) => {
    for (let away = from; away <= to; away++) c.paint(...place(away, row(away)), HEAT(rest + lightOf(waves, t, i, away, row(away))));
    if (!pad) return;
    const heat = lightOf(waves, t, i, ...pad);
    const [rim, hole] = [VIOLET(1.3 * rest + 0.8 * heat), HEAT(heat - 0.6)];
    for (const dx of [-1, 0, 1])
      for (const dy of [-1, 0, 1]) c.paint(...place(pad[0] + dx, pad[1] + dy), dx || dy ? rim : hole);
  });
  halo(c);
}

/** Hot traces light the board next to them. */
function halo(c: Canvas): void {
  const hot = c.copy();
  c.each((x, y) => {
    for (const dx of [-1, 0, 1])
      for (const dy of [-1, 0, 1]) c.light(x, y, BLUE, (dx && dy ? 0.08 : 0.13) * hot.at(x + dx, y + dy).c[1] ** 1.5);
  });
}

// ---------------------------------------------------------------- the pendant

/** The colours only say which part a pixel belongs to. */
const [HORN, RING, STONE, GAP] = [hex("#0000FF"), hex("#FF0000"), WHITE, BLACK];
const SIGN = sprite(
  `
  h.............h
  hh...........hh
  .hh..rrrrr..hh.
  ..hrr-----rrh..
  ...r--sss--r...
  ..r--sssss--r..
  ..r-sssssss-r..
  ..r-sssssss-r..
  ..r-sssssss-r..
  ..r--sssss--r..
  ...r--sss--r...
  ...rr-----rr...
  .....rrrrr.....
  .......h.......
  ...hhhhhhhhh...
  .......h.......`,
  { h: HORN, r: RING, s: STONE, "-": GAP },
);

interface Pendant {
  /** The light of the stone: 1 is at rest. With more, it swells and glows. */
  stone: number;
  /** The light of the metal. */
  metal: number;
  /** Where the two lights on the ring are, in turns. */
  turn: number;
  /** Moves the light in the stone, from 0 to 1. */
  p: number;
}
function pendant(c: Canvas, { stone, metal, turn, p }: Pendant): void {
  c.glow(circle(CX + 0.5, CY + 0.5, 5), BLUE, 0.6 * Math.max(stone - 1, 0), 2.5);
  const light = (part: Rgb, u: number, v: number): Rgb => {
    if (part === HORN) return VIOLET(0.8 * metal);
    if (part === RING) return mix(VIOLET(metal), HEAT(1.5 * metal), Math.max(Math.cos(2 * (Math.atan2(v, u) - TAU * turn)), 0) ** 4);
    if (part === GAP) return HEAT(1.1 * (stone - 1.4));
    const spot = bump(Math.hypot(u + 1.1, v + 1.1), 0, 1.6);
    return HEAT(stone * (0.3 + 0.4 * loopNoise(u * 0.45 + 7, v * 0.45 + 3, p, 4) + 0.5 * spot));
  };
  c.each((x, y) => {
    const part = SIGN.at(x - CX + 7, y);
    if (part) c.paint(x, y, light(part, x - CX, y - CY));
  });
}
/** How much more light the stone has from the waves that come in or go out, for about `length` seconds. */
const kick = (waves: Wave[], t: number, length: number) =>
  waves.reduce((sum, { pass, power }) => sum + power * flash(t - pass(0), length), 0);

// ---------------------------------------------------------------- the theft

/** On which traces the packets come in, from both sides at once: on more and more of them, and faster and faster. */
const STREETS = [[0], [2], [1], [0, 3], [1, 2], [0, 3], [1, 2, 4], [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]];
const LOOT = STREETS.flatMap((streets, i) => {
  const s = i / (STREETS.length - 1);
  const at = lerp(0.3, COLLAPSE, 1 - (1 - s) ** 2);
  return streets.flatMap((on) => [on, on + RIGHT.length]).map((on) => packet(at, lerp(0.32, 0.14, s), on, 1, lerp(0.2, 0.5, s)));
});

/** The speed of the first pulse, in columns in a second. */
const FAST = 170;
const PULSES = [pulse(BURST, 1.6, FAST, 0.9), pulse(BURST + 0.4, 0.8, 110, 0.5), pulse(BURST + 0.925, 0.6, 80, 0.4)];

/** A wall of lightning around the stone. All is dark outside of it. */
function wall(c: Canvas, t: number, far: number): void {
  c.each((x, y) => {
    const jag = 5 * (noise(y * 0.8, t * 90, x < CX ? 1 : 2) - 0.5);
    const inside = far + jag - arrow(Math.abs(x - CX), y);
    if (inside < 0) c.paint(x, y, BLACK);
    c.light(x, y, HEAT(bump(inside, 0.7, 0.9)));
  });
}

/** Everything trembles, more and more. */
function tremble(c: Canvas, t: number): void {
  const by = (seed: number) => Math.round(2.4 * (hash(Math.round(t / FRAME), seed) - 0.5) * span(t, 0.5 * HUSH, HUSH));
  const [dx, dy] = [by(1), by(2)];
  c.warp((x, y) => [x + dx, y + dy]);
}

function gather(c: Canvas, t: number): void {
  const s = t / HUSH;
  const hits = Math.min(kick(LOOT, t, 0.12), 3);
  circuit(c, t, LOOT, 0.05 + 0.2 * easeIn(s));
  pendant(c, {
    stone: 0.3 + 1.5 * s ** 4 + 0.1 * hits,
    metal: 0.25 + 0.2 * s + 0.3 * flash(t, 0.2) + 0.05 * hits,
    turn: 4 * s ** 3,
    p: t / LOOP_S,
  });
  tremble(c, t);
  if (t > COLLAPSE) wall(c, t, lerp(EDGE + 6, 2, span(t, COLLAPSE, HUSH)));
}

function discharge(c: Canvas, t: number): void {
  const [first, second] = PULSES;
  // The bare board is blue where a pulse has just passed.
  for (const [wave, k] of [[first, 0.7], [second, 0.2]] as const)
    c.each((x, y) => c.light(x, y, BLUE, k * flash(t - wave.pass(arrow(Math.abs(x - CX), y)), 0.2)));
  circuit(c, t, PULSES, REST);
  // The metal is black against the first light, and then it glows.
  const metal = easeIn((t - BURST) / 0.1) * (0.5 + 0.4 * flash(t - BURST, 0.6));
  pendant(c, { stone: 1 + kick(PULSES, t, 0.35), metal, turn: 0, p: 0 });
  wall(c, t, START + (t - BURST) * FAST);
}

// ---------------------------------------------------------------- the loop

const BEAT_S = LOOP_S / BEATS;
/** A strong beat and then a weak one, as of a heart. */
const HEART = Array.from({ length: BEATS }, (_, i) => 0.1 + i * BEAT_S).flatMap((at) => [
  pulse(at, 0.8, 75, 0.35),
  pulse(at + 0.22, 0.5, 75, 0.35),
]);
/** Between the beats some packets trickle in, on other traces each time. */
const TRICKLE = Array.from({ length: BEATS * 4 }, (_, i) =>
  packet((Math.floor(i / 4) + 0.66 + 0.09 * (i % 4)) * BEAT_S, 0.5, (i * 7 + 2) % TRACES.length, 0.5, 0.12),
);

function alive(c: Canvas, p: number): void {
  const t = p * LOOP_S;
  circuit(c, t, [...HEART, ...TRICKLE], REST);
  pendant(c, { stone: 1 + kick(HEART, t, 0.3), metal: 0.5, turn: p, p });
}

const scene: Scene = {
  intro: part(INTRO_S, (c, _p, t) => {
    if (t < HUSH) gather(c, t);
    else if (t < BURST) c.paint(CX, CY, WHITE);
    else discharge(c, t);
  }),
  loop: part(LOOP_S, alive),
};
export default scene;
