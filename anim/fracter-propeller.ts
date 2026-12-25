// Propeller: the bronze screw of a ship. It comes in from the runner, bites into the ice, churns up green water, and
// drives on through, out at the left. Its wake of foam and bubbles stays for a moment.
import { type Canvas, type Rgb, line, ramp, ring } from "./lib/canvas.ts";
import { TAU, clamp, easeIn, easeOut, fract, hash, lerp, noise, smooth, span } from "./lib/math.ts";
import { FRAME, NOTHING, STRIKE, type Scene, part } from "./lib/scene.ts";

const BRONZE = ramp("#0C0400", "#5A3000", "#B07010", "#FFB830", "#FFF0A0");
const SEA = ramp("#000A06", "#004A30", "#00A85C", "#10FF78", "#80FFB8", "#F0FFF4");
const SHADOW: Rgb = [0, 0.004, 0.003];

const BLADES = 3;
/** From the middle of the propeller to the end of its hub, and to the tips of its blades. */
const HUB = 1.8;
const TIPS = 7.5;
/** How far the water around it is churned up. */
const REACH = 14.5;

const START = 62;
const TOUCH = STRIKE.x + TIPS - 1;
const DEEP = 7;
/** When the ice gives way, and when the propeller is out of the picture. */
const THROUGH = 0.34;
const GONE = 0.56;

/** Where the middle of the propeller is. */
function at(t: number): number {
  if (t < STRIKE.t) return lerp(START, TOUCH, t / STRIKE.t);
  const shake = 0.4 * Math.sin((t - STRIKE.t) * 190) * (1 - span(t, THROUGH, GONE));
  return TOUCH - DEEP * span(t, STRIKE.t, THROUGH) + shake - 42 * easeIn(span(t, THROUGH - 0.06, GONE));
}
/** How many times it has turned. It gets faster as it bites, and slower when it is through. */
const turnAt = (t: number) => 1.5 * t + 0.75 * smooth(t / 0.42);

/** The light of the blades at a point, from 0 to 1, when the propeller has turned by `turn`. */
function blade(r: number, angle: number, turn: number): number {
  const s = (r - HUB) / (TIPS - HUB);
  const half = 0.36 * Math.sqrt(clamp(1 - ((s - 0.45) / 0.58) ** 2));
  const across = fract(BLADES * (angle - turn + 0.12 * s * s)) - 0.5;
  if (s > 1 || Math.abs(across) > half) return 0;
  const fromFront = ((half - across) * TAU * r) / BLADES;
  return fromFront < 1 ? 1 : lerp(0.42, 0.82, (across / half + 1) / 2);
}

const LOOKS = 8;
const SHUTTER = 1.3 * FRAME;
/** The propeller. The front edge of a blade is sharp, and it leaves a trail when it is fast. */
function propeller(c: Canvas, t: number): void {
  const x0 = at(t);
  const looks = Array.from({ length: LOOKS }, (_, i) => ({ turn: turnAt(t - (i / LOOKS) * SHUTTER), k: 1 - i / LOOKS }));
  c.fine(4, (px, py) => {
    const [x, y] = [px - x0, py - STRIKE.y];
    const r = Math.hypot(x, y);
    if (r > TIPS + 0.8) return null;
    if (r < HUB) return [...BRONZE(r < HUB - 0.6 ? 1 : 0.12), 1];
    const angle = Math.atan2(y, x) / TAU;
    const heat = Math.max(...looks.map(({ turn, k }) => k * blade(r, angle, turn)));
    // It is lit from the top left.
    return heat > 0 ? [...BRONZE(heat * (0.9 + 0.1 * Math.cos(TAU * (angle + 0.36)))), 1] : [...SHADOW, 0.96];
  });
}

/** The water that it churns up: arms that turn with it, broken up into foam. */
function churn(c: Canvas, t: number): void {
  const [x0, turn] = [at(t), turnAt(t)];
  const reach = lerp(TIPS + 3, REACH, smooth(span(t, STRIKE.t, 0.25)));
  c.fine(3, (px, py) => {
    const [x, y] = [px - x0, py - STRIKE.y];
    const r = Math.hypot(x, y);
    if (r < TIPS || r > reach) return null;
    const out = (r - TIPS) / (reach - TIPS);
    const arm = fract(BLADES * (Math.atan2(y, x) / TAU - turn + (r - TIPS) / 36));
    const front = arm > 0.7 ? 1 : Math.exp((arm - 0.7) / 0.15);
    const foam = front * (0.45 + 1.1 * noise(px * 0.7 + 9 * t, py * 0.7, t * 25));
    return [...SEA(0.2 + 0.78 * foam * (1 - 0.5 * out)), Math.max(0.94 * smooth(2 * (1 - out)), foam * smooth(3 * (1 - out)))];
  });
}

