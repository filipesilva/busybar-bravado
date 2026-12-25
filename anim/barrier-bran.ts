// Brân 1.0: a giant with circuits for skin raises his arms in front of a huge moon. His head floats over his shoulders,
// and ravens fly around him.
import { type Canvas, type Rgb, WHITE, circle, dim, hex, line, mix, ramp } from "./lib/canvas.ts";
import { TAU, bump, clamp, easeOut, flash, fract, hash, lerp, noise, overshoot, smooth, span, track } from "./lib/math.ts";
import { FRAME, STRIKE, type Scene, part } from "./lib/scene.ts";
import { type Sprite, sprite, stamp } from "./lib/sprite.ts";

const SKIN = hex("#120850");
const PALM = hex("#4818C0");
const EDGE = hex("#7A34FF");
const CLAW = hex("#E0C8FF");
const INK = hex("#9FE4FF");
const EYE = hex("#FFFFFF");
const COLORS = { d: SKIN, m: PALM, v: EDGE, w: CLAW, "#": INK, "@": EYE };

/** "#" is the pattern on his skin. */
const BODY = sprite(
  `
  ..w.w.w..................................w.w.w..
  ..v.v.v.w..............................w.v.v.v..
  ..vmvmvmv..............................vmvmvmv..
  ...vmmmv................................vmmmv...
  ...vd#ddd..............................ddd#dv...
  ...v#d##dd............................dd##d#v...
  ...v#dd#ddd..........................ddd#dd#v...
  ...vd##dd##ddd....................ddd##dd##dv...
  ...vvd#ddd##ddddddd..........ddddddd##ddd#dvv...
  ....vvddd#dd###dd##dddddddddd##dd###dd#dddvv....
  ......vvdd##ddd#dd##dddddddd##dd#ddd##ddvv......
  ........vvvdd#dd#dd##########dd#dd#ddvvv........
  ............dd#dd#dddddddddddd#dd#dd............
  ..............dd#dd##########dd#dd..............
  ..............d#dd#dddddddddd#dd#d..............
  ...............dd#dd########dd#dd...............
  ...............d#dd#dddddddd#dd#d...............
  ...............dd#dd########dd#dd...............
  `,
  COLORS,
);
const HEAD = sprite(
  `
  ...dddddd...
  .ddd####ddd.
  .d##dddd##d.
  dd#d####d#dd
  dd@@@dd@@@dd
  ddd#dddd#ddd
  .dddddddddd.
  `,
  COLORS,
);
/** The middle of his body, and of the moon behind his head. */
const MIDDLE = 24;

const only = (inside: (x: number, y: number) => boolean): Sprite => ({ ...BODY, at: (x, y) => (inside(x, y) ? BODY.at(x, y) : null) });
const LEFT_ARM = only((x) => x < 14);
const CHEST = only((x) => x >= 12 && x < 36);
const RIGHT_ARM = only((x) => x >= 34);
/** What is left of his right arm when he reaches for the viewer. */
const RIGHT_ELBOW = only((x, y) => x >= 34 && y > 7);

/** How far light has to go from his heart to a point of his body, along his arms. */
function way(x: number, y: number): number {
  const side = Math.abs(x + 0.5 - MIDDLE);
  return side < 13 ? Math.hypot(side, 15 - y) : side + 12 - y;
}

const GLOW = ramp("#0A2C90", "#3C94FF", "#9FE4FF", "#FFFFFF");
/** The pattern, from nearly dark at 0 to white hot at 1. */
const ink = (k: number): Rgb => dim(GLOW(k), 0.6 + 0.7 * k);
/** The pattern when no light runs through it. */
const CALM = 0.33;
/** The colour of a point of him when that much light runs through it. */
const lit = (color: Rgb, light: number): Rgb =>
  color === INK ? ink(light) : color === SKIN ? color : mix(color, INK, clamp(1.3 * (light - CALM)));

/** Light that runs from his heart to his hands, and has come `front` pixels far. */
const surge = (far: number, front: number, tail = 6) => (far < front ? Math.exp((far - front) / tail) : Math.exp((front - far) / 1.2));

