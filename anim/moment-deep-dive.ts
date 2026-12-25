// Deep Dive: a diver of light with a long tail of green and teal swims down to a reef of glowing plants. When it is played,
// the diver falls through the eight layers of the server, faster and faster, down to the light at the bottom. Everything holds
// its breath, the diver touches the light, and it drinks all the light of the sea, the diver last. Two pearls are left in the dark.
import { BLACK, Canvas, H, type Point, type Rgb, W, WHITE, circle, dim, hex, line, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeOut, flash, fract, hash, lerp, loopNoise, noise, overshoot, smooth, span, wave, wrap } from "./lib/math.ts";
import { FRAME, type Scene, part } from "./lib/scene.ts";
import { type Sprite, sprite, stamp } from "./lib/sprite.ts";

const INTRO_S = 0.7;
const LOOP_S = 5.6;
const PLAY_S = 4.2;

const GREEN = hex("#20FF70");
const CYAN = hex("#10D0FF");
const WARM = hex("#FFC820");
const COLD = hex("#00A8FF");

const add = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const rows = (art: string) => art.trim().split("\n").map((row) => row.trim());

// ---- the water

function water(c: Canvas, p: number, k: number): void {
  c.shade((x, y) => {
    const haze = loopNoise(x * 0.09 + 3, y * 0.16, p, 1) * clamp(1.1 - x / 44);
    const lit = k * clamp(2 * haze - 0.75) ** 1.4;
    return [0.03 * lit, 0.012 * lit, 0.2 * lit];
  });
}

const BUBBLES = Array.from({ length: 12 }, (_, i) => ({ x: hash(i, 1) * W, at: hash(i, 2), near: hash(i, 3), sway: hash(i, 4) }));
function bubbles(c: Canvas, p: number): void {
  for (const { x, at, near, sway } of BUBBLES) {
    const y = H + 2 - fract(at + p * (1 + Math.round(2 * near))) * (H + 4);
    c.spark(x + Math.sin(TAU * (p * 4 + sway)), y, mix(COLD, hex("#90FFE8"), near), 0.1 + 0.5 * near ** 2);
  }
}

// ---- the reef

/** The light that the diver swims to. */
const LIGHT = { x: 59, y: 10.5 };
/** Where the light is on the screen, and how near the reef is. */
interface View {
  x: number;
  y: number;
  zoom: number;
}
const HERE: View = { ...LIGHT, zoom: 1 };

interface Blade {
  root: number;
  tip: readonly [x: number, y: number];
  bend: number;
  wide: number;
  edge: Rgb;
  body: Rgb;
}
const blade = (root: number, x: number, y: number, bend: number, wide: number, edge: string, body: string): Blade => ({
  root,
  tip: [x, y],
  bend,
  wide,
  edge: hex(edge),
  body: hex(body),
});
/** Glowing plants that stand around the light like a crown, and a few small ones in the dark. */
const BLADES = [
  blade(31, 29, 11, 0.4, 1.6, "#2838A0", "#080830"),
  blade(35, 36.5, 10, -0.4, 1.8, "#3048B0", "#080838"),
  blade(39, 38, 12.5, 0.2, 1.4, "#205080", "#040C28"),
  blade(50, 43.5, 10, 1, 2.4, "#30D0C0", "#082858"),
  blade(54, 47.5, 5, 1.5, 2.8, "#C0FF40", "#087048"),
  blade(57, 53, 9.5, 0.6, 2.2, "#FFE040", "#0A6858"),
  blade(63, 62.5, 0, 1.4, 3.6, "#D0FFF0", "#2030D0"),
  blade(65, 69.5, 4, -1.6, 3.2, "#60F0FF", "#4818C0"),
  blade(67, 74, 8, -1.2, 2.8, "#40FF90", "#0A5060"),
];
/** The points along the middle of a blade, with half its width there. */
const SPINE = 14;
function spine({ root, tip, bend, wide }: Blade, sway: number, { x: x0, y: y0, zoom }: View): [x: number, y: number, half: number][] {
  return Array.from({ length: SPINE + 1 }, (_, i) => {
    const s = i / SPINE;
    const x = lerp(root, tip[0] + sway * (H - tip[1]) * 0.1, s ** 1.2) + bend * Math.sin(Math.PI * s);
    const half = 0.5 * wide * (1 - s) ** 0.75 * (0.65 + 0.9 * s);
    return [x0 + (x - LIGHT.x) * zoom, y0 + (lerp(H + 0.5, tip[1], s) - LIGHT.y) * zoom, half * zoom + 0.12];
  });
}

