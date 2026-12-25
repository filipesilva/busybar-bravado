import type { Canvas } from "./canvas.ts";

/**
 * The bar shows a frame every 32 ms: its timers count in steps of 8 ms, and the screen is redrawn every 16 ms, so each
 * frame stays for exactly two redraws. The file says 31, which the bar turns into 1000 / 31 = 32 ms.
 */
export const FPS = 31;
/** The length of a frame in seconds. */
export const FRAME = 0.032;

/** A run of frames. `p` goes from 0 to just under 1, and `t` is the time in seconds. */
export interface Part {
  frames: number;
  draw(c: Canvas, p: number, t: number, frame: number): void;
}

/** What a clip can play. The bar plays one of the others once, and then the loop for ever. */
export const SECTIONS = ["intro", "loop", "hit", "fire", "play", "calm"] as const;

/** A card. */
export interface Scene {
  /** What shows where nothing is drawn: the clip under it, or black. */
  over?: boolean;
  /** The card comes on. */
  intro: Part;
  /** The last frame runs into the first. All the other sections end where the loop starts. */
  loop: Part;
  /** For ice: one of its subroutines is broken, or fires. */
  hit?: Part;
  fire?: Part;
  /** For a moment: the card is played. */
  play?: Part;
  /** For a jack-out: in place of the intro, when no subroutine has fired in the run. */
  calm?: Part;
}

/** When and where a breaker strikes, so that every breaker fits every ice: in the third frame, left of the middle. */
export const STRIKE = { frame: 2, t: 2 * FRAME, x: 26, y: 8 } as const;

/** One clear frame, for a clip that is over. */
export const NOTHING: Part = { frames: 1, draw: () => {} };

export const framesIn = (s: number) => Math.round(s * FPS);

/** A part of about `s` seconds: for 8 it has 248 frames, which take 7.936. So in a loop, `p` comes round, and `t / 8` does not. */
export const part = (s: number, draw: Part["draw"]): Part => ({ frames: framesIn(s), draw });