type At = readonly [x: number, y: number];
interface Pose {
  /** How far each part of him is from its place. */
  chest: At;
  left: At;
  right: At;
  head: At;
  /** How bright the pattern is at a point of his body, on his left or right side, and in his face. */
  glow: (way: number, side: number) => number;
  face: number;
  eyes: number;
  /** His right hand is not where his arm is. */
  reaching?: boolean;
}

function giant(c: Canvas, { chest, left, right, head, glow, face, eyes, reaching }: Pose): void {
  const body = (color: Rgb, x: number, y: number): Rgb => lit(color, glow(way(x, y), Math.sign(x + 0.5 - MIDDLE)));
  stamp(c, LEFT_ARM, ...left, 1, body);
  stamp(c, reaching ? RIGHT_ELBOW : RIGHT_ARM, ...right, 1, body);
  stamp(c, CHEST, ...chest, 1, body);
  stamp(c, HEAD, MIDDLE - HEAD.w / 2 + head[0], head[1], 1, (color) => (color === INK ? ink(face) : color === EYE ? ink(eyes) : color));
}

const PALE = ramp("#12033E", "#4A14D8", "#9A60FF", "#E2D4FF", "#FFFFFF");
/** `k` is how much it shines. */
function moon(c: Canvas, k: number, dx = 0, dy = 0): void {
  const [cx, cy] = [MIDDLE + dx, 7.5 + dy];
  const disc = circle(cx, cy, 17.5);
  c.each((x, y) => c.light(x, y, EDGE, 0.3 * k * Math.exp(-Math.abs(disc(x + 0.5, y + 0.5)) / 2)));
  c.shade((x, y) => {
    const d = disc(x, y);
    const seas = smooth((noise((x - dx) * 0.24 + 3, (y - dy) * 0.28, 5) - 0.5) * 5);
    const light = 0.74 - 0.006 * (x - cx) - 0.01 * (y - cy) + 0.14 * clamp(1 + d / 1.5) - 0.16 * seas;
    return [...PALE(light * k), clamp(0.5 - d) * clamp(k * 3)];
  });
}

/** The dark sky behind him, over the run. `far` is where it ends. */
function night(c: Canvas, k: number, far = 60): void {
  c.shade((x) => [0.002, 0, 0.012, k * 0.94 * smooth(span(x, far, far - 14))]);
}

const FEATHERS = hex("#3A0CC0");
/** A raven that is far away, black in front of the moon: wings up, level and down. */
const FAR_RAVEN = [
  `
  #.....#
  ##...##
  .##.##.
  ..###..
  `,
  `
  .......
  ##...##
  #######
  ..###..
  `,
  `
  .......
  ..###..
  .#####.
  ##...##
  `,
].map((art) => sprite(art, { "#": hex("#0A0428") }));
/** A raven near the viewer. */
const NEAR_RAVEN = [
  `
  ..v...............
  ..vv..............
  ...vvvv...........
  ....vdvvv.........
  ....vdddvv........
  .....vdddvv..vv...
  vv...vddddvvvd#v..
  .vvvvvddddddddddvw
  ...vvvddddddddvv..
  ......vvvvvvv.....
  `,
  `
  ..................
  ..................
  ..................
  ..................
  ..................
  .............vv...
  vv.vvvvvvvvvvd#v..
  .vvvddddddddddddvw
  ...vvvdddddddvvv..
  ......vvvvvvv.....
  `,
  `
  ..................
  ..................
  .............vv...
  vv....vvvvvvvd#v..
  .vvvvvddddddddddvw
  ...vvvddddddddvv..
  .....vddddddv.....
  ....vdddddv.......
  ...vdddvvv........
  ..vvvv............
  `,
].map((art) => sprite(art, { ...COLORS, d: FEATHERS, v: hex("#C8A0FF"), "#": EYE }));

/** `beats` counts the beats of its wings. */
function raven(c: Canvas, wings: Sprite[], x: number, y: number, beats: number): void {
  const art = wings[Math.round(1 - Math.cos(TAU * beats))];
  stamp(c, art, Math.round(x - art.w / 2), Math.round(y - art.h / 2));
}