/** The plants. `lit` is how strong the light between them is. */
function plants(c: Canvas, p: number, lit: number, view = HERE): void {
  BLADES.forEach((own, i) => {
    const points = spine(own, Math.sin(TAU * (p * 2 + 0.37 * i)), view);
    const toLight = LIGHT.x > (own.root + own.tip[0]) / 2 ? 1 : -1;
    c.each((x, y) => {
      let [near, side, high] = [Infinity, 0, 0];
      points.forEach(([px, py, half], at) => {
        const d = Math.hypot(x + 0.5 - px, y + 0.5 - py) - half;
        if (d < near) [near, side, high] = [d, x + 0.5 - px, at / SPINE];
      });
      if (near > 0.45) return;
      const shine = lit * Math.exp(-Math.hypot(x + 0.5 - view.x, y + 0.5 - view.y) / 6 / view.zoom);
      const rim = side * toLight > 0 || high > 0.8;
      c.paint(x, y, rim ? mix(dim(own.edge, clamp(0.28 + 1.1 * shine)), WHITE, clamp(shine - 0.6)) : dim(own.body, 0.5 + 1.2 * shine));
    });
  });
}

/** The light: white, with a warm edge on the side of the diver and a cold one on the other. */
function light(c: Canvas, k: number, view = HERE): void {
  c.each((x, y) => {
    const [dx, dy] = [(x + 0.5 - view.x) / view.zoom, (y + 0.5 - view.y) / view.zoom];
    const r = Math.hypot(dx * 0.85, dy);
    const edge = mix(WARM, COLD, clamp(0.5 + (dx - dy) * 0.22));
    c.light(x, y, edge, k * (clamp((3.4 * k - r) * view.zoom) + 0.45 * Math.exp(-r / (0.8 + 2 * k))));
    c.light(x, y, WHITE, 1.5 * clamp((2.5 * k - r) * view.zoom));
  });
}

// ---- the diver

const BODY = `
  ..............
  ..............
  ..............
  Ww............
  WWWw..........
  WWWWw..ww.....
  wWWWWw.WWW....
  .wWWWW.WWW....
  ...wWWw.ww....
  .....wWWw.....
  .......wWWw...
  .........wWWw.
  ...........wWw`;
const TOGETHER = `
  ..........
  .gmmww....
  .gmmwWWw..
  ..gmmwWWWW
  .....mwWWW
  .......wWW
  .........w`;
const APART = `
  .gm.......
  ...mmw....
  gm..wWWw..
  .gmmwWWWW.
  ....mwWWWW
  ......wwWW
  .........w`;
const CROSSED = `
  gmm.......
  ...mwWw...
  .gm.wWWWw.
  gm.mmwWWWW
  ......wWWW
  .......wWW
  .........w`;
/** The diver in each pose of a kick. The legs turn into the tail. */
const DIVER = [TOGETHER, APART, TOGETHER, CROSSED].map((legs) =>
  sprite(rows(BODY).map((row, y) => (rows(legs)[y] ?? "..........") + row).join("\n"), {
    W: WHITE,
    w: hex("#A8FFF0"),
    m: hex("#70FFC0"),
    g: hex("#20E878"),
  }),
);
/** Where the diver hangs in the water. */
const HOME = { x: 23, y: 0 };

/** How far a point is from the nearest pixel of a sprite. */
function distance(s: Sprite, x: number, y: number): number {
  let best = Infinity;
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.at(i, j)) best = Math.min(best, Math.hypot(x - i, y - j));
  return best;
}

/** The diver, and the light around it. `tint` is another colour in that light, and how much of it. */
function diver(c: Canvas, x: number, y: number, kick: number, glow = 1, tint: readonly [Rgb, number] = [WHITE, 0]): void {
  const pose = DIVER[Math.floor(fract(kick) * DIVER.length)];
  c.each((px, py) => {
    const d = distance(pose, px - x, py - y);
    if (d > 0.5) c.light(px, py, mix(mix(GREEN, CYAN, clamp((py - 3) / 8)), ...tint), 0.22 * glow * Math.exp((1 - d) / (1.1 * glow)));
  });
  stamp(c, pose, x, y);
}

