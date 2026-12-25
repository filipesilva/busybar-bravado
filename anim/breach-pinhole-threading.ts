// Pinhole Threading: a ray flies in from the right and hits a hole as small as one LED, in the middle of a closed round vault.
// A star bursts open there, its rays fan out to the left behind the wall, and shocks ring through the vault: the runner is in.
// From then on pulses fly along the ray, and with each of them hot gas bursts out of it, billows away and thins out.
import { type Canvas, H, W, dim, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, flash, fract, hash, lerp, loopNoise, noise, overshoot, smooth, wrap } from "./lib/math.ts";
import { FPS, type Scene, part } from "./lib/scene.ts";

const INTRO_S = 1.3;
/** When the ray hits the hole in the intro. All other times count from there, in seconds. */
const HIT = 0.255;
const START = INTRO_S - HIT;
/** After the ray, a pulse hits the hole in every beat. It takes a whole number of frames, or the gas would not be the same in each loop. */
const BEAT_S = 28 / FPS;
const BEATS = 4;
const LOOP_S = BEATS * BEAT_S;
/** How long a pulse flies, from just outside of the right edge to the hole. */
const FLIGHT_S = 0.34;

/** All the blue light by its heat: 0 is dark, and 1 is white. */
const LIGHT = ramp("#000000", "#0818A8", "#0838FF", "#0890FF", "#40DCFF", "#A8F0FF", "#FFFFFF");

const [HOLE_X, HOLE_Y] = [27.5, 7.5];
/** How much the beam rises on its way to the right edge, how long that way is, and its direction. */
const RISE = 3;
const REACH = Math.hypot(W - HOLE_X, RISE);
const [BEAM_X, BEAM_Y] = [(W - HOLE_X) / REACH, -RISE / REACH];
const alongBeam = (dx: number, dy: number) => dx * BEAM_X + dy * BEAM_Y;
/** Above the beam it is negative. */
const offBeam = (dx: number, dy: number) => dy * BEAM_X - dx * BEAM_Y;
/** How wide the beam is at a place, when it is calm. */
const beamWidth = (at: number) => lerp(0.6, 1.8, at / REACH);

/** The heat at a point that is dx, dy from the hole. */
type Heat = (dx: number, dy: number) => number;
/** How bright a thread of light is, `off` pixels from its middle. */
const thread = (off: number, width: number) => bump(off, 0, width);

/**
 * The ray that opens the vault, and the pulses that follow it along the beam. Speeds are in pixels in a second, and `burst` is how many
 * seconds the gas bursts out behind it.
 */
const RAY = { first: true, k: 2, speed: 360, burst: 0.1 };
const PULSE = { first: false, k: 0.7, speed: (REACH + 8) / FLIGHT_S, burst: 0.12 };
/** The last one that was shot at the hole. `ago` is how many seconds ago it hit: below 0, it is still on its way. */
type Shot = typeof RAY & { ago: number };

/** A hit rings out like a bell: how many seconds after it the light flares up again, and how strong. */
const ECHOES = [[0, 1], [0.22, 0.5], [0.44, 0.28]];
const echo = ({ ago, k }: Shot, light: (ago: number) => number) =>
  ECHOES.reduce((sum, [late, strong]) => sum + k * strong * light(ago - late), 0);

/** A ring of the vault. The gaps between the rings are one pixel wide. */
interface Ring {
  from: number;
  to: number;
  /** A number that 4 divides: the rings turn by four plates in a loop, and every fourth plate looks the same. */
  plates: number;
  turn: number;
  k: number;
}
const RINGS: Ring[] = [
  { from: 1.5, to: 3.5, plates: 4, turn: 1, k: 1 },
  { from: 4.5, to: 7.5, plates: 8, turn: -1, k: 0.75 },
  { from: 8.5, to: 12.5, plates: 12, turn: 1, k: 1.15 },
  { from: 13.5, to: 17.5, plates: 20, turn: -1, k: 0.5 },
];
const VAULT_R = 18.5;

