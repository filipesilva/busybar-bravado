// Revolver: a revolver of teal neon fires one yellow shot to the left, for one subroutine.
// It kicks up, its hammer cocks, its cylinder turns to the next chamber, and it fades.
import { BLACK, Canvas, WHITE, hex, line, mix, ramp } from "./lib/canvas.ts";
import { TAU, clamp, easeOut, flash, hash, lerp, span, track } from "./lib/math.ts";
import { FRAME, NOTHING, STRIKE, type Scene, part } from "./lib/scene.ts";
import { sprite, stamp } from "./lib/sprite.ts";

const TEAL = hex("#2BFFD0");
const SHEEN = hex("#00A888");
const DEEP = hex("#006A56");
const INSIDE = hex("#001A16");
const GLINT = hex("#D8FFF4");
const BRASS = hex("#FFC21A");
const SMOKE = hex("#7FD8D0");
/** Fire, from embers to white. */
const FIRE = ramp("#000000", "#7A1200", "#F06000", "#FFC414", "#FFF0A0", "#FFFFFF");

/** The gun without its cylinder and its hammer. */
const GUN = sprite(`
............................
............................
.TT.........................
TTTTTTTTTTTTTTTTTTTTT.......
TmmmmmmT........yTTTTT......
TkkkkkkT........yTmmmmT.....
TkkkkkkT........yTmmmmmT....
TTTTTTTT........yTkmmmmT....
.TmmmmmT........yTkmmttmT...
..TTTTTTTTTTTTTTTTkmmttmT...
.........T..T....TTkmttmT...
.........T..TT...T.TkmttmT..
.........TT.....TT.TkmttmT..
...........TTTTTT..TkmmttmT.
....................TkmmttmT
....................TTTTTTTT
`, { T: TEAL, t: SHEEN, m: DEEP, k: INSIDE, y: BRASS });
const HAMMER = sprite(`
.TTT
.TmT
TmT.
TTT.
`, { T: TEAL, m: DEEP });
/** The rows of the cylinder, from one chamber to the next. */
const FLUTES = [GLINT, DEEP, TEAL];
const CYLINDER = { left: 8, top: 4, w: 8, h: 5 };

/** Where the gun is, the end of its barrel, and what it turns around when it kicks. */
const LEFT = 44;
const MUZZLE = { x: 43.5, y: 6 };
const WRIST = { x: 65, y: 12 };
/** Where the end of the barrel is when the gun has kicked by `k`. */
const muzzleAt = (k: number) => ({ x: MUZZLE.x + 3.2 * k, y: MUZZLE.y - 2.1 * k });

const GUN_S = 0.7;
/** When the hammer clicks, and the neon starts to go out. */
const CLICK = 0.34;
const OFF = 0.54;

/** The kick, from 0 to 1. It goes a bit too far on its way back. */
const KICK = track(easeOut, [0, 0], [0.08, 1], [0.12, 1], [0.29, -0.15], [0.37, 0]);
/** How far the hammer is cocked, and the cylinder has turned to the next chamber. */
const COCK = track(easeOut, [0.2, 0], [CLICK, 1]);

/**
 * Turns a picture up around the wrist, and moves it back and down, so that all of the gun stays on the screen.
 * It takes three shears of whole pixels, which keeps thin lines whole.
 */
function kicked(c: Canvas, k: number): void {
  const angle = 0.25 * k;
  const [a, b] = [Math.tan(angle / 2), -Math.sin(angle)];
  c.warp((x, y) => {
    let [u, v] = [x - Math.round(k) - WRIST.x, y - Math.round(3 * k) - WRIST.y];
    u += Math.round(a * v);
    v += Math.round(b * u);
    u += Math.round(a * v);
    return [u + WRIST.x, v + WRIST.y];
  });
}

/** The gun with a dark line around it, lit by the fire at its muzzle. */
function gun(c: Canvas, cock: number, lit: number): void {
  const plain = new Canvas();
  stamp(plain, GUN, LEFT, 0);
  const { left, top, w, h } = CYLINDER;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) plain.paint(LEFT + left + x, top + y, FLUTES[(y + 3 - Math.round(3 * cock)) % 3]);
  stamp(plain, HAMMER, LEFT + 21 + Math.round(2 * cock), Math.round(cock));
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    plain.each((x, y) => c.paint(x + dx, y + dy, BLACK, plain.at(x, y).a));
  plain.each((x, y) => {
    const { c: color, a } = plain.at(x, y);
    const near = lit * Math.exp(-Math.hypot(x - MUZZLE.x, y - MUZZLE.y) / 7);
    c.paint(x, y, mix(color, FIRE(0.7), near * Math.max(...color)), a);
  });
}

/** A star of fire with hard edges. Each ray is [its angle, its length], and `heat` is the light in the middle, up to 1. */
function star(c: Canvas, { x: cx, y: cy }: Spot, rays: (readonly [number, number])[], wide: number, heat: number): void {
  c.each((x, y) => {
    const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
    const deep = Math.max(1 - Math.hypot(dx, dy) / wide, ...rays.map(([angle, length]) => {
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      const off = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
      return along < 0 ? 0 : 1 - along / length - off / wide;
    }));
    if (deep > 0) c.paint(x, y, FIRE(heat * (0.55 + 0.6 * deep)));
  });
}
type Spot = { x: number; y: number };