/** How often his heart beats in a loop, and how many pixels the light from it runs in a beat. */
const BEATS = 4;
const RUN = 52;

const loop = part(5.6, (c, p, t) => {
  night(c, 1);
  moon(c, 1);
  // The far ravens fly in pairs, one a bit behind and below the other.
  for (const late of [0, 0.08]) {
    const [there, back] = [span(p - late, 0, 0.36), span(p - late, 0.46, 0.8)];
    if (there > 0 && there < 1) raven(c, FAR_RAVEN, lerp(2, 46, there), 3 + 40 * late + 1.5 * Math.sin(there * 8), t * 2.4 + 4 * late);
    if (back > 0 && back < 1) raven(c, FAR_RAVEN, lerp(46, 2, back), 6 - 40 * late + 1.5 * Math.sin(back * 6), t * 2.8 + 4 * late);
  }
  const near = span(p, 0.52, 0.86);
  if (near > 0) raven(c, NEAR_RAVEN, lerp(18, 82, near), lerp(20, 2, near ** 0.6), t * 2.2);
  // He breathes in and out twice: up and down by one pixel, one part of him after the other.
  const breath = (late: number) => (fract(p * 2 - late) < 0.5 ? 1 : 0);
  const beat = fract(p * BEATS);
  const side = Math.floor(p * BEATS) % 2 ? 1 : -1;
  giant(c, {
    chest: [0, 0],
    left: [0, breath(0.05)],
    right: [0, breath(0.1)],
    head: [0, breath(0.2)],
    glow: (far, at) => CALM + (1 - CALM) * (at === side || far < 13 ? 1 : 0.1) * surge(far, beat * RUN),
    face: CALM + 0.4 * Math.exp(-beat * 5),
    eyes: 0.8 + 0.4 * Math.exp(-beat * 4),
  });
});

const intro = part(1, (c, _p, t) => {
  const shake = Math.round(1.4 * Math.sin(t * 160) * (flash(t, 0.3) + flash(t - 0.52, 0.2)));
  const rise = (from: number): At => [shake, Math.round(lerp(17, 0, overshoot(span(t, from, from + 0.42))))];
  night(c, smooth(t / 0.25));
  moon(c, smooth(span(t, 0.05, 0.5)), shake, lerp(10, 0, easeOut(t / 0.7)));
  // Ravens fly up from behind him.
  for (const [x, late] of [[15, 0.1], [33, 0.02], [30, 0.24]])
    raven(c, FAR_RAVEN, x + 3 * Math.sin(t * 9 + x), 30 - 48 * (t - late), t * 5 + late);
  for (const [start, climb] of [[0.18, 20], [0.4, 34]]) {
    const age = t - start;
    if (age > 0) raven(c, NEAR_RAVEN, 26 + 85 * age, 18 - climb * age, t * 3.6 + start);
  }
  giant(c, {
    left: rise(-0.05),
    right: rise(0),
    chest: rise(0.12),
    head: rise(0.2),
    glow: (far) => lerp(0, CALM, span(t, 0.5, 0.8)) + 0.8 * surge(far, (t - 0.5) * 110),
    face: lerp(0, CALM, span(t, 0.6, 0.8)) + flash(t - 0.66, 0.3),
    eyes: 0.8 * span(t, 0.66, 0.7) + 0.8 * flash(t - 0.66, 0.3),
  });
  c.each((x, y) => {
    const far = Math.abs(x - MIDDLE);
    if (far < 26 + t * 600) c.light(x, y, EDGE, 2.5 * flash(Math.max(t - far * 0.004, 0), 0.4) * Math.exp((y - 15) / 1.5));
  });
});

/** Points of the pattern, from which splinters fly. */
const SPLINTERS = Array.from({ length: 48 * 16 }, (_, i) => [i % 48, Math.floor(i / 48)] as const)
  .filter(([x, y]) => BODY.at(x, y) === INK && hash(x, y, 1) < 0.25)
  .map(([x, y], i) => ({ x, y, angle: 1.4 * (hash(i, 2) - 0.6), speed: 60 + 90 * hash(i, 3), life: 0.3 + 0.25 * hash(i, 4) }));

