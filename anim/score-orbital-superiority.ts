// Orbital Superiority: a satellite with blue solar panels turns in over the lights of a planet, takes aim, and fires four
// missiles. They fan out on trails of fire and hit the cities, the last one with a blast that lights up the whole edge of the
// planet. And the satellite goes on firing.
import { BLACK, type Canvas, H, type Point, type Rgb, W, hex, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeOut, flash, hash, lerp, noise, overshoot, smooth, span, wave, wrap } from "./lib/math.ts";
import { type Scene, part } from "./lib/scene.ts";

const INTRO_S = 3.4;
const LOOP_S = 4.8;

// ---------------------------------------------------------------- fire

const HEAT = ramp("#000000", "#8A0800", "#FF3800", "#FF9A10", "#FFE890", "#FFFFFF");
/** How hot it is at a point, from 0 to 1. */
type Fire = (x: number, y: number) => number;

/** Paints the hottest of the fires at each pixel. */
function burn(c: Canvas, fires: Fire[]): void {
  c.each((x, y) => {
    const heat = Math.max(0, ...fires.map((fire) => fire(x + 0.5, y + 0.5)));
    c.paint(x, y, HEAT(heat), 2.2 * heat);
  });
}

// ---------------------------------------------------------------- the planet

const PLANET = { x: 56, y: 131, r: 120 };
/** How fast the ground goes by, in pixels a second. */
const TURN = 60 / LOOP_S;
const AIR = ramp("#000000", "#001A60", "#0878FF", "#80E0FF", "#FFFFFF");
const CITY = ramp("#000000", "#7A3800", "#FF9A10", "#FFD060", "#FFFFFF");
/** Where the ground starts at x. */
const horizon = (x: number) => PLANET.y - Math.sqrt(PLANET.r ** 2 - (x - PLANET.x) ** 2);

/** The lights of the cities, in rows from the horizon to the viewer. The near ones go by faster, but all go around once in a loop. */
const LAMPS = [48, 54, 60, 66, 72].flatMap((length, row) =>
  Array.from({ length }, (_, at) => ({ row, length, at, id: hash(at, row, 7) }))
    .filter(({ at, id }) => id > 1.05 - 1.05 * noise(at * 0.25 + 9, row * 0.45, 2))
    .map((lamp) => ({ ...lamp, phase: hash(lamp.at, row, 8), color: CITY(0.45 + 0.35 * hash(lamp.at, row, 9) ** 2) })),
);

/** The air over the horizon shines blue. `glare` gives how much light of explosions falls on its edge. */
function planet(c: Canvas, glare: (x: number) => number): void {
  c.each((x, y) => {
    const high = PLANET.r - Math.hypot(x + 0.5 - PLANET.x, y + 0.5 - PLANET.y);
    if (high < 0) c.light(x, y, AIR(0.62 * Math.exp(high / 1.1)));
    else c.paint(x, y, high < 1 ? AIR(0.72) : BLACK);
    if (high >= 0 && high < 1) c.light(x, y, HEAT(0.7), glare(x));
  });
}

/** `lit` gives how much of the light is on at x, from 0 to 1. Where it is out, the city burns. */
function cities(c: Canvas, p: number, lit: (x: number) => number): void {
  for (const { row, length, at, id, phase, color } of LAMPS)
    for (let x = wrap(at - p * length, length); x < W + 1; x += length) {
      const [y, on] = [Math.floor(horizon(x) + 1.3 + row) + 0.5, lit(x)];
      c.spark(x, y, color, 1.2 * on * (0.75 + 0.25 * wave(p, 7 + Math.floor(id * 9), phase)));
      c.spark(x, y, HEAT(0.42), (1 - on) * wave(p, 30 + Math.floor(id * 30), phase));
    }
}

function stars(c: Canvas, p: number): void {
  for (let i = 0; i < 16; i++) {
    const light = (0.06 + 0.6 * hash(i, 3) ** 3) * (0.5 + 0.5 * wave(p, 2 + (i % 4), hash(i, 4)));
    c.light(Math.floor(hash(i, 1) * W), Math.floor(hash(i, 2) * 10), hex("#A0C0FF"), light);
  }
}

