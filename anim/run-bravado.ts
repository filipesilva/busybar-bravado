// Bravado: a road at night in a long exposure. Trails of light run out of a point far ahead, bend with the road, and race past us.
import { type Canvas, type Point, type Rgb, hex, mix } from "./lib/canvas.ts";
import { TAU, clamp, flash, fract, hash, lerp, smooth, wrap } from "./lib/math.ts";
import { type Scene, part } from "./lib/scene.ts";

const INTRO_S = 1.15;
const LOOP_S = 5.5;

/** The colour of a light, and the one of its trail when it cools down. */
type Glow = readonly [light: Rgb, trail: Rgb];
const RED: Glow = [hex("#FF0C20"), hex("#C00030")];
const PINK: Glow = [hex("#FF2060"), hex("#FF0C20")];
const MAGENTA: Glow = [hex("#FF18A0"), hex("#8010E0")];
const GREEN: Glow = [hex("#08FF60"), hex("#00D080")];
const TEAL: Glow = [hex("#08F0B0"), hex("#0880E0")];
const ORANGE: Glow = [hex("#FF6000"), hex("#FF2400")];
/** The lights from the top of the screen to the bottom, for ice that hits the run. */
export const LIGHTS = [PINK, RED, GREEN, ORANGE, TEAL].map(([light]) => light);

/** A trail, from far ahead to a point on the edge of the screen. */
interface Trail {
  to: Point;
  glow: Glow;
  /** Its width at the edge in pixels, how bright its lights are, and how many of them pass in a loop. */
  wide: number;
  hot: number;
  lights: number;
}
const trail = (x: number, y: number, glow: Glow, wide: number, hot: number, lights: number): Trail =>
  ({ to: [x, y], glow, wide, hot, lights });

const TRAILS = [
  trail(0, 1.5, PINK, 2, 5, 4),
  trail(23, 0, PINK, 1.8, 5, 4),
  trail(38.5, 0, RED, 1, 2, 3),
  trail(54, 0, RED, 1, 2, 5),
  trail(67, 0, PINK, 1.5, 4, 4),
  trail(72, 3.5, RED, 1.2, 2.5, 5),
  trail(0, 6.5, RED, 1, 1, 5),
  trail(0, 11.5, MAGENTA, 2.2, 5, 4),
  trail(6, 16, MAGENTA, 1, 2, 5),
  trail(21, 16, GREEN, 2, 6, 4),
  trail(31.5, 16, TEAL, 1, 1.5, 5),
  trail(39.5, 16, ORANGE, 1, 2, 4),
  trail(50, 16, GREEN, 1.6, 5, 5),
  trail(63, 16, TEAL, 1.2, 1.5, 4),
  trail(72, 13, ORANGE, 1.6, 4, 4),
  trail(72, 8.5, GREEN, 1, 1.2, 5),
];
/** The row between the trails above, which are red, and the ones on the road. */
const HORIZON = 7;

/** The road as it is now: the point where all trails come from, and the one that they seem to come from once they are close. */
interface Road {
  far: Point;
  near: Point;
}
/** How much of the way to the edge is in the bend. */
const BEND = 0.2;

/** The bend gets tighter and then wider in each loop. */
function roadAt(p: number): Road {
  const turn = Math.sin(TAU * p);
  return { far: [47 + 2 * turn, 6 + 0.4 * Math.sin(TAU * 2 * p)], near: [40 - 2 * turn, 7.3] };
}

/** Where a trail is when it is `s` near to us: 0 is far ahead, 1 is the edge. */
function placeOf({ to }: Trail, { far, near }: Road, s: number): Point {
  const bend = 1 - Math.exp(-s / BEND);
  const level = near[1] + (to[1] > HORIZON ? 0.8 : -0.8);
  return [lerp(far[0], near[0], bend) + (to[0] - near[0]) * s, lerp(far[1], level, bend) + (to[1] - level) * s];
}

/** How long a light takes from far ahead to the edge, and how much it speeds up on the way. */
const TRAVEL_S = 1.2;
const RUSH = 4;
/** How long the trail behind a light glows, and the light that stays between two of them. */
const TRAIL_S = 1;
const EMBER = 0.04;
/** How often lights run along all trails at once. */
const SURGE_S = LOOP_S / 2;