/** The water that it pushes back: green streaks, with the helix of foam that the tips leave. */
function wake(c: Canvas, t: number): void {
  const x0 = at(t) + 3;
  const long = 34;
  const calm = span(t, THROUGH, GONE);
  if (calm === 1) return;
  c.fine(2, (x, y) => {
    const along = (x - x0) / long;
    if (along < 0 || along > 1) return null;
    const edge = (TIPS - 1.5 * along - Math.abs(y - STRIKE.y)) / 2;
    const streak = noise(0.16 * x - 26 * t, y * 1.1 + 3 * Math.sin(0.2 * x));
    // It does not fade: it breaks up into patches.
    const whole = smooth(4 * (streak - 1.2 * calm + 0.2));
    return [...SEA(0.08 + 0.36 * streak * (1 - along)), 0.95 * whole * smooth(edge) * smooth(2 * (1 - along))];
  });
  for (let i = 0; i < BLADES; i++)
    for (let x = x0; x < x0 + long; x += 0.2) {
      const along = (x - x0) / long;
      const angle = TAU * (i / BLADES + turnAt(t) * 1.5 - (x - x0) / 26);
      const near = 0.5 + 0.5 * Math.cos(angle);
      c.spark(x, STRIKE.y + (TIPS - 1.5 * along) * Math.sin(angle), SEA(0.4 + 0.5 * near * (1 - along)), (1 - calm) * (0.05 + 0.6 * near) * (1 - along));
    }
}

/** A wave runs out over the ice from where it bites, with foam on its crest. */
function wave(c: Canvas, since: number): void {
  const p = since / 0.22;
  if (since < 0 || p > 1) return;
  const far = lerp(8, 24, easeOut(p));
  c.fine(3, (px, py) => {
    const [x, y] = [px - STRIKE.x - 4, py - STRIKE.y];
    const behind = far - Math.hypot(x, y) + 5 * (noise(px * 0.5, py * 0.5, 3) - 0.5);
    if (x > 0 || behind < 0) return null;
    const foam = Math.min(1.6 * Math.exp(-behind / lerp(2.4, 1.4, p)), 1);
    return [...SEA(lerp(0.12, 1, foam) - 0.2 * p), smooth(4 * foam) * smooth(2.5 * (1 - p))];
  });
}

const DROPS = 18;
/** Drops of water that fly off that wave, and fall. */
function drops(c: Canvas, since: number): void {
  if (since < 0) return;
  for (let i = 0; i < DROPS; i++) {
    const age = since + 0.7 * FRAME;
    const life = 0.16 + 0.2 * hash(i, 1);
    if (age > life) continue;
    const angle = TAU * (0.5 + 0.45 * (hash(i, 2) - 0.5));
    const speed = 150 + 150 * hash(i, 3);
    const place = (s: number) => [STRIKE.x + speed * s * Math.cos(angle), STRIKE.y + 0.7 * speed * s * Math.sin(angle) + 200 * s * s] as const;
    c.fill(line(...place(age - 0.012), ...place(age), 1.3), SEA(0.95 - 0.4 * (age / life)), 1.5 * (1 - (age / life) ** 3));
  }
}

const BUBBLES = 12;
/** Bubbles that rise in the wake. */
function bubbles(c: Canvas, t: number): void {
  for (let i = 0; i < BUBBLES; i++) {
    const born = 0.1 + 0.38 * (i / BUBBLES);
    const age = (t - born) / 0.2;
    if (age < 0 || age > 1) continue;
    const x = at(born) + 6 + 14 * hash(i, 1) + 8 * age;
    const y = lerp(4, 15, hash(i, 2)) - 5 * age;
    c.glow(ring(x, y, 0.8 + 0.8 * hash(i, 3), 0.7), SEA(0.75), 1.2 * (1 - age ** 3));
  }
}

export default {
  over: true,
  intro: part(0.68, (c, _p, t) => {
    wake(c, t);
    bubbles(c, t);
    wave(c, t - STRIKE.t);
    if (t < GONE) churn(c, t);
    drops(c, t - STRIKE.t);
    if (t < GONE) propeller(c, t);
  }),
  loop: NOTHING,
} satisfies Scene;