/** The shock starts a moment after the hit, so that one sees the star first. Then it runs through the vault, in pixels in a second. */
const LATE = 0.06;
const SHOCK = 110;
/** When the shock gets to a ring. */
const arrival = (r: number) => LATE + r / SHOCK;
/** Out and back again, less and less. */
const bounce = (t: number) => (t > 0 ? Math.sin(16 * t) * Math.exp(-6 * t) : 0);

/**
 * The heat of the vault, and how solid it is: 0 in a gap, and 1 on a plate. When it is closed, the plates are lit and the gaps are
 * dark. The shock turns that round: the light comes through the gaps.
 */
function vault(shot: Shot, turned: number, shut: number): (dx: number, dy: number) => { heat: number; solid: number } {
  const { ago, k, first } = shot;
  const rings = RINGS.map((ring) => {
    const push = 2 * k * bounce(ago - arrival(ring.from)) + 7 * shut;
    return { ...ring, from: ring.from + push, to: ring.to + push };
  });
  const edge = VAULT_R + rings[3].from - RINGS[3].from;
  return (dx, dy) => {
    const r = Math.hypot(dx, dy);
    if (r > edge) return { heat: 0, solid: 0 };
    const late = arrival(r);
    const open = first ? smooth((ago - late) / 0.05) : 1;
    // Weaker on the left, where the rays of the star are.
    const calm = lerp(0.26, 0.33, flash(ago, 2)) * lerp(0.62, 1, smooth(dx / 12 + 0.5));
    const shock = echo(shot, (t) => 0.67 * flash(t - late, 0.15) + 0.12 * flash(t - late, 0.9));
    const gap = r < RINGS[0].from ? 0 : open * (calm + shock);

    const ring = rings.find(({ from, to }) => r >= from && r <= to);
    if (!ring) return { heat: gap, solid: 0 };
    const at = (Math.atan2(dy, dx) / TAU) * ring.plates + 0.5 + ring.turn * turned;
    const seam = (Math.abs(at - Math.round(at)) / ring.plates) * TAU * r;
    const solid = lerp(0.6, 1, smooth((seam - 0.2) / 0.4));
    const lit = Math.min(echo(shot, (t) => thread((t - late) * SHOCK, 2.2)), 1) * smooth(r / 5);
    const plate = (lerp(0.17 - 0.07 * shut, 0.06, open) + 0.2 * lit) * ring.k * (0.8 + 0.3 * hash(Math.floor(at) & 3, ring.plates));
    return { heat: lerp(gap, plate, solid), solid };
  };
}

/** The rays of the star: their angle to the beam in degrees, how long they are, where they start to shine, and how hot they are. */
const RAYS: [turn: number, long: number, start: number, k: number][] = [
  [-4, 42, -1.6, 0.9],
  [6, 42, 9, 0.75],
  [17, 42, 3, 0.9],
  [-14, 42, 9, 0.75],
  [-26, 34, -1.6, 0.9],
  [32, 28, 8, 0.67],
  [50, 20, -1.6, 1],
  [-44, 20, 7, 0.67],
  [-66, 13, -1.6, 0.9],
  [80, 10, 4, 0.75],
  [-96, 8, -1.6, 0.67],
  [112, 7, -1.6, 0.67],
];
/** How fast fresh light runs out through the rays, in pixels in a second. */
const SPRAY = 230;