/** How much a trail glows, from 0 to 1, `since` seconds after a light came by. */
const after = (since: number) => smooth(since / 0.04) * clamp(1 - since / TRAIL_S) ** 1.3;

/** How much trail `i` glows at time `t` where it is `s` near to us: from its own lights, and from the surge that comes along all trails. */
function glowAt(i: number, t: number, s: number): number {
  const left = t - TRAVEL_S * s ** (1 / RUSH);
  const { lights } = TRAILS[i];
  const every = LOOP_S / lights;
  const at = left + hash(i, 1) * LOOP_S;
  const strong = 0.4 + 0.6 * hash(i, wrap(Math.floor(at / every), lights), 2);
  return strong * after(wrap(at, every)) + 0.5 * after(wrap(left - 0.5 - 0.25 * hash(i, 5), SURGE_S));
}

/** Leaves light on a short stretch of a trail, in as many lines side by side as it needs for its width. */
function leaveLight(c: Canvas, from: Point, to: Point, wide: number, color: Rgb, k: number): void {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const beside = Math.max(wide - 1, 0);
  const lines = Math.ceil(beside * 2) + 1;
  for (let j = 0; j < lines; j++) {
    const aside = lines > 1 ? (beside * (j / (lines - 1) - 0.5)) / length : 0;
    c.spark(to[0] - dy * aside, to[1] + dx * aside, color, (k * length * Math.max(wide, 1)) / lines);
  }
}

const STEPS = 160;
/** Walks along every trail and leaves its light. `glow` gives null where there is no trail yet. */
function drawTrails(c: Canvas, road: Road, glow: (i: number, s: number) => number | null): void {
  TRAILS.forEach((one, i) => {
    let from = placeOf(one, road, 0);
    for (let step = 1; step <= STEPS; step++) {
      const s = 1.05 * (step / STEPS) ** 2;
      const to = placeOf(one, road, s);
      const k = glow(i, s);
      if (k !== null) {
        // Far ahead all trails are in one place, where red and green would mix to mud: only the red ones show there.
        const away = Math.hypot(to[0] - road.far[0], to[1] - road.far[1]);
        const clear = one.to[1] > HORIZON ? smooth(s / 0.35) * smooth((away - 1) / 6) : clamp(0.15 + 1.7 * s);
        leaveLight(c, from, to, one.wide * s, mix(one.glow[1], one.glow[0], clamp(k * 2)), (EMBER + one.hot * k) * clear);
      }
      from = to;
    }
  });
  c.bloom(0.03);
}

/** The light far ahead. `flare` is how much of it runs along the horizon, as in a lens. */
function drawGlare(c: Canvas, [x0, y0]: Point, size: number, k: number, flare = 0): void {
  c.each((x, y) => {
    const [dx, dy] = [Math.abs(x + 0.5 - x0), Math.abs(y + 0.5 - y0)];
    c.light(x, y, PINK[0], k * Math.exp(-Math.hypot(dx / 1.4, dy) / size) + flare * Math.exp(-dx / 14 - (dy / 0.7) ** 2));
  });
}

/** How much of the loop the intro runs through on top of its own length. It is fastest in the middle. */
const KICK_S = 1.6;

export default {
  intro: part(INTRO_S, (c, p, t) => {
    const { far, near } = roadAt(0);
    const bend = smooth(p);
    const road: Road = { far, near: [lerp(far[0], near[0], bend), lerp(far[1], near[1], bend)] };
    const run = (p - 1) * INTRO_S - KICK_S * (1 - smooth(p));
    drawTrails(c, road, (i, s) => {
      // The trails shoot out of the flash white-hot. Trails that are next to each other have very different speeds.
      const since = t + 0.04 - (0.16 + 0.16 * fract(i * 0.618)) * s ** 0.4;
      return since < 0 ? null : glowAt(i, run, s) + (0.3 + 1.3 * smooth(2 * s)) * flash(since, 0.4);
    });
    drawGlare(c, far, 0.6 + 0.9 * flash(t, 0.3), 9 + 60 * flash(t, 0.2), 12 * flash(t, 0.25));
  }),
  loop: part(LOOP_S, (c, p) => {
    const road = roadAt(p);
    drawTrails(c, road, (i, s) => glowAt(i, p * LOOP_S, s));
    drawGlare(c, road.far, 0.6, 9);
  }),
} satisfies Scene;
