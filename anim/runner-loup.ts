// René "Loup" Arcemont: Party Animal, as he stands on his card: a man who is part wolf, in an octagon of light. Each beat lights
// his tattoos and runs outwards. The music stops, his eyes open in the dark, and at the drop he howls and a tattoo comes alive.
import { BLACK, type Canvas, type Rgb, type Shape, W, WHITE, dim, hex, mix, ramp } from "./lib/canvas.ts";
import { bump, clamp, flash, fract, hash, lerp, noise, smooth, span, wrap } from "./lib/math.ts";
import { FPS, type Scene, part } from "./lib/scene.ts";

/** Frames in a beat: 125 beats a minute. */
const BEAT = 15;
/** Beats in the loop. All times below are in beats from its start. */
const BEATS = 16;
const BLINK = 3.6;
/** From here on, the camera shows more of his tattoos, and they light up in turn. PLACES are how far they are from the middle. */
const TURNS = 4;
const PLACES = [-13, 1, 13, 1];
/** His eyes flash, as a hint of what is in him. */
const HINT = 6.5;
/** He closes his eyes, and the camera goes down to his heart. The lights go out, and his eyes open in the dark. */
const LISTEN = 8.5;
const DESCEND = 9;
/** When his heart beats, and how strongly. */
const HEART = [[9.65, 0.6], [10, 1], [10.65, 0.6], [11, 1]];
const DARK = 11;
const STARE = 11.4;
/** He howls, a wolf grows out of his tattoo and takes his place for one beat, and then he is a man again, and calm. */
const DROP = 12;
const GROW = 12.45;
const WOLF = 13;
const MAN = 14;
const AGAIN = 15;
/** Half a grin stays on his face until here, in the next round. */
const STERN = 1.7;
/** The intro lasts this many beats, and its lights go on at the start. */
const LEAD = 1.5;
const START = -1;
/** How many rows the camera is below the top of his hair. */
const CAMERA = { face: 1, tattoos: 3, heart: 9, chest: 13 };

const MIDDLE = W / 2;
/** From black to orange at 0.5, and on to pale. */
const GLOW = ramp("#000000", "#FF5A08", "#FFB848");
const SKIN = ramp("#1C0803", "#6A3012", "#BC6E32", "#F0A860", "#FFDCA4", "#FFF8E4");
/** A tattoo and the pattern in it, from cold to glowing. */
const INK = ramp("#050100", "#3A0600", "#B02000", "#FF4400");
const PATTERN = ramp("#5A2408", "#FF6A10", "#FFE070");
const YELLOW = hex("#FFE820");
/** The colours of the man. Digits are skin, from dark to light. */
const COLORS: Record<string, Rgb> = {
  ...Object.fromEntries([..."0123456789"].map((d) => [d, SKIN(Number(d) / 9)])),
  k: BLACK,
  j: hex("#46291C"),
  e: hex("#FFE4A8"),
  E: hex("#D8A468"),
  f: hex("#E8C8A0"),
  F: WHITE,
  m: hex("#0A0000"),
  t: hex("#F05028"),
};

const rows = (art: string) => art.trim().split("\n").map((row) => row.trim());