const SILK = ramp("#1828E0", "#0078D0", "#00B8A0", "#18F070", "#A0FF70");
/** The tail: a ribbon of silk from the feet to the left edge. It twists: thin and bright on its edge, and wide and clear on its side. */
function tail(c: Canvas, x: number, y: number, p: number, swing = 1): void {
  const long = x + 4;
  c.fine(4, (px, py) => {
    const s = (x - px) / long;
    if (s < 0 || s > 1) return null;
    const middle = y + 3.2 * s + swing * 4.6 * smooth(s * 1.6) * Math.sin(TAU * (s * 0.9 - p * 4));
    const turn = Math.cos(TAU * (s * 0.75 - p * 4 + 0.25));
    const half = 0.7 + 3.6 * smooth(s * 2) * Math.abs(turn);
    const off = (py - middle) / half;
    if (Math.abs(off) > 1.1) return null;
    const side = off * Math.sign(turn);
    const thin = clamp(1.5 / half - 0.25);
    const fibre = noise(side * 2.6 + 7, s * 4 + 3 * Math.sin(TAU * p));
    const hem = clamp(1.3 - (1 + side) * half);
    const k = Math.max(0.16 + 0.5 * fibre ** 2, hem, 0.95 * thin) * (1 - 0.3 * s);
    const color = mix(SILK(0.3 - 0.35 * side + 0.35 * fibre + 0.5 * thin), WHITE, 0.8 * clamp(1 - s * 6));
    return [color[0] * k, color[1] * k, color[2] * k, clamp((1.1 - Math.abs(off)) * half * 2.5)];
  });
}

// ---- at rest

/** The water and everything on the ground. `lit` is how strong the light is. */
function reef(c: Canvas, p: number, lit = 0.7): void {
  water(c, p, 1);
  bubbles(c, p);
  plants(c, p, lit);
  light(c, lit);
}

/** The diver at rest, or `behind` pixels before that place. */
function swim(c: Canvas, p: number, behind = 0): void {
  const surge = Math.sin(TAU * p * 2);
  const [x, y] = [Math.round(HOME.x + 1.3 * surge - behind), Math.round(HOME.y + 0.7 * surge - behind / 2)];
  tail(c, x + 2, y + 1.8, p);
  diver(c, x, y, p * 8);
}

// ---- the play

/** The diver draws back, and the reef falls away into the deep. */
const COIL = 0.13;
/** When the diver goes through the first layer, how long the way to the second one takes, and how much shorter each next way is. */
const FIRST = 0.35;
const WAY = 0.3;
const SHORTER = 0.82;
/** How many layers deep the diver is. */
const depthAt = (t: number) => Math.log(1 - ((t - FIRST) * (1 - SHORTER)) / WAY) / Math.log(SHORTER);
/** The colours of the eight layers, from the top to the bottom. */
const LAYERS = ["#B0FF20", "#20FF50", "#00FFA0", "#00E0FF", "#0088FF", "#1838FF", "#5010FF", "#A000FF"].map(hex);
/** Where the light is on the screen during the fall, how deep it is, and how big it is when the diver is there. */
const DEEP = { x: 50, y: 11 };
const BOTTOM = 12;
const NEAR = 2.2;
/** The diver is at the light and stops, touches it, is dark like everything else, and comes back out of the pearls. */
const REACHED = 1.86;
const TOUCH = 2.112;
const DARK = 2.48;
const RETURN = 3.8;

/** A gate when the diver is in it: where its middle is from the light, and how big it is. */
const GATE = { x: -13, y: -4, wide: 25, high: 10 };
/** How many lines can stand around a gate. */
const PINS = 48;
/**
 * The layers of the server: walls of light, one behind the other. Each has a gate in it, with lines of light around it.
 * `step` is how far the diver falls in this frame, and `open` how far the first gates have come up, from 0 to 1.
 */
