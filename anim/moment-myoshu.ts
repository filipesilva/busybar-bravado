// Myoshu: a hand holds a white stone over a go board, in front of a burst of light. When it puts the stone down there is a hush,
// and then this one move turns the whole board: a ring of light runs out from it, every stone that it passes turns to gold, and
// the sky lights up.
import { type Canvas, WHITE, dim, hex, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeIn, easeOut, flash, fract, hash, lerp, smooth, span, wave } from "./lib/math.ts";
import { type Scene, part } from "./lib/scene.ts";
import { sprite, stamp } from "./lib/sprite.ts";

/** The light around the stone, from far away to near. */
const AIR = ramp("#001830", "#005848", "#209020", "#B8D010", "#FFE040");
const DUST = hex("#FFE040");
/** The board, from its far side to where the light of the stone falls. */
const LACQUER = ramp("#040838", "#081480", "#0C2CC8", "#2070F0", "#60B0FF");
const GOLD = hex("#FFB020");
/** A stone that has turned to gold, from the dark ones to the white ones. */
const GILT = ramp("#FF8000", "#FFC830", "#FFF0A0");
/** A white stone and a black one, from the light on top to the shadow below. */
const SHELL = ramp("#FFFFFF", "#C0D0FF", "#6C84E8");
const SLATE = ramp("#3A3070", "#010004");
const GLOSS = hex("#A898E0");

/**
 * The one camera, for all that lies on the board. A place is in squares from where the stone is played: `u` to the right, `v`
 * away from us, and `up` over the board. The camera is `back` squares in front of that place and `height` over the board. All
 * lines that go away from us would meet at (x, horizon) on the screen.
 */
const CAMERA = { x: 36.5, horizon: 0.5, back: 4, height: 7 / 6, zoom: 36 };

/** Where a place is on the screen, and how many pixels a square has there. */
function toScreen(u: number, v: number, up = 0): { x: number; y: number; size: number } {
  const size = CAMERA.zoom / (CAMERA.back + v);
  return { x: CAMERA.x + size * u, y: CAMERA.horizon + size * (CAMERA.height - up), size };
}

/** The place on the board that a point of the screen shows. */
function toBoard(x: number, y: number): { u: number; v: number } {
  const size = Math.max(y - CAMERA.horizon, 0.01) / CAMERA.height;
  return { u: (x - CAMERA.x) / size, v: CAMERA.zoom / size - CAMERA.back };
}

/** The far side of the board, in squares and on the screen. */
const FAR = 3.4;
const EDGE = toScreen(0, FAR).y;

/** The stones, from the far row to the near one. In the middle of the second row a place is free. */
const STONES = ["wwbbwwbbbwbw.bw", "bw.wbww.wwbbwwb", "wbwwbwwb.wbwwbw"].flatMap((row, i) =>
  [...row].flatMap((color, j) => (color === "." ? [] : [{ white: color === "w", u: j - 7, v: 1 - i }])),
);

/** The stone in the hand, or the hand around it: where its middle is, and how strong its light is, about 1 at rest. */
interface Light {
  x: number;
  y: number;
  k: number;
}

/** The hand of the card. It is one brown shape: each finger is a round bar, dark at the lower left and light at the upper right. */
const HAND = sprite(
  `
........................llll...........
...................lll.dbblll....llll..
................llldbbldbbbbl..llbbbbl.
..............lldbldbbldbbbbl.lbbbbbbbl
..........lllbbdbldbbldbbblpplbbbbbbbbl
.......lllbbbddbldbbldbbbblppdbbbbbbbd.
....lllbbbddddbldbbldbbbblppppddddddd..
.lllbbbdddd..dblbbbbbbbblpppppppp......
lbbbddd.....dblbbbbbbbblpppppppq.......
.ddd.......dbl........pppppppqq........
...........ddd........qqqqqqq..........
`,
  { d: hex("#5A2408"), b: hex("#A04A12"), l: hex("#F8AC54"), p: hex("#7C340C"), q: hex("#B8621E") },
);
/** Where the middle of the stone is in this picture, and where its pixels are from there. */
const GRIP = { x: 18.5, y: 7.5 };
const SKIN = Array.from({ length: HAND.w * HAND.h }, (_, i) => [i % HAND.w, Math.floor(i / HAND.w)])
  .filter(([x, y]) => HAND.at(x, y))
  .map(([x, y]) => [x + 0.5 - GRIP.x, y + 0.5 - GRIP.y]);
/** How many pixels a point is from the hand. */
const toHand = (hand: Light, x: number, y: number) => Math.min(...SKIN.map(([dx, dy]) => Math.hypot(x - hand.x - dx, y - hand.y - dy))) - 1;