const CALM = rows(`
  .......kkkkkkkkkk.......
  ......kjkk3443kkkk......
  .....kkk425665k1kkk.....
  .....kkk53677622kkk.....
  ...6.kkk21254111kkk.6...
  ...47kkk5e2752E3kkk74...
  ....6kkk66575542kkk6....
  ....4kjk75585443kjk4....
  ....kkjk75444443kjkk....
  ...kkjkk75211244kkjkk...
  ..kkjkkk75f55f54kkkjkk..
  ..kkkkk..677776..kkkkk..
  ..kk................kk..
`);
/** The calm head with some other rows in the face, which is 8 pixels wide. */
const changed = (other: Record<number, string>) => CALM.map((row, y) => (other[y] ? row.slice(0, 8) + other[y] + row.slice(16) : row));
const CLOSED = changed({ 4: "33354222", 5: "52275223" });
const GRIN = changed({ 8: "75444414", 9: "75211154" });
const GLARE = changed({ 4: "Y125411Y", 5: "5Y2752Y3" });
const GASP = rows(`
  .......kkkkkkkkkk.......
  ......kjkk4554kkkk......
  .....kkk44566542kkk.....
  .....kkk21566212kkk.....
  ...6.kkk4Y1661Y3kkk.6...
  ...47kkk65277254kkk74...
  ....6kkk76388354kkk6....
  ....4kjk76444454kjk4....
  ....kkjk75FmmF54kjkk....
  ...kkjkk74mttm44kkjkk...
  ..kkjkkk75FttF54kkkjkk..
  ..kkkkk..677776..kkkkk..
  ..kk................kk..
`);
/** With his head back, his hair falls away from his throat. */
const HOWL = rows(`
  .....kkkkk5665kkkkk.....
  .....kkk1Y1661Y1kkk.....
  ...6.kkk65277253kkk.6...
  ...47kkk75388354kkk74...
  ....6kkk74FmmF54kkk6....
  ....kkjk73mmmm34kjkk....
  ...kkjkk73mmmm34kkjkk...
  ..kkjkkk73mttm34kkkjkk..
  .kkjkkk.75FttF54.kkkjkk.
  kkjkkk...677776...kkkjkk
  kkkk....33211233....kkkk
  kk......34454433......kk
  ........23443322........
`);
/** From his neck down. i is the ink of a tattoo, and p the pattern in it. */
const BODY = rows(`
  ............344....2111111112....443............
  .........3455554...2111111112...4555543.........
  ......345566555544431111111134445555665543......
  ....3456776665555444334ii4334445554iii566543....
  ...345665iiiiiii655443iiii34455565iiiii566543...
  ..3456iiiiiiiiii76543iippii344566iiiiiii555443..
  .345iiiiiiii456ii6543iiiipii34566iipiiii555543..
  .34iiiii43456665ii554iippiii34556ipppiii5554343.
  .3456643334567765ii545iiippii45556ipipi65443345.
  .34566532345677765iii4iipiiii455556iii655432345.
  .3456653233456666555433iipipi344556666654323455.
  .3456653122333444iii3333iipipi33444444433223455.
  .345665312233445iiiii4444iipii33333333322223455.
  .34566542123345iiipiii5554ipiii4444444432123455.
  .34566542123345iipppii56654ipii4555555432123455.
  .34566542123345iipipii55554iipi4555555432123455.
  .345665421233456iiiii5545544ipi4555555432123455.
  .3456654212334566iii654445554ii4444444432123455.
  .3456654212334556655543334555444444444432123455.
`);
/** The lines of a wolf, in embers. Its nose is on the tattoo in the middle of his chest. */
const LIVING = rows(`
  ....k.......
  ...k3k......
  ...k33k.....
  ...k313k....
  ...k3113kkkk
  ...k3k13kkkk
  ..kk3kkk3kkk
  ..k3kekkk3kk
  .kk3keeek3kk
  .k3kkkeek3kk
  kkk3kkkkk3kk
  .k3k3kkkk3kk
  ..k3k3kkk3kk
  ...kkk3kk344
  .....kk3kk44
  .......k33k3
`).map((half) => half + [...half].reverse().join(""));
const EMBERS: Record<string, number> = { 1: 0.2, 3: 0.7, 4: 1 };

/** Less light, and warmer: skin that is only dimmed looks olive on the LEDs. */
const warm = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k ** 1.6, b * k ** 2.4];

const kick = (beat: number) => flash(fract(beat), 0.9);

/** How loud the music is. `beat` is below 0 in the intro. */
function volume(beat: number): number {
  if (beat < START) return 0;
  if (beat < LISTEN) return 1;
  if (beat < DROP) return 0;
  return beat < AGAIN ? 1.5 : 1;
}
const hitAt = (beat: number) => kick(beat) * volume(beat);

/** A flash of light when he howls, and weaker ones when the wolf comes and goes. */
const burst = (beat: number) => flash(beat - DROP, 0.4) + 0.5 * (flash(beat - WOLF, 0.4) + flash(beat - MAN, 0.4));

/** How bright the lights are, on him and around him. */
function room(beat: number): number {
  if (beat < START) return 0;
  if (beat < LISTEN || beat >= DROP) return 1;
  return lerp(1, 0.5, span(beat, LISTEN, DESCEND + 1)) * (1 - span(beat, DARK, DARK + 0.25));
}

/** How much a tattoo glows that is `x` pixels from the middle. */
function ember(beat: number, x = 0): number {
  if (beat < START) return 0.9 * smooth(span(beat + LEAD, 0, 0.4) * 1.6 + 0.5 - Math.abs(x) / 20);
  if (beat < 0) return lerp(1, 0.5, span(beat, START, 0));
  if (beat < LISTEN || beat >= AGAIN) {
    const place = PLACES[Math.floor(beat) - TURNS];
    return kick(beat) * (place === undefined ? 1 : lerp(0.3, 1, bump(x, place, 9)));
  }
  if (beat >= DROP) return 0.75 + 0.25 * kick(beat);
  if (beat >= STARE) return 0.45 * span(beat, STARE, DROP);
  return HEART.reduce((sum, [at, k]) => sum + k * flash(beat - at, 0.6), 0);
}