/** The first hit makes the rays grow, and each hit sends fresh light out through them. */
function star(p: number, shot: Shot): Heat {
  const { ago, first } = shot;
  const calm = lerp(0.95, 1.25, flash(ago, 1.8)) * (first ? lerp(0.5, 1, smooth((ago - LATE) / 0.12)) : 1);
  const rays = RAYS.map(([turn, long, start, own], i) => {
    const angle = Math.atan2(-BEAM_Y, -BEAM_X) + (TAU / 360) * (turn + 1.5 * Math.sin(TAU * (p + hash(i, 1))));
    const fast = lerp(0.85, 1.25, hash(i, 5));
    const front = (t: number) => (t < 0 ? 0 : fast * (7 + SPRAY * t));
    const k = own * calm * (0.8 + 0.4 * loopNoise(i * 3.7, 1, p, 4));
    return { x: Math.cos(angle), y: Math.sin(angle), start, front, k, long: first ? Math.min(long, front(ago)) : long, fall: long };
  });
  return (dx, dy) => {
    let hottest = 0;
    for (const { x, y, start, front, k, long, fall } of rays) {
      const out = dx * x + dy * y;
      if (out <= 0 || out > long) continue;
      const fresh = echo(shot, (t) => (front(t) > out ? Math.exp((out - front(t)) / 5) : 0));
      const width = lerp(0.8, 0.45, clamp(out / 6));
      const heat = (k * (1 - out / fall) ** 0.7 + 0.75 * fresh) * thread(dx * y - dy * x, width) * smooth((out - start) / 4);
      hottest = Math.max(hottest, heat);
    }
    // Never white: only the hole and the beam are.
    return Math.min(hottest, 0.83);
  };
}

/** The beam is wide where a pulse flies, and when the ray hits. */
function beam(p: number, { ago, speed, first }: Shot): Heat {
  const tip = first ? Math.max(-ago * speed, 0) : 0;
  const next = (BEAT_S - ago) * PULSE.speed;
  const wide = 1 + (first ? 0.9 * flash(ago, 0.6) : 0);
  return (dx, dy) => {
    const at = alongBeam(dx, dy);
    if (at < tip) return 0;
    const pulse = Math.min(smooth((at - next) / 5), Math.exp((next + 5 - at) / 9));
    const ripple = 0.1 * Math.sin(TAU * (at / 11 + 19 * p)) + 0.06 * Math.sin(TAU * (at / 5.3 + 34 * p));
    const point = tip > 0 ? lerp(0.4, 1, smooth((at - tip) / 16)) : 1;
    const width = beamWidth(at) * (wide + ripple + 0.5 * pulse) * point;
    return 1.2 * thread(offBeam(dx, dy), Math.max(width, 0.5));
  };
}

/** The gas by its heat: deep purple, violet, magenta, red, and nearly white where it leaves the beam. */
const GLOW = ramp("#000000", "#2A0088", "#6A08E0", "#D008A0", "#FF1450", "#FF20B0", "#FF78E0", "#FFF4FF");

/**
 * The gas is a small simulation of a fluid. Its grid lies along the beam: the first column is at `FROM`, and the beam in the row `MIDDLE`.
 * A cell is 0.4 pixels wide.
 */
const CELL = 0.4;
const [COLS, ROWS] = [95, 63];
const [FROM, MIDDLE] = [12, 22];
/** How much gas the beam gives off, and how hard it flies away from it. All of these are for one frame. */
const BLOW = 3.2;
const LIFT = 3.9;
/** What is left of its speed. */
const SLOW = 0.77;
const WHIRL = 0.32;

/** A number for each cell, row by row. */
type Field = Float32Array;
const field = (): Field => new Float32Array(COLS * ROWS);
/** Goes through all cells but those at the edge. */
function each(fn: (cell: number, col: number, row: number) => void): void {
  for (let row = 1; row < ROWS - 1; row++) for (let col = 1; col < COLS - 1; col++) fn(row * COLS + col, col, row);
}
/** The value between cells. */
function read(f: Field, col: number, row: number): number {
  const [x, y] = [clamp(col, 0, COLS - 1.01), clamp(row, 0, ROWS - 1.01)];
  const cell = Math.floor(y) * COLS + Math.floor(x);
  return lerp(lerp(f[cell], f[cell + 1], fract(x)), lerp(f[cell + COLS], f[cell + COLS + 1], fract(x)), fract(y));
}