/** Rays, `wide` pixels long, and dust that shines in them. Around the hand the light is even, so that its outline is clear. */
function air(c: Canvas, { x: cx, y: cy, k }: Light, p: number, hand: Light, wide = 22): void {
  const lightAt = (x: number, y: number) => k * clamp(1.05 - Math.hypot((x - cx) / 2.4, y - cy) / wide);
  c.shade((x, y) => {
    const angle = Math.atan2(y - cy, (x - cx) / 2.4) / TAU;
    const ray = lightAt(x, y) * (0.3 + 1.1 * wave(angle, 12, p) * wave(angle, 5, -2 * p));
    const light = lerp(ray, 0.7 * clamp(hand.k), Math.exp(-((toHand(hand, x, y) / 5) ** 2)));
    return dim(AIR(1.2 * light), light);
  });
  for (let i = 0; i < 7; i++) {
    const rise = fract(p * (1 + (i % 2)) + hash(i, 1));
    const [x, y] = [Math.floor(cx + 44 * (hash(i, 2) - 0.5)) + 0.5, EDGE * (1 - rise)];
    c.spark(x, y, DUST, 2 * lightAt(x, y) ** 2 * Math.sin(Math.PI * rise));
  }
}

/** The same light on the part of the board that is behind the hand. */
function haze(c: Canvas, hand: Light): void {
  c.shade((x, y) => {
    const { v } = toBoard(x, y);
    return v > FAR ? null : [...dim(AIR(0.75), 0.65), clamp(hand.k) * clamp(1.3 * clamp(v) * Math.exp(-((toHand(hand, x, y) / 2) ** 2)))];
  });
}

/** What can happen on the board. */
interface Events {
  /** How many squares the ring of light has come, and how bright the gold is. */
  reach?: number;
  gold?: number;
  /** The same for the white ring when the stone hits the board. */
  shock?: number;
  blow?: number;
  /** Where a streak of light is that slides over the lacquer, in squares. */
  glint?: number;
  /** How many squares a stone is over the board. */
  lift?(stone: { u: number; squares: number }): number;
}

function board(c: Canvas, k: number, { reach = 0, gold = 0, shock = 0, blow = 0, glint = -99, lift = () => 0 }: Events): void {
  const streak = (u: number, v: number) => bump(u + 0.5 * v, glint, 0.7);
  c.fine(3, (x, y) => {
    const { u, v } = toBoard(x, y);
    if (v > FAR) return null;
    const squares = Math.hypot(u, v);
    if (Math.abs(squares - reach) < 0.35 && gold > 0) return GOLD;
    const pool = Math.exp(-((squares / 1.4) ** 2));
    const lacquer = dim(LACQUER(0.12 + 0.09 * (FAR - v) + 0.35 * pool), 0.1 + 0.9 * Math.min(k, 1));
    return mix(lacquer, WHITE, clamp(0.25 * streak(u, v) + blow * bump(squares, shock, 0.35)));
  });
  for (const { white, u, v } of STONES) {
    const squares = Math.hypot(u, v);
    const { x: middle, y: ground, size } = toScreen(u, v, lift({ u, squares }));
    // On whole pixels, so that the small ones are sharp too.
    const [w, h] = [Math.floor(0.82 * size), Math.max(Math.round((0.72 * CAMERA.height * size ** 2) / CAMERA.zoom), 1)];
    const [left, top] = [Math.round(middle - w / 2), Math.round(ground - h / 2)];
    const lit = 0.05 + k * lerp(0.62, 0.25, (v + 1) / 3) * lerp(1.1, 0.7, Math.abs(u) / 7) + 0.4 * streak(u, v);
    // It turns to gold when the ring comes, and then shimmers.
    const golden = reach > squares ? gold : 0;
    const shimmer = lerp(1, 0.7, wave((reach - squares) / 5));
    const hot = flash(reach - squares, 1.4);
    c.shade((x, y) => {
      const [across, down] = [(x - left) / w, (y - top) / h];
      if (Math.hypot(2 * across - 1, 2 * down - 1) > 1.06) return null;
      const deep = h > 1 ? 1.5 * (down - 0.5 / h) : 0.35;
      const shine = h > 1 && y < top + 1 && Math.abs(across - 0.42) < 0.2;
      const color = white ? SHELL(deep) : shine ? GLOSS : SLATE(3 * deep);
      return mix(dim(color, lit), mix(dim(GILT(color[1]), shimmer), GILT(1), hot), golden);
    });
  }
}

/** The stone as the hand holds it or, with `flat` at 1, as it lies on the board. */
function stone(c: Canvas, { x: cx, y: cy, k }: Light, flat = 0): void {
  const [w, h] = [lerp(3.4, 4.1, flat), lerp(2.4, 1.6, flat)];
  c.fill((x, y) => (Math.hypot((x - cx) / w, (y - cy) / h) - 1) * h, WHITE, clamp(0.5 + k));
}

/** The hand is too fine to be between two pixels, and the stone goes with it. */
const whole = ({ x, y, k }: Light): Light => ({ x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5, k });
const hand = (c: Canvas, { x, y, k }: Light) => stamp(c, HAND, x - GRIP.x, y - GRIP.y, 1, (color) => dim(color, k));

/** Where the hand holds the stone, and where it puts it. */
const HELD = { x: CAMERA.x, y: 8.5 };
const PLACE = { x: CAMERA.x, y: toScreen(0, 0).y - 0.5 };