/** They fly off to the runner, when the shock gets to them. */
function splinters(c: Canvas, t: number): void {
  for (const { x, y, angle, speed, life } of SPLINTERS) {
    const age = t - Math.hypot(x - STRIKE.x, y - STRIKE.y) / 220;
    const left = 1 - age / life;
    if (age < 0 || left <= 0) continue;
    for (const tail of [0, 1, 2]) {
      const far = Math.max(speed * age - tail, 0);
      const [dx, dy] = [far * Math.cos(angle), 0.7 * far * Math.sin(angle) + 60 * age * age];
      c.light(Math.round(x + dx), Math.round(y + dy), ink(left - 0.25 * tail), 1.4);
    }
  }
}

/** Cracks from the point that was struck: the ends of their straight pieces. */
const CRACKS = Array.from({ length: 7 }, (_, i) => {
  return [0, 5, 10, 16].map((r, j) => {
    const angle = TAU * ((i + 0.7 * hash(i, 5)) / 7) + 0.7 * (hash(i, j, 6) - 0.5);
    return [STRIKE.x + 1.3 * r * Math.cos(angle), STRIKE.y + 0.8 * r * Math.sin(angle)] as const;
  });
});

function cracks(c: Canvas, t: number): void {
  const reach = 3 * easeOut(t / 0.08);
  const heat = 1 - span(t, 0.36, 0.5);
  if (heat <= 0) return;
  for (const points of CRACKS)
    points.slice(1).forEach(([x, y], i) => {
      const [x0, y0] = points[i];
      const far = clamp(reach - i);
      if (far > 0) c.fill(line(x0, y0, lerp(x0, x, far), lerp(y0, y, far), 1), ink(1.6 * heat - 0.6), 4 * heat);
    });
}

const hit = part(0.72, (c, _p, t, frame) => {
  const since = t - STRIKE.t;
  // He is held for as long as a breaker bores, and trembles.
  const knock = since < 0 ? 0 : 1 - smooth(span(since, 0.36, 0.6));
  const tremble = since > 0 && since < 0.25 ? frame % 2 : 0;
  const back = (dx: number, dy: number): At => [Math.round(dx * knock) + tremble, Math.round(dy * knock)];
  night(c, 1);
  moon(c, 1 - 0.4 * knock, Math.round(-knock), 0);
  const shock = since * 150;
  giant(c, {
    chest: back(-3, 1),
    left: back(-2, -2),
    right: back(-4, 2),
    head: back(-6, -1),
    glow: (far) => {
      if (since < 0) return CALM + 0.25;
      const whole = far > shock ? CALM : CALM * span(since, 0.35 + far * 0.006, 0.45 + far * 0.006);
      return Math.max(whole, surge(far, shock, 5));
    },
    face: since < 0 ? 0.8 : CALM * span(since, 0.3, 0.5) + flash(since, 0.2),
    eyes: since < 0 ? 1.3 : 0.8 - 0.6 * knock,
  });
  if (since < 0) return;
  cracks(c, since);
  c.glow(circle(STRIKE.x, STRIKE.y, 5), EDGE, 1.5 * flash(since, 0.12), 2);
  c.glow(circle(STRIKE.x, STRIKE.y, 3), WHITE, 2 * flash(since, 0.12));
  splinters(c, since);
});