// ---------------------------------------------------------------- the missiles

/** A missile and its explosion. Its times are in seconds from the start of the loop: the intro is before that, below 0. */
interface Shot {
  /** When it leaves the satellite, and when it hits. */
  at: number;
  hit: number;
  /** Two points that bend its way, and where it hits the ground. */
  bend: readonly [Point, Point];
  x: number;
  /** How far the explosion reaches, in pixels. */
  size: number;
}
const later = (shot: Shot, s: number): Shot => ({ ...shot, at: shot.at + s, hit: shot.hit + s });

/** The last one of the intro, and the largest. */
const LAST: Shot = { at: -2.14, hit: -1, bend: [[32, 10], [41, -8]], x: 56, size: 16 };
/** The intro. All four are in the air before the first one hits. The sound has the same times. */
const SALVO: Shot[] = [
  { at: -2.9, hit: -1.72, bend: [[38, 8], [55, -5]], x: 68, size: 6 },
  { at: -2.66, hit: -1.9, bend: [[16, 15], [26, 12]], x: 33, size: 5 },
  { at: -2.48, hit: -1.5, bend: [[26, 12], [36, 5]], x: 46, size: 6 },
  LAST,
];
/** The one that is in the air when the loop starts. */
const NEXT: Shot = { at: 4.3, hit: 5.2, bend: [[25, 11], [34, 6]], x: 43, size: 5 };
/** The loop. It has the last one of the intro again, only smaller, so that both end in the same way. */
const BARRAGE: Shot[] = [
  { at: 0.5, hit: 1.25, bend: [[17, 15], [28, 10]], x: 36, size: 5 },
  { at: 1.2, hit: 2.3, bend: [[38, 8], [55, -5]], x: 67, size: 6 },
  { at: 1.7, hit: 2.6, bend: [[25, 11], [36, 4]], x: 47, size: 5 },
  { ...later(LAST, LOOP_S), size: 7 },
  NEXT,
];

/** Where the missiles leave the satellite, how much of their way they are out by then, and where their motors light up. */
const TUBE: Point = [15.5, 8.5];
const OUT = 0.07;
const LIT = 0.12;

/** A point on the way of a missile: `s` goes from 0 at the satellite to 1 at the ground. */
function way({ bend, x }: Shot, s: number): Point {
  let points: Point[] = [TUBE, ...bend, [x, horizon(x) + 1]];
  while (points.length > 1) points = points.slice(1).map(([x1, y1], i) => [lerp(points[i][0], x1, s), lerp(points[i][1], y1, s)]);
  return points[0];
}
/** How far it has come at a time: it starts slowly, and gets faster all the way. */
const reach = ({ at, hit }: Shot, t: number) => lerp(OUT, 1, span(t, at, hit) ** 2);
/** When it has come that far. */
const passed = ({ at, hit }: Shot, s: number) => lerp(at, hit, Math.sqrt((s - OUT) / (1 - OUT)));

/** How long the smoke of a missile glows. */
const SMOKE_S = 1.7;
const PUFFS = 48;
/** The smoke of a missile, in puffs: white hot at first, then orange, and then it drifts apart and turns dark red. */
function trail(shot: Shot, t: number): Fire[] {
  const fires: Fire[] = [];
  for (let i = 0; i < PUFFS; i++) {
    const s = lerp(LIT, 1, (i + 0.5) / PUFFS);
    const old = (t - passed(shot, s)) / SMOKE_S;
    if (old < 0 || old > 1) continue;
    const [x, y] = way(shot, s);
    const [x1, y1] = [x + 2 * old * (hash(i, 51) - 0.5), y + 2 * old * hash(i, 52)];
    const heat = (0.35 * flash(old, 0.2) + 0.7 * (1 - old) ** 1.2) * (0.82 + 0.3 * hash(i, 53));
    fires.push((px, py) => heat * bump(Math.hypot(px - x1, py - y1), 0, 1.1 + 0.4 * old));
  }
  return fires;
}