/** How hot the gas is that leaves the beam at a place, above it (-1) or below it (1): lumps of it burst out behind each pulse. */
function burn(at: number, side: number, t: number): number {
  const beat = Math.floor((t + at / PULSE.speed) / BEAT_S);
  const { first, speed, burst } = beat < 1 ? RAY : PULSE;
  const since = t + at / speed - (first ? 0 : beat * BEAT_S);
  if (since < 0) return 0;
  const lump = smooth((noise(at / 3 + 40 * side + 200, 7.3 * wrap(beat, BEATS) + (2.5 * since) / burst) - 0.25) / 0.5);
  // Behind the ray it goes on until the hit.
  const fresh = bump(first ? Math.max(t, 0) : since, 0, burst);
  // There is less room above the beam, and none at the vault.
  return 1.5 * lump * fresh * (side < 0 ? 0.6 : 1) * smooth((at - 13) / 12);
}

/** Moves a field along with the gas. `u` and `v` are its speed along the beam and across it, in cells. */
function carry(from: Field, u: Field, v: Field): Field {
  const to = field();
  each((cell, col, row) => {
    const [x, y] = [col - u[cell] / 2, row - v[cell] / 2];
    to[cell] = read(from, col - read(u, x, y), row - read(v, x, y));
  });
  return to;
}
/** Keeps the whirls turning, which the grid would blur. */
function whirl(u: Field, v: Field): void {
  const curl = field();
  each((cell) => (curl[cell] = v[cell + 1] - v[cell - 1] - u[cell + COLS] + u[cell - COLS]));
  each((cell) => {
    const x = Math.abs(curl[cell + 1]) - Math.abs(curl[cell - 1]);
    const y = Math.abs(curl[cell + COLS]) - Math.abs(curl[cell - COLS]);
    const k = (WHIRL * curl[cell]) / (Math.hypot(x, y) || 1);
    u[cell] += y * k;
    v[cell] -= x * k;
  });
}
/** The pressure drives the gas apart where new gas comes out of the beam, and only there. */
function spread(u: Field, v: Field, fresh: Field, pressure: Field): void {
  for (let i = 0; i < 60; i++)
    each((cell) => {
      const apart = (u[cell + 1] - u[cell - 1] + v[cell + COLS] - v[cell - COLS]) / 2 - fresh[cell];
      const around = pressure[cell - 1] + pressure[cell + 1] + pressure[cell - COLS] + pressure[cell + COLS];
      pressure[cell] = lerp(pressure[cell], (around - apart) / 4, 1.7);
    });
  each((cell) => {
    u[cell] -= (pressure[cell + 1] - pressure[cell - 1]) / 2;
    v[cell] -= (pressure[cell + COLS] - pressure[cell - COLS]) / 2;
  });
}

const frameAt = (t: number) => Math.round((HIT + t) * FPS);
/** The heat of the gas in each frame of the intro, and then of the loop twice: only the second time runs into itself. */
const GAS = (() => {
  let [u, v, heat] = [field(), field(), field()];
  const pressure = field();
  return Array.from({ length: frameAt(START + 2 * LOOP_S) + 1 }, (_, frame) => {
    [u, v, heat] = [carry(u, u, v), carry(v, u, v), carry(heat, u, v)];
    const fresh = field();
    each((cell, col, row) => {
      const [at, off] = [FROM + col * CELL, (row - MIDDLE) * CELL];
      const side = Math.sign(off);
      const hot = burn(at, side, frame / FPS - HIT) * thread(Math.abs(off) - beamWidth(at), 0.7);
      // Hot gas cools fast, and then it stays violet for a while.
      heat[cell] = Math.max(heat[cell] * (1 - 0.09 * heat[cell]) - 0.008, hot, 0);
      fresh[cell] = BLOW * hot;
      u[cell] *= SLOW;
      v[cell] = SLOW * v[cell] + side * LIFT * Math.min(heat[cell], 1) ** 2;
    });
    whirl(u, v);
    spread(u, v, fresh, pressure);
    return heat;
  });
})();

