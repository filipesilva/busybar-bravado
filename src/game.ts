import { timeout } from "./timeout.ts";

/** Each role has a setting, with the cards that can play it. */
export const ROLES = [
  "runner", "corp", "run", "barrier", "fracter", "sentry", "killer", "gate", "decoder", "breach", "jackout", "steal", "score",
] as const;
export type Role = (typeof ROLES)[number];

/** The breaker for each type of ice. */
const BREAKERS = { barrier: "fracter", sentry: "killer", gate: "decoder" } as const;
type Ice = keyof typeof BREAKERS;
type Breaker = (typeof BREAKERS)[Ice];

/** Cards for the big moments of a game, in the order of the wheel. Byte! stays last, because it comes during a breach: from there it is two or three steps back. */
export const MOMENTS = ["deep-dive", "myoshu", "byte"] as const;
type Moment = (typeof MOMENTS)[number];
const isMoment = (stop: string): stop is Moment => (MOMENTS as readonly string[]).includes(stop);

/** What the app can show. */
type Stop = Exclude<Role, Breaker> | Moment;
/** What else a button can do: act, or go back to where the run or the agenda was called from. */
type Act = "break" | "fire" | "play" | "back";
export type Button = "start" | "ok";

/** What the buttons do at each stop: go to another one, or act. Start is the good case, and OK the bad one. */
const STOPS: Record<Stop, Record<Button, Stop | Act>> = {
  runner: { start: "run", ok: "steal" },
  corp: { start: "run", ok: "score" },
  "deep-dive": { start: "play", ok: "steal" },
  myoshu: { start: "play", ok: "score" },
  byte: { start: "play", ok: "steal" },

  run: { start: "breach", ok: "jackout" },
  barrier: { start: "break", ok: "fire" },
  sentry: { start: "break", ok: "fire" },
  gate: { start: "break", ok: "fire" },

  breach: { start: "back", ok: "steal" },
  jackout: { start: "run", ok: "jackout" },
  steal: { start: "back", ok: "steal" },
  score: { start: "back", ok: "score" },
};

/** Where the wheel stops, at rest and during a run. */
const REST: readonly Stop[] = ["runner", "corp", ...MOMENTS];
const RUN: readonly Stop[] = ["run", "barrier", "sentry", "gate"];

/** The jack-out ends black after this, and then the bar is at rest again. Nothing else changes by itself. */
export const JACKOUT_MS = 2912;

/** One section of a clip, and then its loop. A new object plays from the start, also when it is the same section again. */
export interface Play {
  clip: string;
  section: string;
}

/** What plays on each layer of the screen. The ice is over the scene, and a breaker or the jack-out over both. */
export interface Picture {
  scene: Play | null;
  ice: Play | null;
  over: Play | null;
}

export interface Game {
  press(button: Button): void;
  turn(by: 1 | -1): void;
  stop(): void;
}

/**
 * Follows the game on the table.
 * @param cards - The cards of each role.
 * @param settings - The chosen card of each role, or "random".
 * @param show - Called each time that the screen changes, with everything that is on it, the sound that goes with it, and if a run is on.
 */
export function game(
  cards: Record<Role, readonly string[]>,
  settings: Partial<Record<Role, unknown>>,
  show: (picture: Picture, sound: string | undefined, running: boolean) => void,
): Game {
  let stop: Stop = "runner";
  /** The last stop at rest, and its clip. */
  let home: { stop: Stop; clip: string } = { stop, clip: "" };
  /** The clip of the breach, as long as it is on. An agenda does not end it. */
  let breach: string | undefined;
  /** If a subroutine has fired in this run. */
  let hurt = false;
  let picture: Picture = { scene: null, ice: null, over: null };
  const last: Partial<Record<Role, string>> = {};
  const timer = timeout();

  /** The clip for a role: the card from the settings, or else a random one, but not the last one again. */
  function clipFor(role: Role | Moment): string {
    if (isMoment(role)) return `moment-${role}`;
    const others = cards[role].length > 1 ? cards[role].filter((c) => c !== last[role]) : cards[role];
    const card = cards[role].find((c) => c === settings[role]) ?? others[Math.floor(Math.random() * others.length)];
    last[role] = card;
    return `${role}-${card}`;
  }

  /** Changes some layers. The others play on. */
  function update(layers: Partial<Picture>, sound?: string): void {
    picture = { ...picture, ...layers };
    show(picture, sound, RUN.includes(stop) || !!breach);
  }

  function go(to: Stop, clip = clipFor(to)): void {
    timer.clear();
    const passed = to === "run" && RUN.includes(stop);
    if (to === "run" && !passed) hurt = false;
    if (REST.includes(to)) home = { stop: to, clip };
    if (to !== "steal" && to !== "score") breach = to === "breach" ? clip : undefined;
    stop = to;
    const layers: Partial<Picture> = { ice: null, over: null };
    const calm = to === "jackout" && !hurt;
    layers[to === "jackout" ? "over" : to in BREAKERS ? "ice" : "scene"] = { clip, section: calm ? "calm" : "intro" };
    if (to === "jackout") timer.set(back, JACKOUT_MS);
    // Behind an ice the run goes on, and so does its music.
    update(layers, REST.includes(to) || passed ? undefined : calm ? `${clip}-calm` : clip);
  }

  /** From an agenda to where it was called, and from a run to the side that started it, with the next card. */
  function back(): void {
    if (stop === "breach" || stop === "jackout") return go(home.stop);
    if (!breach) return go(home.stop, home.clip);
    stop = "breach";
    update({ scene: { clip: breach, section: "loop" } });
  }

  const acts: Record<Act, () => void> = {
    break() {
      const clip = clipFor(BREAKERS[stop as Ice]);
      update({ ice: { ...picture.ice!, section: "hit" }, over: { clip, section: "intro" } }, clip);
    },
    fire() {
      hurt = true;
      const { clip } = picture.ice!;
      update({ ice: { clip, section: "fire" }, over: null }, `${clip}-fire`);
    },
    play() {
      const { clip } = picture.scene!;
      update({ scene: { clip, section: "play" } }, clip);
    },
    back,
  };

  const next = (stops: readonly Stop[], by: number) => stops[(stops.indexOf(stop) + by + stops.length) % stops.length];

  go(stop);
  return {
    press(button) {
      const does = STOPS[stop][button];
      if (does in acts) acts[does as Act]();
      else go(does as Stop);
    },
    /** After a run or an agenda, the first click only goes back. */
    turn(by) {
      if (RUN.includes(stop)) go(next(RUN, by));
      else if (REST.includes(stop)) go(next(REST, by));
      else back();
    },
    stop: timer.clear,
  };
}