function layers(c: Canvas, depth: number, step: number, open: number): void {
  c.fine(4, (x, y) => {
    // Each point in a pixel sees another moment of the frame, so that what is fast is blurred.
    const now = depth + step * (Math.floor(fract(x) * 4) / 4 + Math.floor(fract(y) * 4) / 16);
    for (let i = Math.max(Math.ceil(now - 0.9), 0); i < LAYERS.length; i++) {
      const away = (i - now + 1) / open;
      const [dx, dy] = [((x - DEEP.x) * away - GATE.x) / GATE.wide, ((y - DEEP.y) * away - GATE.y) / GATE.high];
      const out = (dx ** 4 + dy ** 4) ** 0.25 - 1;
      if (out < 0) continue;
      const from = (out * GATE.wide * 0.6) / away;
      const pin = Math.floor((Math.atan2(dy, dx) / TAU + 0.5) * PINS);
      const long = ((1.5 + depth) * (0.3 + 1.2 * hash(pin, i, 5))) / away;
      const k = Math.max(from < 1.1 ? 1 : 0, hash(pin, i, 3) > 0.5 ? 0.7 * Math.exp(-from / long) : 0, 0.035 * Math.exp(-from / 7));
      return dim(LAYERS[i], k * Math.min(1.7 / away, 1) * clamp(2 * away));
    }
    return null;
  });
}

/** Below the last layer it is dark, and only long lines shoot past. */
function abyss(c: Canvas, depth: number, step: number): void {
  for (let i = 0; i < 26; i++) {
    const angle = TAU * i * 0.382;
    const away = 0.3 + wrap(hash(i, 82) * 3 - depth, 3);
    const [x, y] = [GATE.x + 0.8 * GATE.wide * Math.cos(angle), GATE.y + GATE.high * Math.sin(angle)];
    const at = (z: number): Point => [DEEP.x + x / z, DEEP.y + y / z];
    c.glow(line(...at(away), ...at(away + 6 * step), 0.5), mix(CYAN, LAYERS[6], hash(i, 84)), span(depth, 5, 9) * clamp(1.6 - away));
  }
}

/** The dive. The light at the bottom is a small dot for a long time, and then it is there at once. */
function fall(c: Canvas, p: number, t: number): void {
  const depth = depthAt(t);
  const step = depthAt(t + FRAME / 2) - depth;
  const down = smooth(span(t, 0.02, 0.2));
  const zoom = lerp(1, NEAR / (1 + 1.2 * (BOTTOM - depth)), smooth(t / COIL));
  const view = { x: lerp(LIGHT.x, DEEP.x, down), y: lerp(LIGHT.y, DEEP.y, down), zoom };
  water(c, p, 1 - down);
  if (down > 0) layers(c, depth, step, down);
  abyss(c, depth, step);
  if (zoom > 0.4) plants(c, p, 0.7, view);
  light(c, 0.8, { ...view, zoom: Math.max(zoom, 0.5) * lerp(1, 1.5, down) });

  const back = bump(t, 0.08, 0.05);
  const x = Math.round(HOME.x - 3 * back + down);
  const y = Math.round(HOME.y - 1.5 * back + 0.6 * span(t, 0.9, 1.7) * Math.sin(t * 95));
  tail(c, x + 2, y + 1.8, p - 1.1 * t, 1 - 0.7 * down);
  // Each layer flashes around the diver in its colour.
  const layer = Math.floor(depth);
  const pulse = LAYERS[layer] ? flash(depth - layer, 0.9) : 0;
  diver(c, x, y, t < 0.7 ? t * 6 : 0, 1 + 0.9 * back + 1.1 * pulse, [LAYERS[layer] ?? WHITE, pulse]);
}

/** The light is there. Nothing moves but the hand of the diver, and it gets dark around the two. */
function breath(c: Canvas, p: number, t: number): void {
  // The touch comes a little before all is still.
  const q = span(t, REACHED, TOUCH + 0.096);
  const view = { ...DEEP, zoom: NEAR };
  const x = HOME.x + 1 + Math.round(2 * q);
  plants(c, p, 0.7, view);
  tail(c, x + 2, HOME.y + 1.8, p - 1.1 * REACHED, 0.3);
  c.gain(1 - 0.8 * smooth(q));
  light(c, 0.95 - 0.5 * smooth(q), view);
  diver(c, x, HOME.y, 0, 1 - 0.4 * q);
}

/** How much light is left at a distance from a place, when it is dark from about `reach` pixels on. */
const remains = (dx: number, dy: number, reach: number) => smooth((reach - Math.hypot(0.6 * dx, dy)) / (0.4 * reach + 1));
/** The light flows into the light at the bottom: it is dark beyond `reach`, and the rest is smeared towards it by `pull`. */
function drain(c: Canvas, reach: number, pull: number): void {
  const steps = 10;
  const before = c.copy();
  c.shade((x, y) => {
    const [dx, dy] = [x - DEEP.x, y - DEEP.y];
    let sum = BLACK;
    for (let i = 0; i < steps; i++) {
      const away = 1 + (pull * i) / steps;
      sum = add(sum, before.at(DEEP.x + dx * away, DEEP.y + dy * away).c, remains(dx, dy, reach) / steps);
    }
    return sum;
  });
}