const BACK = hex("#A0B8F0");
const BELLY = hex("#28386C");
const NOSE = hex("#FF1C10");
/** The colour of a missile: u goes from its tail at 0 to its nose at 1, and v across it, both in parts of its length. */
function missileAt(u: number, v: number): Rgb | null {
  const half = u < 0.2 ? 0.32 - 0.7 * u : 0.18 * Math.sqrt(1 - span(u, 0.75, 1) ** 2);
  if (u < 0 || u > 1 || Math.abs(v) > half) return null;
  return u > 0.75 ? NOSE : v < 0 ? BACK : BELLY;
}

/** A missile, which seems to get larger as it comes closer, and its flame. */
function missile(c: Canvas, shot: Shot, t: number): void {
  if (t < shot.at || t >= shot.hit) return;
  const s = reach(shot, t);
  const [[x, y], [x1, y1]] = [way(shot, s), way(shot, s + 0.01)];
  const turn = Math.atan2(y1 - y, x1 - x);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const along = (px: number, py: number) => [(px - x) * cos + (py - y) * sin, (py - y) * cos - (px - x) * sin];
  const long = lerp(0.65, 1, s) * (6.2 + 0.22 * shot.size);
  c.fine(4, (px, py) => {
    const [u, v] = along(px, py).map((d) => d / long);
    // A black rim keeps it apart from the light behind it.
    return missileAt(u, v) ?? (missileAt(u, v + 1 / long) || missileAt(u, v - 1 / long) ? BLACK : null);
  });
  const flame = 3 * smooth(span(t, shot.at + 0.1, shot.at + 0.2)) * (0.8 + 0.4 * hash(Math.round(t * 31), 5));
  if (!flame) return;
  burn(c, [
    (px, py) => {
      const [u, v] = along(px, py);
      return 1.25 * bump(v, 0, 1.25) * (u > 0 ? bump(u, 0, 0.6) : Math.exp(u / flame));
    },
  ]);
}

/** The flash at the tube when a missile leaves. */
function muzzle(shot: Shot, t: number): Fire {
  const k = flash(t - shot.at, 0.25);
  return (x, y) => 1.2 * k * bump(Math.hypot((x - TUBE[0] - 1) / 1.4, y - TUBE[1] - 1), 0, 1 + 2 * k);
}

// ---------------------------------------------------------------- the explosions

/** Where the ground is that a missile has hit: the planet goes on turning. */
function crater({ x, hit }: Shot, t: number): Point {
  const x1 = x - TURN * (t - hit);
  return [x1, horizon(x1) + 1];
}

/** A flash along the horizon, and a dome of fire that swells, breaks up into flames, and burns out. */
function dome(shot: Shot, t: number): Fire {
  const { hit, size } = shot;
  const since = t - hit;
  const age = since / (0.45 + 0.03 * size);
  if (age < 0 || age > 2) return () => 0;
  const [x1, y1] = crater(shot, t);
  const swell = size * easeOut((since + 0.03) / (0.1 + 0.02 * size));
  const fine = 0.12 + 1 / size;
  return (x, y) => {
    const [dx, dy] = [(x - x1) / 1.25, y - y1];
    const edge = swell * (0.8 + 0.4 * noise(Math.atan2(dy, dx) * 2.2 + 20, since * 5, size));
    const flames =
      0.65 * noise(x * fine, y * fine + since * 12, since * 4) + 0.35 * noise(x * fine * 2.4, y * fine * 2.4 + since * 24, since * 7);
    const fire = clamp((edge - Math.hypot(dx, dy)) / (0.35 * size)) * clamp(1.4 - 1.1 * age - 1.7 * age * flames);
    return Math.max(fire, flash(since, 0.25) * bump(dy, 0, 0.8) * Math.exp(-Math.abs(dx) / (1.5 * size)));
  };
}

