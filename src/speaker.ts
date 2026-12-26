import { timeout } from "./timeout.ts";

/** The music of a run: files of two bars that play one after the other, round and round. */
export const MUSIC = Array.from({ length: 20 }, (_, i) => `music-synthwave-${i + 1}`);
/**
 * The BUSY Bar plays a file in pieces of 2048 samples, and 44,643 samples a second, not 44,100. When the next file comes, it first
 * plays the piece that is on, and one more.
 */
const PIECE_MS = 2048 / 44.643;
const BAR_MS = 46 * PIECE_MS;
const STEP_MS = BAR_MS / 16;
export const MUSIC_MS = 2 * BAR_MS;
/**
 * An effect with music starts on one of the four steps of a beat. A new bar begins with this beat, and the effect ends with that bar.
 * It has whole pieces, or a silence follows.
 */
export const effectMs = (step: number) => BAR_MS - Math.round((step * STEP_MS) / PIECE_MS) * PIECE_MS;
/** The BUSY Bar needs 3 to 20 ms to open a file. */
const OPEN_MS = 12;
/** A steal is longer, and plays alone: the music holds its breath. */
export const STEAL_MS = 3000;

export interface Speaker {
  /** Plays an effect, alone or with the music behind it and after it. Without an effect, the music goes on, or nothing plays. */
  play(effect: string | undefined, withMusic: boolean): void;
  stop(): void;
}

/**
 * The BUSY Bar plays one sound at a time, and a new one cuts the old one. So each effect of a run also comes with the music mixed
 * in, once for each step of a beat. The beat goes on, and after the effect comes the next file of the music.
 */
export function speaker(play: (sound: string) => void, silence: () => void): Speaker {
  const timer = timeout();
  /** An effect alone, or the music, also when it is behind an effect. */
  let playing: "effect" | "music" | undefined;
  let next = 0;
  /** When a beat of the music began. */
  let beat = 0;

  /** @param due - When this file should have come: a timer of the BUSY Bar is 5 to 40 ms late. */
  function music(due = 0): void {
    const now = Date.now();
    playing = "music";
    // Count from there, so that the lateness does not add up. A bigger difference comes from a clock that was set.
    beat = Math.abs(now - due) < 100 ? due : now;
    play(MUSIC[next++ % MUSIC.length]);
    musicAt(beat + MUSIC_MS + OPEN_MS, now);
  }
  const musicAt = (due: number, now: number) => timer.set(() => music(due), due - now);
  /** After a silence the music comes back softly, with its next part. A part is four files. */
  function toNextPart(): void {
    next = Math.ceil(next / 4) * 4;
  }

  return {
    play(effect, withMusic) {
      if (withMusic && !effect && playing === "music") return;
      timer.clear();
      if (effect && withMusic && !effect.startsWith("steal-")) {
        const now = Date.now();
        // Not "% 4": when the clock of the BUSY Bar is set back, the difference is negative.
        const step = playing === "music" ? Math.round((now - beat) / STEP_MS) & 3 : 0;
        playing = "music";
        beat = now - step * STEP_MS;
        play(`${effect}-music-${step + 1}`);
        // It starts one to two pieces from now, and the next file has to come while it plays its last two.
        musicAt(now + effectMs(step) + PIECE_MS / 3, now);
      } else if (effect) {
        playing = "effect";
        toNextPart();
        play(effect);
        if (withMusic) timer.set(music, STEAL_MS);
      } else if (withMusic) music();
      else if (playing) {
        playing = undefined;
        toNextPart();
        silence();
      }
    },
    stop() {
      timer.clear();
      silence();
    },
  };
}