/** While it waits, the hand almost plays the stone, two times: how near it is to the board, from 0 to 1. */
function tempted(t: number): number {
  const dip = (from: number, to: number) => smooth(span(t, from, from + 0.6)) - smooth(span(t, to, to + 0.8));
  return 0.5 * dip(0.4, 1.4) + dip(2.9, 4.1);
}

/** The hand with the stone in it. */
function grip(c: Canvas, light: Light): void {
  const at = whole(light);
  haze(c, at);
  hand(c, { ...at, k: 1 });
  stone(c, at);
}

/** The hand with the stone, and what the light of the stone falls on. */
function holding(c: Canvas, light: Light, p: number, events: Events): void {
  air(c, light, p, light);
  board(c, light.k, events);
  grip(c, light);
}

/** The hand comes and goes at the top right: with `far` at 1, it is off the screen. */
const away = ({ x, y }: { x: number; y: number }, far: number) => ({ x: x + 44 * far, y: y - 16 * far });

/** How long the sections are, in seconds. */
const INTRO = 0.7;
const LOOP = 5.5;
const PLAY = 2.5;
// When the card is played: the stone hits the board, the hand goes, the ring starts and is at the edges, and the hand comes back
// and is at rest.
const CLACK = 0.16;
const LEAVE = 0.34;
const WAVE = 0.9;
const EDGES = 1.5;
const BACK = 1.75;
const REST = 2.4;

/** The ring of light, in squares a second. */
const WAVE_SPEED = 8;

/** A stone jumps when it is hit. */
const hop = (t: number) => Math.sin(Math.PI * span(t, 0, 0.14));

/** The hand puts the stone down and goes. A breath of silence. */
function putDown(c: Canvas, t: number, p: number): void {
  const down = easeIn(t / CLACK) - 1.1 * Math.sin(Math.PI * span(t, 0, 0.8 * CLACK));
  const since = t - CLACK;
  const k = since < 0 ? 1 : 0.08 + 1.1 * flash(since, 0.45);
  const light = whole({ x: PLACE.x, y: lerp(HELD.y, PLACE.y, down), k });
  const at = whole({ ...away(light, easeIn(span(t, LEAVE, LEAVE + 0.25))), k });
  // Only the sky flares up at the start: more would be too much when somebody hammers the button.
  air(c, { ...light, k: k + 0.6 * flash(t, 0.12) }, p, at);
  board(c, k, { shock: 1.1 + 16 * since, blow: 2 * flash(since, 0.3), lift: ({ squares }) => 0.3 * hop(since - squares * 0.02) });
  haze(c, at);
  hand(c, { ...at, k: 0.35 + 0.65 * Math.min(k, 1) });
  stone(c, light, clamp(down));
}

/** The ring runs from the stone to the edges, and the light in the sky grows behind it. Then the hand comes back with a new stone. */
function turn(c: Canvas, t: number, p: number): void {
  const since = t - WAVE;
  const reach = WAVE_SPEED * since;
  const near = easeOut(span(t, BACK, REST));
  const held = { ...away(HELD, 1 - near), k: 0.9 };
  const grown = span(t, WAVE, EDGES);
  const sky = 0.3 + 2.5 * easeIn(grown) + 0.9 * flash(since, 0.25) - 1.9 * smooth(span(t, EDGES, BACK + 0.2));
  // The light in the sky and on the board goes over from the old stone to the new one.
  const light = { x: lerp(PLACE.x, held.x, near), y: lerp(EDGE, held.y, near), k: lerp(sky, held.k, near) };
  air(c, light, 4 * p, held, lerp(6, 26, grown));
  board(c, lerp(lerp(0.12, 0.6, grown), held.k, near), {
    reach,
    gold: 1 - smooth(span(t, BACK, REST)),
    lift: ({ squares }) => 0.2 * hop((reach - squares) / WAVE_SPEED),
  });
  stone(c, { ...PLACE, k: 0.25 + 1.2 * flash(since, 0.7) - 1.5 * near }, 1);
  if (t > BACK) grip(c, held);
}

export default {
  intro: part(INTRO, (c, _p, t) => {
    const near = easeOut(span(t, 0.06, 0.6));
    const light = { ...away(HELD, 1 - near), k: 0.9 + flash(t, 0.2) };
    // The stones fall on the board from left to right.
    holding(c, light, (t - INTRO) / LOOP, { lift: ({ u }) => 2 * (1 - easeIn((t - 0.045 - 0.025 * u) / 0.12)) });
  }),
  loop: part(LOOP, (c, p, t) => {
    const near = tempted(t);
    const light = { x: HELD.x, y: HELD.y + 2 * near, k: 0.9 + 0.1 * wave(p, 3) + 0.2 * near };
    holding(c, light, p, { glint: lerp(-9, 11, fract(2 * p)) });
  }),
  play: part(PLAY, (c, p, t) => (t < WAVE ? putDown(c, t, p) : turn(c, t, p))),
} satisfies Scene;