/** A ring of dust and light that runs out over the ground. */
function ring(shot: Shot, t: number): Fire {
  const age = (t - shot.hit) / (0.4 + 0.025 * shot.size);
  if (age < 0 || age > 1) return () => 0;
  const [x1, y1] = crater(shot, t);
  const r = 3.4 * shot.size * easeOut(age);
  return (x, y) => (y < horizon(x) - 1.5 ? 0 : 0.95 * (1 - age) * bump(Math.hypot(x - x1, (y - y1) * 4), r, 1.8));
}

/** Sparks that fly up from an explosion, slow down, and fall as they die. */
function embers(c: Canvas, shot: Shot, t: number): void {
  const since = t - shot.hit;
  if (since < 0) return;
  const [x1, y1] = crater(shot, t);
  for (let i = 0; i < 3 * shot.size; i++) {
    const age = since / (0.35 + 0.8 * hash(i, 61));
    const far = shot.size * (0.6 + 1.5 * hash(i, 62)) * (1 - Math.exp(-4 * since));
    const angle = Math.PI * (0.08 + 0.84 * hash(i, 63));
    c.spark(x1 + 1.3 * far * Math.cos(angle), y1 - far * Math.sin(angle) + 9 * since ** 2, HEAT(lerp(0.85, 0.2, age)), clamp(3 - 3 * age));
  }
}

/** How much light an explosion throws on what is at x. */
const glow = ({ hit, x, size }: Shot, x1: number, t: number) =>
  (size / 10) ** 2 * flash(t - hit, 0.9) * Math.exp(-Math.abs(x1 - x) / (3 * size));

/** How much of the light of the cities an explosion leaves at x, from 0 to 1. The light comes back after a while. */
function spared(shot: Shot, x: number, t: number): number {
  const since = t - shot.hit;
  if (since < 0) return 1;
  const dark = 1.6 * shot.size * easeOut(since / 0.3) * (1 - smooth(span(since, 0.6, 1.1)));
  return smooth((Math.abs(x - crater(shot, t)[0]) - dark) / 3 + 1);
}

// ---------------------------------------------------------------- the satellite

const CELL = ramp("#040C60", "#1030F0", "#4878FF", "#B0CCFF", "#FFFFFF");
const STEEL = ramp("#04060C", "#5A6888", "#E8F0FF");
const PLACE = { x: 13.5, y: 5.4, tilt: -0.22 };

interface Look {
  /** Where the middle of the satellite is, and how it is turned. */
  x: number;
  y: number;
  tilt: number;
  /** More light on the panels, for each distance along them. */
  shine: (u: number) => number;
  /** How hot the tubes are, from 0 to 1. */
  heat: number;
  /** How much light of explosions falls on it, from 0 to 1. */
  glare: number;
}

/** The colour of the satellite at a point: u goes along its panels, and v across them. */
function satelliteAt(u: number, v: number, { shine, heat }: Look): Rgb | null {
  const far = Math.abs(u) - 3.2;
  if (far < 0) {
    if (Math.abs(v) > 3.2) return null;
    const rail = v < -2.2 || far > -0.9;
    const tubes = rail ? 0 : heat * Math.max(...[-1, 1.3].map((at) => bump(Math.hypot(u - at, v - 2.2), 0, 1.6)));
    return mix(STEEL(v < -2.2 ? 1 : rail ? 0.6 : 0), HEAT(tubes), clamp(tubes * 3));
  }
  const segment = Math.floor((far - 0.7) / 4.4);
  const along = far - 0.7 - segment * 4.4;
  if (far < 0.7 || along > 3.3) return segment < 1 && Math.abs(v) < 0.5 ? STEEL(0.5) : null;
  if (segment > 1 || Math.abs(v) > 2.6) return null;
  const grid = v < -1.8 || Math.abs(v) < 0.35;
  return CELL(clamp((grid ? 0.72 : 0.46 - 0.05 * v) + shine(u)));
}

