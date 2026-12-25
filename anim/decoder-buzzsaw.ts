// Buzzsaw: a blazing circular saw comes in from the right, bites into the ice, and is gone. Sparks and splinters of
// glass fly, and the cut glows for a moment.
import { BLACK, type Canvas, type Point, W, circle, hex, line, mix, polygon, ramp } from "./lib/canvas.ts";
import { TAU, clamp, easeIn, easeOut, flash, fract, hash, lerp, span } from "./lib/math.ts";
import { FRAME, NOTHING, STRIKE, type Scene, part } from "./lib/scene.ts";

const CUT_S = 0.8;
/** How long the saw stays in the ice, and when it is out of the picture. */
const BITE_S = 0.25;
const GONE = 0.58;

/** What is soft or smeared gets cooler, and not grey. */
const HEAT = ramp("#000000", "#8A0E00", "#FF3C00", "#FF9000", "#FFD21A", "#FFF2A0", "#FFFFFF");
const GLASS = hex("#0A8CE8");
const EDGE = hex("#9CF0FF");

const TEETH = 8;
/** From the middle of the saw to the ground of its teeth, and to their tips. */
const DISC = 6;
const TIPS = 9.8;
const TURNS_S = 1.25;

const START = 64;
const TOUCH = STRIKE.x + TIPS * 0.76;
const DEEP = 4;

/** Where the middle of the saw is. */
function sawAt(t: number): number {
  if (t < STRIKE.t) return lerp(START, TOUCH, t / STRIKE.t);
  const since = t - STRIKE.t;
  const shake = 0.35 * Math.sin(since * 210);
  return TOUCH - DEEP * easeOut(since / BITE_S) + shake + 58 * easeIn(span(t, STRIKE.t + BITE_S, GONE));
}

/** The heat of the saw at a point from its middle, and how much it covers there. */
function blade(flat: number, dy: number, turn: number): readonly [heat: number, cover: number] {
  // It leans to the right, as on the card.
  const dx = (flat + 0.32 * dy) / 0.76;
  const r = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) / TAU - turn;
  // Each tooth rises slowly, and falls at once: it cuts with its steep side.
  const tooth = fract(angle * TEETH);
  const edge = lerp(DISC, TIPS, clamp(tooth * 1.15) ** 1.2);
  if (r > edge) return [0, r < edge + 1.8 ? 0.9 : 0];
  if (r > DISC - 0.4) return [lerp(0.55, 0.92, tooth ** 1.5), 1];
  if (r < 1.4) return [0.2, 1];
  if (r < 2.7) return [0.92, 1];
  if (r < 3.9) return [0.24, 1];
  return [0.74, 1];
}

const LOOKS = 16;
const SHUTTER = 0.3 * FRAME;
/** The saw as a camera sees it: the mean of many looks in each pixel, while the shutter is open. */
function saw(c: Canvas, t: number): void {
  if (t > GONE) return;
  const hot = 1 + 0.25 * flash(t - STRIKE.t, 0.15);
  const looks = Array.from({ length: LOOKS }, (_, i) => {
    const now = t + (((i * 7) % LOOKS) / LOOKS) * SHUTTER;
    return { x: ((i % 4) + 0.5) / 4 - sawAt(now), y: (Math.floor(i / 4) + 0.5) / 4 - STRIKE.y, turn: now * TURNS_S };
  });
  c.each((x, y) => {
    let [heat, cover] = [0, 0];
    for (const look of looks) {
      const [h, a] = blade(x + look.x, y + look.y, look.turn);
      heat += h / LOOKS;
      cover += a / LOOKS;
    }
    if (cover > 0) c.paint(x, y, HEAT(heat * hot), cover * 1.3);
  });
}

/** Streaks of light behind the saw as it comes in. */
const WAKE = [
  { y: 1, long: 26, color: hex("#00E0A0") },
  { y: 4, long: 14, color: hex("#1E90FF") },
  { y: 6, long: 30, color: hex("#20FFC8") },
  { y: 10, long: 20, color: hex("#1E90FF") },
  { y: 12, long: 32, color: hex("#00E0A0") },
  { y: 14, long: 12, color: hex("#20FFC8") },
];
function wake(c: Canvas, t: number): void {
  const from = sawAt(t);
  for (const { y, long, color } of WAKE)
    for (let x = Math.ceil(from); x < W; x++) c.light(x, y, color, 1.5 * flash(t, 0.55) * clamp(1 - (x - from) / long));
}

/** The cut that shows when the saw leaves: white-hot at first, and then it cools down and closes from its ends. */
function cut(c: Canvas, t: number): void {
  const left = 1 - (t - STRIKE.t) / (CUT_S - STRIKE.t - FRAME);
  if (t < STRIKE.t || left <= 0) return;
  const [from, to] = [lerp(32, STRIKE.x - DEEP - 3, left ** 0.4), Math.min(lerp(33, 48, left ** 0.6), sawAt(t) + DISC)];
  const groove = line(from, STRIKE.y + 0.8, to, STRIKE.y - 0.8, 1 + left);
  c.fill((x, y) => groove(x, y) - 1, BLACK, 0.8 * left);
  c.fill(groove, HEAT(0.25 + 0.65 * left), clamp(3 * left));
}