/** The fire at the muzzle: mostly to the left, with another shape in each frame. */
function blast(c: Canvas, at: Spot, frame: number): void {
  const [size, heat] = [[1, 1], [1.1, 0.9], [0.65, 0.7], [0.35, 0.55]][frame] ?? [0, 0];
  if (!size) return;
  const rays = Array.from({ length: 9 }, (_, i): [number, number] => {
    const side = 0.5 * (i - 4) + 0.25 * (hash(frame, i) - 0.5);
    return [Math.PI + side, size * ((i + frame) % 2 ? 7 : 15 - 3 * Math.abs(side)) * (0.8 + 0.4 * hash(frame, i, 1))];
  });
  star(c, at, rays, 3.4 * size, heat);
}

/** The shot: it reaches the ice in the third frame, and its light stays in the air for a moment. */
function shot(c: Canvas, t: number, frame: number): void {
  const left = 1 - span(t, STRIKE.t, STRIKE.t + 0.14);
  if (left <= 0) return;
  const reach = Math.min((frame + 1) / (STRIKE.frame + 0.5), 1);
  const [x, y] = [lerp(MUZZLE.x, STRIKE.x, reach), lerp(MUZZLE.y, STRIKE.y, reach)];
  c.glow(line(MUZZLE.x, MUZZLE.y, x, y, 3 * left), FIRE(0.25 + 0.4 * left), left, 0.7);
  c.glow(line(MUZZLE.x, MUZZLE.y, x, y, 1.3 * left), FIRE(0.3 + 0.7 * left), 1.5 * left);
}

/** Sparks where the shot lands. They fly on to the left, fall, and cool. */
function impact(c: Canvas, t: number, frame: number): void {
  if (t < 0) return;
  const size = 1 - t / 0.16;
  if (size > 0) {
    const rays = Array.from({ length: 10 }, (_, i): [number, number] => [
      ((i + 0.5 * hash(frame, i, 2)) / 10) * TAU,
      ((i + frame) % 2 ? 5 : 11) * (0.8 + 0.4 * hash(frame, i, 3)) * (0.5 + 0.5 * size),
    ]);
    star(c, STRIKE, rays, 3 * size, 0.5 + 0.5 * size);
  }
  for (let i = 0; i < 24; i++) {
    const life = 0.18 + 0.3 * hash(i, 4);
    const angle = Math.PI + (hash(i, 5) - 0.5) * 4.6;
    const speed = 8 + 20 * hash(i, 6);
    // A spark is a short line: where it is, and where it was a moment ago.
    for (const ago of [0.016, 0]) {
      const age = t - ago;
      if (age < 0 || age > life) continue;
      const far = speed * easeOut(age / 0.4);
      c.paint(STRIKE.x + Math.cos(angle) * far * 1.3, STRIKE.y + Math.sin(angle) * far + 70 * age * age, FIRE((ago ? 0.7 : 1) - (0.7 * age) / life));
    }
  }
}

/** A thin curl of smoke from the muzzle. */
function smoke(c: Canvas, at: Spot, t: number): void {
  if (t < 0) return;
  for (let i = 0; i < 24; i++) {
    const age = i / 24;
    if (age * 0.45 > t) return;
    const x = at.x - 10 * age + 3 * age * Math.sin(8 * age - 11 * t);
    c.spark(x, at.y - 1.5 - 6 * age, SMOKE, 0.5 * (1 - age) * clamp(1.5 - t / 0.3));
  }
}

/** A glint in the shape of a cross. */
function glint(c: Canvas, x: number, y: number, k: number): void {
  for (let i = -3; i <= 3; i++) for (const [dx, dy] of [[i, 0], [0, i]]) c.light(x + dx, y + dy, WHITE, clamp(k * 4 - Math.abs(i)));
}

/** Neon does not fade: it flickers and goes out. */
const neon = (t: number) => (t < OFF ? 1 : [0.35, 0.85, 0.2, 0.5, 0][Math.floor((t - OFF) / FRAME)] ?? 0);

const scene: Scene = {
  over: true,
  intro: part(GUN_S, (c, _p, t, frame) => {
    const on = neon(t);
    c.each((x, y) => c.paint(x, y, BLACK, 0.75 * clamp((GUN_S - FRAME - t) / 0.15) * clamp((x - 36) / 10)));
    const it = new Canvas();
    gun(it, COCK(t), 1.5 * flash(t, 0.12));
    kicked(it, KICK(t));
    smoke(c, muzzleAt(KICK(t)), t - 0.12);
    c.draw(it, on);
    glint(c, LEFT + 25, 2, clamp(1 - Math.abs(t - CLICK - 0.03) / 0.07));
    shot(c, t, frame);
    blast(c, muzzleAt(KICK(t)), frame);
    impact(c, t - STRIKE.t, frame);
  }),
  loop: NOTHING,
};

export default scene;