function satellite(c: Canvas, look: Look): void {
  const [cos, sin] = [Math.cos(look.tilt), Math.sin(look.tilt)];
  c.fine(4, (px, py) => {
    const [dx, dy] = [px - look.x, py - look.y];
    const [u, v] = [dx * cos + dy * sin, dy * cos - dx * sin];
    const color = satelliteAt(u, v, look);
    // The fire is on the right.
    if (color) return mix(color, HEAT(0.75), clamp(look.glare * (0.6 + u / 20)));
    // A black rim keeps it apart from the light behind it.
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => satelliteAt(u + a, v + b, look)) ? BLACK : null;
  });
}

// ---------------------------------------------------------------- the attack

const SIGHT = hex("#FF1830");
/** When the sight is on each of the targets, and when it is gone, in seconds from the start of the intro. */
const LOCKS = [0.12, 0.22, 0.31, 0.39];
const AIMED = 0.52;
/** Four corners that jump from target to target, and close around the last one. */
function sight(c: Canvas, t: number): void {
  const on = LOCKS.findLastIndex((at) => t >= at);
  if (on < 0 || t > AIMED) return;
  const since = t - LOCKS[on];
  const x = Math.round(lerp(SALVO[Math.max(on - 1, 0)].x, SALVO[on].x, easeOut(since / 0.06)));
  const y = Math.floor(horizon(x) + 1);
  const r = SALVO[on] === LAST ? Math.round(lerp(7, 3, easeOut(since / 0.1))) : 3;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    for (const [dx, dy] of [[r, r], [r - 1, r], [r, r - 1]]) c.paint(x + a * dx, y + b * dy, SIGHT);
}

function shake(c: Canvas, t: number): void {
  const [dx, dy] = [1.4 * Math.sin(t * 150), 1.6 * Math.cos(t * 190)].map((v) => Math.round(v * flash(t, 0.45)));
  if (dx || dy) c.warp((x, y) => [clamp(x - dx, 0, W - 1), clamp(y - dy, 0, H - 1)]);
}

/** When the sun runs over the panels: as they turn in, and at the end of each loop. */
const GLINTS = [-INTRO_S, 3.95 - LOOP_S, 3.95];
const glint = (u: number, t: number) => GLINTS.reduce((sum, at) => sum + 0.5 * bump(u, lerp(26, -26, (t - at) / 0.7), 3), 0);

/** `t` is the time from the start of the loop, and `away` how far the satellite still is from its place, from 1 to 0. */
function attack(c: Canvas, t: number, shots: Shot[], away = 0): void {
  const p = 1 + t / LOOP_S;
  const all = (value: (shot: Shot) => number) => shots.reduce((sum, shot) => sum + value(shot), 0);
  const kick = all((shot) => flash(t - shot.at, 0.4));
  stars(c, p);
  planet(c, (x) => all((shot) => glow(shot, x, t)));
  cities(c, p, (x) => shots.reduce((light, shot) => light * spared(shot, x, t), 1));
  for (const shot of shots) burn(c, trail(shot, t));
  burn(c, shots.flatMap((shot) => [dome(shot, t), ring(shot, t)]));
  for (const shot of shots) embers(c, shot, t);
  satellite(c, {
    x: PLACE.x - 2.4 * kick - 16 * away,
    y: PLACE.y - 1.2 * kick - 3 * away + 0.4 * Math.sin(TAU * p),
    tilt: PLACE.tilt - 1.3 * away,
    shine: (u) => 0.3 * kick + glint(u, t),
    heat: 0.65 + 0.35 * kick,
    glare: all((shot) => glow(shot, 20, t)),
  });
  burn(c, shots.map((shot) => muzzle(shot, t)));
  for (const shot of shots) missile(c, shot, t);
}

const scene: Scene = {
  intro: part(INTRO_S, (c, p, t) => {
    const now = (p - 1) * INTRO_S;
    attack(c, now, [...SALVO, later(NEXT, -LOOP_S)], 1 - overshoot((t + 0.06) / 0.42));
    sight(c, t);
    shake(c, now - LAST.hit);
  }),
  loop: part(LOOP_S, (c, p) => attack(c, p * LOOP_S, [...BARRAGE.map((shot) => later(shot, -LOOP_S)), ...BARRAGE])),
};
export default scene;