/** Sparks are torn from everything, and fly into the light, faster and faster. */
function sparks(c: Canvas, q: number): void {
  for (let i = 0; i < 46; i++) {
    const s = 1.7 * q - 0.7 * hash(i, 91);
    if (s <= 0 || s >= 1) continue;
    const angle = TAU * i * 0.382;
    const at = (k: number): Point => {
      const far = (12 + 34 * hash(i, 92)) * (1 - clamp(k) ** 2);
      return [DEEP.x + 1.5 * far * Math.cos(angle), DEEP.y + 0.6 * far * Math.sin(angle)];
    };
    const color = LAYERS[Math.round(3.5 + 3.5 * Math.cos(angle))];
    c.glow(line(...at(s), ...at(s - 0.2), 0.4), color, 0.35 * smooth(s * 3));
    c.glow(line(...at(s), ...at(s - 0.07), 0.6), color, 0.8 * smooth(s * 3));
  }
}

/** The diver touches the light. It swells, and drinks the light of everything: first the reef, and then the diver. */
function drink(c: Canvas, p: number, t: number): void {
  const q = span(t, TOUCH, DARK);
  const touch = bump(t, TOUCH + 0.06, 0.08);
  const view = { ...DEEP, zoom: NEAR };
  const x = HOME.x + 3;
  plants(c, p, 0.7 + 1.5 * touch, view);
  tail(c, x + 2, HOME.y + 1.8, p - 1.1 * REACHED, 0.3);
  c.gain(0.45 + 0.9 * touch);
  drain(c, 46 * (1 - smooth(q / 0.75)), 2.4 * q);

  const last = new Canvas();
  last.clear();
  diver(last, x, HOME.y, 0, 0.7);
  drain(last, 34 * (1 - smooth(span(q, 0.25, 0.95))), 1.4 * span(q, 0.4, 1));
  c.each((px, py) => c.light(px, py, last.at(px, py).c));

  sparks(c, q);
  light(c, 0.54 + 0.5 * overshoot(q * 3) - 0.7 * smooth(span(q, 0.5, 1)) + 0.05 * Math.sin(t * 90), view);
}

// ---- the pearls

/** A direction, or a place on a ball of size 1: to the right, down, and towards the viewer. */
type Vec = readonly [x: number, y: number, z: number];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where the light on the pearls comes from, and the place on a pearl that mirrors it. */
const LAMP: Vec = [-0.505, -0.631, 0.589];
const MIRROR: Vec = [-0.283, -0.354, 0.891];
/** The way that a glint runs over a pearl. */
const ACROSS: Vec = [0.92, 0.39, 0];

interface Pearl {
  x: number;
  y: number;
  r: number;
  /** When it comes out of the light, and when the glint is in its middle. */
  out: number;
  glint: number;
  /** The light that it gets from the water below. */
  rim: Rgb;
  /** The colours that wander over it. */
  film: (k: number) => Rgb;
}
/** One is near. The other one is further back: smaller and higher. It stays dark between them, or they look like a joke. */
const PEARLS: Pearl[] = [
  { x: 28.4, y: 5.2, r: 4.4, out: 2.6, glint: 3.36, rim: hex("#6040FF"), film: ramp("#5068FF", "#A058FF", "#FF48C8", "#FF80C0", "#80A0FF") },
  { x: 47, y: 8, r: 6.4, out: 2.4, glint: 3.1, rim: hex("#1888FF"), film: ramp("#5070FF", "#30B0FF", "#28E8D8", "#70FFC0", "#E070FF") },
];