function camera(beat: number): number {
  const move = (from: number, to: number, t: number) => Math.round(lerp(from, to, smooth(t)));
  if (beat < 0) return move(CAMERA.chest, CAMERA.face, span(beat, START - 0.15, -0.05));
  if (beat < DESCEND) return move(CAMERA.face, CAMERA.tattoos, span(beat, TURNS, TURNS + 0.2));
  if (beat < STARE) return move(CAMERA.tattoos, CAMERA.heart, span(beat, DESCEND, DESCEND + 0.9));
  return beat < AGAIN ? 0 : CAMERA.face;
}

function headAt(beat: number): string[] {
  if ((beat >= STARE && beat < DROP) || Math.abs(beat - HINT) < 0.14) return GLARE;
  if (beat >= DROP && beat < AGAIN) return beat < DROP + 0.14 || beat >= AGAIN - 0.2 ? GASP : howl(kick(beat * 2) > 0.35 ? 1 : 0);
  if (beat >= AGAIN || beat < STERN) return GRIN;
  return beat > LISTEN || (beat > BLINK && beat < BLINK + 0.3) ? CLOSED : CALM;
}
/** He howls, with his jaw `open` more rows. */
const howl = (open: number) => [...HOWL.slice(0, 7), ...Array<string>(open).fill(HOWL[6]), ...HOWL.slice(7)];

/** The octagon that he stands in, `grow` pixels larger than on his card, with the camera `down`. It goes on below the screen. */
const octagon = (grow = 0, down = 0): Shape => (x, y) => {
  const [side, top] = [Math.abs(x - MIDDLE) - 25 - grow, 1.5 - grow - down - y];
  return Math.max(side, top, (side + top + 10 + 0.6 * grow) / Math.SQRT2);
};
const outline = (shape: Shape, width: number): Shape => (x, y) => Math.abs(shape(x, y)) - width / 2;

const HEXAGONS = [[3, 4], [6, 13], [68, 3], [65, 11]];
/** The thin lines and the hexagons on both sides of the octagon. */
function isPattern(x: number, y: number): boolean {
  const side = Math.min(x, W - 1 - x);
  if (side + y === 13 || side + y === 5 || y - side === 1 || y - side === 9) return true;
  return HEXAGONS.some(([cx, cy]) => Math.abs(y - cy) <= 2 && Math.abs(x - cx) + Math.abs(y - cy) / 2 <= 3);
}

/** The rings of light that the beats send out: how large they are now, and how bright. */
function rings(beat: number): { grow: number; k: number }[] {
  const step = beat >= DROP && beat < AGAIN ? 0.5 : 1;
  return [0, 1, 2, 3].flatMap((i) => {
    const start = (Math.floor(beat / step) - i) * step;
    const grow = 2 + 17 * (beat - start);
    return grow > 26 || volume(start) === 0 ? [] : [{ grow, k: volume(start) * lerp(1, 0.4, grow / 26) }];
  });
}

/** The light in the octagon, `deep` pixels from its frame. It is darkest behind the man, so that he stands out. */
function backdrop(beat: number, deep: number): Rgb {
  // The wolf is black, and needs more light behind it.
  const near = beat >= WOLF && beat < MAN ? 0.4 : Math.exp(-deep / 6);
  const color = mix(hex("#FF1800"), hex("#FF5000"), near);
  return mix(dim(color, room(beat) * (0.06 + 0.36 * near) * (1 + 0.9 * hitAt(beat))), hex("#FFB040"), 0.8 * burst(beat));
}

/** The octagon, and the lines, the hexagons and the rings of light around it. */
function stage(c: Canvas, beat: number): void {
  // It is further away than he is, so it moves less.
  const down = camera(beat) * 0.6;
  const frame = octagon(0, down);
  const waves = rings(beat).map(({ grow, k }) => ({ k, at: octagon(grow, down) }));
  const [light, hit] = [room(beat), hitAt(beat)];
  c.shade((x, y) => {
    const d = frame(x, y);
    if (d < 0) return backdrop(beat, -d);
    const wave = Math.max(0, ...waves.map(({ at, k }) => k * clamp(0.5 - outline(at, 1.6)(x, y))));
    // A ring lights up the pattern that it goes over.
    const lit = Math.max(0, ...waves.map(({ at, k }) => k * bump(at(x, y), 0, 3)));
    const pattern = d > 2 && isPattern(Math.floor(x), Math.floor(y)) ? light * (0.14 + 0.5 * lit + burst(beat)) : 0;
    const halo = light * (0.16 + 0.24 * hit) * Math.exp(-d / 1.6);
    return GLOW(Math.max(wave, pattern, halo) / 2);
  });
  c.fill(outline(frame, 3), GLOW((light * (0.6 + 0.5 * hit)) / 2));
  c.fill(outline(frame, 0.9), warm(hex("#FFB868"), light * (0.75 + 0.35 * hit)));
}