/** His open hand near the viewer. The fingers go out of the picture at the top, and his arm fades below it. */
const HAND = sprite(
  `
  ....v###v..v##v..v##v..v###v
  .....v##v..v##v..v##v..v##v.
  .....v###v.v##v..v##v.v###v.
  ......v##v.v##v..v##v.v##v..
  ......v##v.v##vvvv##v.v##v..
  ......vd##vvd#dddd#dvv##dv..
  .v.....vd#dd##dddd##dd#dv...
  v#vv....v#dd#dd##dd#dd#v....
  v###vv..v#d##d#dd#d##d#v....
  .v####v.v#d#dd#dd#dd#d#v....
  ..vv###vv#d#d##dd##d#d#v....
  ...vvd####d#d#d##d#d#d#v....
  .....vvdd#d#d#d##d#d#d#v....
  ......vvd#d#d#d##d#d#d#v....
  ........vd#d#d#dd#d#d#v.....
  .........v#d#d#dd#d#d#v.....
  ..........v#d#d##d#d#v......
  ..........v#d#d##d#d#v......
  ..........v.#.#..#.#.v......
  ............#......#........
  `,
  { ...COLORS, v: hex("#B890FF") },
);
/** Where its left edge is when it stands. */
const HAND_X = 42;

const FIRE_S = 1.92;
/** When his arm is up, when his hand lands, when it goes up again, and when it is gone. */
const RAISED = 0.12;
const SLAM = 7 * FRAME;
const LIFT = 1.44;
const GONE = 1.58;

/** When light leaves his heart, and how fast it runs, in pixels a second. */
const PULSES = [-0.04, 0.3, 0.62, 0.94];
const SPEED = 100;
/** How far it has to go to the wrist of the hand. From there it runs out into the fingertips. */
const WRIST = 22;
const pulses = (far: number, t: number) => Math.max(...PULSES.map((at) => surge(far, (t - at) * SPEED, 9)));

/** His right arm swings up and out of the picture, and reaches for the viewer. He leans after it. */
const ARM = track(smooth, [0, 0], [RAISED, -14], [SLAM - FRAME, -14], [SLAM, 0], [LIFT, 0], [GONE, -14], [GONE + 0.17, 0]);
const LEAN = track(smooth, [0.1, 0], [RAISED, 1], [LIFT, 1], [GONE, 0]);
/** Where the night ends. The run goes dark behind his hand. */
const NIGHT = track(smooth, [0, 60], [SLAM, 90], [LIFT, 90], [LIFT + 0.36, 60]);
/** The light goes from the moon into his hand. So the screen as a whole does not flash when somebody hammers the button. */
const MOONLIGHT = track(smooth, [SLAM - FRAME, 1], [SLAM, 0.25], [LIFT, 0.25], [FIRE_S, 1]);

/** A ring of light that runs out from under his hand when it lands. */
function shock(c: Canvas, t: number): void {
  c.each((x, y) => {
    const k = bump(Math.hypot(x - HAND_X - 15.5, 1.4 * (y - 9.5)), 10 + 260 * t, 2.2) * clamp(1.4 - t / 0.25);
    c.light(x, y, PALE(k), 1.6 * k);
  });
}

const fire = part(FIRE_S, (c, _p, t) => {
  const since = t - SLAM;
  const shake = Math.round(1.6 * Math.sin(t * 150) * flash(since, 0.3));
  const lean = Math.round(LEAN(t));
  night(c, 1, NIGHT(t));
  moon(c, MOONLIGHT(t), shake);
  giant(c, {
    chest: [shake + lean, 0],
    left: [shake, lean],
    right: [shake + lean, Math.round(ARM(t))],
    head: [shake + 2 * lean, 0],
    // Weaker than in his hand, which is what people should look at.
    glow: (far, side) => Math.max(CALM, side > 0 || far < 13 ? 0.75 * pulses(far, t) : 0),
    face: Math.max(CALM, 0.75 * pulses(4, t)),
    eyes: 0.8 + 0.4 * pulses(4, t),
    reaching: t >= SLAM && t < GONE,
  });
  if (since >= 0) shock(c, since);
  const away = 1 - span(t, RAISED, SLAM) ** 1.3 + smooth(span(t, LIFT, GONE));
  const heat = flash(since, 0.16);
  stamp(c, HAND, HAND_X + shake - Math.round(5 * away), Math.round(-30 * away), 1, (color, x, y) =>
    lit(color, Math.max(CALM, pulses(WRIST + Math.hypot(x - 15.5, y - 15.5), t)) + heat),
  );
});

export default { over: true, intro, loop, hit, fire } satisfies Scene;