function drawGas(c: Canvas, t: number): void {
  const heat = GAS[frameAt(t < START ? t : t + LOOP_S)];
  c.fine(3, (x, y) => {
    const [dx, dy] = [x - HOLE_X, y - HOLE_Y];
    const col = (alongBeam(dx, dy) - FROM) / CELL;
    return col < 0 ? null : GLOW(read(heat, col, MIDDLE + offBeam(dx, dy) / CELL));
  });
}

/** Sparks that fly from the hole back to the right. */
function drawSparks(c: Canvas, seed: number, { ago, k }: Shot): void {
  for (let i = 0; i < 9 * k; i++) {
    const angle = Math.atan2(BEAM_Y, BEAM_X) + (i % 2 ? 1 : -1) * lerp(0.2, 1.7, hash(i, seed, 1));
    const speed = lerp(90, 210, hash(i, seed, 2));
    const life = lerp(0.14, 0.34, hash(i, seed, 3));
    for (const tail of [0, 1]) {
      const age = ago - 0.012 * tail;
      if (age < 0 || age > life) continue;
      const out = 1.5 + 0.25 * speed * (1 - Math.exp(-age / 0.25));
      const [dx, dy] = [out * Math.cos(angle), out * Math.sin(angle)];
      const heat = 0.85 * Math.sqrt(1 - age / life) * (1 - 0.45 * tail);
      if (Math.abs(offBeam(dx, dy)) > 2) c.paint(HOLE_X + dx, HOLE_Y + dy, LIGHT(heat));
    }
  }
}

/** `t` is the time since the ray hit the hole. */
function draw(c: Canvas, t: number): void {
  const p = (t - START) / LOOP_S;
  const beat = Math.max(Math.floor(t / BEAT_S), 0);
  const shot = beat < 1 ? { ...RAY, ago: t } : { ...PULSE, ago: t - beat * BEAT_S };
  const { ago, first } = shot;
  /** How far the vault still has to close. */
  const shut = clamp(1 - (HIT + t) / 0.065);
  const vaultAt = vault(shot, beat + overshoot((ago - LATE) / 0.3), shut);
  const starAt = star(p, shot);
  const beamAt = beam(p, shot);
  const flare = echo(shot, (late) => flash(late, 0.36));
  // One LED before the hit, and the middle of the star after it.
  const [coreHeat, coreSize, glow] = ago < 0 ? [2, 0.45, 0] : [1.3 + 0.5 * flare, 1.9 + 0.6 * flare, 0.5 + 0.2 * flare];

  c.clear();
  drawGas(c, t);
  c.fine(4, (x, y) => {
    const [dx, dy] = [x - HOLE_X, y - HOLE_Y];
    const r = Math.hypot(dx, dy);
    const { heat, solid } = vaultAt(dx, dy);
    // The rays are behind the plates.
    const rays = starAt(dx, dy) * (1 - 0.3 * solid * smooth(r / 4 - 1));
    const closing = shut > 0 ? 0.54 * thread(r - 20 * shut ** 1.5, 0.8) : 0;
    const sum = Math.hypot(heat, rays, beamAt(dx, dy), coreHeat * thread(r, coreSize), glow * thread(r, 4.5), closing);
    const [red, green, blue] = LIGHT(sum);
    const gas = dim(c.at(x, y).c, 1 - clamp(1.7 * sum));
    return [red + gas[0], green + gas[1], blue + gas[2]];
  });
  drawSparks(c, beat & 3, shot);
  if (first) jolt(c, ago);
}

/** The hit throws the whole picture to the left, and it swings back. */
function jolt(c: Canvas, ago: number): void {
  const swing = 2.6 * flash(ago, 0.35);
  const [left, up] = [swing * Math.cos(34 * ago), 0.5 * swing * Math.sin(41 * ago)];
  c.warp((x, y) => [clamp(x + left, 0, W - 1), clamp(y + up, 0, H - 1)]);
}

export default {
  intro: part(INTRO_S, (c, p) => draw(c, p * INTRO_S - HIT)),
  loop: part(LOOP_S, (c, p) => draw(c, START + p * LOOP_S)),
} satisfies Scene;