/** His shoulders, from the middle out: distance and row. */
const SLOPE = [[10.5, 10.3], [12, 10.7], [15, 11.7], [18, 12.9], [20.5, 14.4], [22, 16.5], [23, 19], [23.4, 22], [23.4, 25]];
const HAIRS = 22;
/** The fur on his shoulders stands up with the beat. */
function fur(c: Canvas, down: number, hit: number, k: number): void {
  const [root, tip] = [hex("#C88848"), mix(hex("#FFE4C4"), hex("#FFF6E8"), clamp(hit))];
  for (let i = 0; i < HAIRS * 2; i++) {
    const side = i % 2 ? 1 : -1;
    const n = Math.floor(i / 2);
    const at = ((n + 0.3 + 0.4 * hash(n, 3, side)) / HAIRS) * (SLOPE.length - 1);
    const [from, to] = [SLOPE[Math.floor(at)], SLOPE[Math.min(Math.floor(at) + 1, SLOPE.length - 1)]];
    const [x, y] = [lerp(from[0], to[0], fract(at)), lerp(from[1], to[1], fract(at))];
    const angle = lerp(-1.25, 0.2, Math.min(1, (n / HAIRS) * 1.3)) + 0.4 * (hash(n, 4, side) - 0.5);
    const length = (1.9 + 0.7 * hit) * (0.6 + 0.8 * hash(n, 5, side));
    for (let s = 0; s <= 1; s += 0.2) {
      const [px, py] = [MIDDLE + side * (x + Math.cos(angle) * length * s), y + Math.sin(angle) * length * s];
      c.paint(Math.floor(px), Math.floor(py) - down, warm(mix(root, tip, s), k));
    }
  }
}

type Color = (letter: string, x: number, y: number) => Rgb;
function draw(c: Canvas, art: string[], left: number, top: number, colorOf: Color): void {
  art.forEach((row, y) => [...row].forEach((letter, x) => letter !== "." && c.paint(left + x, top + y, colorOf(letter, x, y))));
}

function man(c: Canvas, beat: number): void {
  const [down, hit] = [camera(beat), hitAt(beat)];
  // When the wolf grows, the light goes out of him into its lines.
  const k = room(beat) * (beat < WOLF ? 1 - 0.65 * span(beat, GROW, WOLF) : 1);
  draw(c, BODY, MIDDLE - 24, 10 - down, (letter, x, y) => {
    const glow = ember(beat, x - 23.5);
    const heat = glow * (0.7 + 0.6 * noise(x / 1.5, y / 1.5, beat * 3));
    if (letter === "i") return INK(heat);
    if (letter === "p") return PATTERN(heat);
    // The light of the tattoos takes over from the light on his skin.
    return warm(COLORS[letter], k * lerp(0.85, 0.55, glow));
  });
  fur(c, down, hit, k);

  // In the dark, only the glow of the tattoos falls on his face.
  const red = 0.4 * ember(beat) * (1 - room(beat));
  const skin: Color = (letter) => {
    if (letter === "Y") return YELLOW;
    const [r, g, b] = warm(COLORS[letter], k * (1.05 + 0.15 * hit));
    return [r + red * COLORS[letter][0] ** 2, g, b];
  };
  const nod = beat < DROP || beat >= AGAIN ? Math.round(1.3 * hit) : 0;
  draw(c, headAt(beat), MIDDLE - 12, nod - down, skin);
}

/** The wolf, or only its lines, which grow upwards and have come to row `from`. Heat runs through them. */
function wolf(c: Canvas, beat: number, { from = 0, alpha = 1, lines = false } = {}): void {
  LIVING.forEach((row, y) => {
    if (y < from) return;
    const heat = 0.75 + 0.8 * bump(y, from, 2) + 0.7 * bump(wrap(y + 32 * beat, 16), 8, 3);
    [...row].forEach((letter, x) => {
      if (EMBERS[letter]) c.paint(MIDDLE - 12 + x, y, GLOW(EMBERS[letter] * heat), alpha);
      else if (letter !== "." && !lines) c.paint(MIDDLE - 12 + x, y, letter === "e" ? hex("#FFF060") : BLACK);
    });
  });
}

function party(c: Canvas, beat: number): void {
  stage(c, beat);
  if (beat >= WOLF && beat < MAN) return wolf(c, beat);
  man(c, beat);
  if (beat >= GROW && beat < WOLF) wolf(c, beat, { from: lerp(16, -1, span(beat, GROW, WOLF)), lines: true });
  if (beat >= MAN && beat < MAN + 0.5) wolf(c, beat, { alpha: 1 - span(beat, MAN, MAN + 0.5), lines: true });
}

export default {
  intro: part((LEAD * BEAT) / FPS, (c, p) => party(c, (p - 1) * LEAD)),
  loop: part((BEATS * BEAT) / FPS, (c, p) => party(c, p * BEATS)),
} satisfies Scene;