const EMBERS = 7;
/** Drops of molten glass fall out of the cut. */
function embers(c: Canvas, t: number): void {
  for (let i = 0; i < EMBERS; i++) {
    const age = (t - STRIKE.t - BITE_S - 0.2 * hash(i, 7)) / 0.3;
    if (age < 0 || age > 1) continue;
    const x = STRIKE.x - DEEP + 20 * ((i + hash(i, 8)) / EMBERS);
    for (let k = 0; k < 2; k++) c.paint(x, STRIKE.y + 1 + 9 * age * age - k, HEAT(0.62 - 0.35 * age - 0.15 * k), 1 - age ** 4);
  }
}

const RAYS = 11;
const SPARKS = 60;
const SPRAY_S = 0.28;
/** Sparks fly where the teeth go, up and to the left, and fall. */
function sparks(c: Canvas, t: number): void {
  for (let i = 0; i < SPARKS; i++) {
    // Many at once when it strikes, and then a steady spray.
    const born = STRIKE.t + SPRAY_S * clamp(i / SPARKS - 0.3);
    const age = (t - born) / (0.1 + 0.16 * hash(i, 1));
    if (age < 0 || age > 1) continue;
    const angle = lerp(0.5, 1.2, hash(i, 2)) * Math.PI;
    const speed = 90 + 150 * hash(i, 3);
    const from = sawAt(born) - TIPS + 1;
    for (let k = 7; k >= 0; k--) {
      const s = t - born - k * 0.0045;
      if (s < 0) continue;
      const [x, y] = [from + Math.cos(angle) * speed * s, STRIKE.y - Math.sin(angle) * speed * 0.6 * s + 90 * s * s];
      c.paint(x, y, HEAT(1 - 0.45 * age - 0.07 * k), 1 - age ** 4);
    }
  }
}

/** Splinters: where each goes, how it turns, and how big it is. */
const SPLINTERS = [
  { vx: -56, vy: -14, spin: 4, r: 6.4 },
  { vx: -40, vy: 22, spin: -5, r: 4.6 },
  { vx: 18, vy: -44, spin: 11, r: 3.6 },
  { vx: 46, vy: 30, spin: -10, r: 3.6 },
];

/** Glass, with bright edges, that flashes as it turns. */
function splinters(c: Canvas, since: number): void {
  if (since < 0) return;
  SPLINTERS.forEach(({ vx, vy, spin, r }, i) => {
    const [x, y] = [STRIKE.x + vx * since, STRIKE.y + vy * since + 30 * since * since];
    const corner = (at: number, far: number): Point => [
      x + r * far * Math.cos(at * TAU + spin * since + i),
      y + r * far * Math.sin(at * TAU + spin * since + i),
    ];
    const shape = polygon(corner(0, 1.3), corner(0.36, 0.8), corner(0.55, 1), corner(0.8, 0.6));
    const glint = Math.max(Math.sin(spin * since * 1.5 + i * 2), 0) ** 6;
    const gone = clamp(1.6 - since / 0.3);
    c.fill((px, py) => shape(px, py) - 0.8, BLACK, 0.8 * gone);
    c.fill(shape, mix(GLASS, EDGE, 0.8 * glint), gone);
    c.fill((px, py) => Math.abs(shape(px, py) + 0.4) - 0.3, EDGE, gone);
  });
}

/** White light where the teeth hit, with rays for a moment. */
function impact(c: Canvas, since: number): void {
  if (since < 0 || since > BITE_S) return;
  const x = STRIKE.x - DEEP * easeOut(since / BITE_S);
  c.glow(circle(x, STRIKE.y, 1.5), HEAT(0.85), 1 + 0.4 * Math.sin(since * 170), 1.2);
  const reach = 13 * flash(since, 0.12);
  for (let i = 0; i < RAYS; i++) {
    const angle = ((i + 0.3 * hash(i, 5)) / RAYS) * TAU;
    for (let r = 0; r < reach * (0.5 + 0.5 * hash(i, 6)); r++)
      c.paint(x + 1.3 * r * Math.cos(angle), STRIKE.y + r * Math.sin(angle), HEAT(1 - (0.5 * r) / reach));
  }
}

export default {
  over: true,
  intro: part(CUT_S, (c, _p, t) => {
    const since = t - STRIKE.t;
    cut(c, t);
    embers(c, t);
    wake(c, t);
    splinters(c, since);
    saw(c, t);
    impact(c, since);
    sparks(c, t);
  }),
  loop: NOTHING,
} satisfies Scene;