/** A pearl. When `heat` is 1 it burns white. When it cools, the white draws back to the one spot that mirrors the lamp. */
function pearl(c: Canvas, i: number, x0: number, y0: number, r: number, heat: number, t: number): void {
  const { film, rim, glint } = PEARLS[i];
  if (heat > 0) c.glow(circle(x0, y0, r), COLD, heat, 2.5);
  c.fine(4, (x, y) => {
    const [u, v] = [(x - x0) / r, (y - y0) / r];
    const d = u * u + v * v;
    if (d > 1) return null;
    const n: Vec = [u, v, Math.sqrt(1 - d)];
    const lit = dot(n, LAMP);
    const day = smooth(0.28 + 0.72 * lit);
    // The colours lie round the light, and not round the middle: that would look like an eye.
    const layer = 0.5 * lit + 0.35 * noise(u * 1.3 + 9 * i + 5, v * 1.3 + 5, t * 0.9) - 0.4 * t + 0.4 * i;
    const color = mix(film(wave(layer)), WHITE, 0.8 * day ** 3.6);
    const below = 1.8 * (1 - n[2]) ** 1.4 * clamp(0.85 * v + 0.35 * u) ** 1.3;
    const mirror = clamp(dot(n, MIRROR));
    const shine = 8 * mirror ** 160 + 0.1 * mirror ** 20 + 1.5 * bump(dot(n, ACROSS), (t - glint) / 0.14, 0.13);
    const burning = 2 * clamp((lit - lerp(1.2, -1.2, heat)) / 0.5);
    return add(add(dim(color, 0.03 + 0.8 * day), rim, below), WHITE, shine + burning);
  });
}

/** The sea floor under a pearl mirrors a little of it, in pieces. */
function mirrored(c: Canvas, i: number, x0: number, floor: number, r: number, t: number): void {
  const { film, rim } = PEARLS[i];
  c.each((x, y) => {
    const under = y + 0.5 - floor;
    // A dark line stays between the pearl and its image, or the two look like one thing.
    if (under < 1) return;
    const pieces = smooth(2.4 * noise(x * 0.5 + 20 * i, y * 1.7, t * 3.5) - 0.7);
    const k = pieces * clamp(1.1 - Math.abs(x + 0.5 - x0) / r) * Math.exp(-under / 1.6);
    c.light(x, y, mix(rim, film(0.5 + 0.4 * Math.sin(x * 0.5 + t * 2)), 0.3), 0.32 * k);
  });
}

/** The light parts into two pearls: one comes near, and the other one goes back. In the end they burn, and get smaller. */
function pearls(c: Canvas, t: number): void {
  const home = span(t, RETURN, RETURN + 0.22);
  PEARLS.forEach((own, i) => {
    const s = t - own.out;
    if (s < 0 || home === 1) return;
    // Each goes a little too far, and floats back.
    const settle = 1 - Math.exp(-s / 0.09) * Math.cos(s * 13);
    const [x, y] = [lerp(DEEP.x, own.x, settle), lerp(DEEP.y - 1, own.y, settle)];
    const r = lerp(5, own.r, Math.min(settle, 1)) * (1 - home ** 2);
    if (t > DARK) mirrored(c, i, x, y + r, r, t);
    pearl(c, i, x, y, r, Math.max(1 - smooth(span(s, 0.06, 0.32)), smooth(home * 1.6)), t);
  });
}

/** The reef and the diver, as the light comes back out of the pearls. */
function surface(c: Canvas, p: number, t: number): void {
  const reach = 36 * smooth(span(t, RETURN + 0.05, PLAY_S - 0.06));
  reef(c, p, 0.7 + 0.5 * bump(t, RETURN + 0.22, 0.06));
  swim(c, p);
  c.shade((x, y) => dim(c.at(x, y).c, Math.max(...PEARLS.map((own) => remains(x - own.x, y - own.y, reach)))));
}

/** How far the diver still has to swim, in pixels, `s` seconds after it came into the picture. */
const arriving = (s: number) => 17 * (1 - easeOut(s / 0.5));

const scene: Scene = {
  intro: part(INTRO_S, (c, _p, t) => {
    const p = (t - INTRO_S) / LOOP_S;
    reef(c, p);
    c.gain(smooth(t / 0.4));
    swim(c, p, arriving(t));
  }),
  loop: part(LOOP_S, (c, p, t) => {
    reef(c, p, 0.7 + 0.4 * Math.max(bump(t, 1.2, 0.5), bump(t, 3.9, 0.6), 0.6 * bump(t, 2.6, 0.3)));
    swim(c, p);
  }),
  play: part(PLAY_S, (c, _p, t) => {
    const p = (t - PLAY_S) / LOOP_S;
    if (t < REACHED) return fall(c, p, t);
    if (t < TOUCH) return breath(c, p, t);
    if (t < DARK) drink(c, p, t);
    if (t > RETURN) surface(c, p, t);
    pearls(c, t);
  }),
};
export default scene;
