import { timeout } from "./timeout.ts";

/** The music of a run, in parts that play one after the other. */
export const MUSIC = [1, 2, 3, 4, 5].map((part) => `music-synthwave-${part}`);
/** A part of the music has eight bars, and an effect of a run one. The BUSY Bar needs a few ms to go from one file to the next. */
export const EFFECT_MS = 2137;
export const PART_MS = 17091;
/** A steal is longer, and plays alone: the music holds its breath. */
export const STEAL_MS = 3000;

export interface Speaker {
  /** Plays an effect, or ends the last one if there is none. During a run, the music goes on behind it and after it. */
  play(effect: string | undefined, running: boolean): void;
  stop(): void;
}

/** The bar plays one sound at a time, and a new one cuts the old one. So each effect of a run also comes with the music mixed in. */
export function speaker(play: (sound: string) => void, silence: () => void): Speaker {
  const timer = timeout();
  /** An effect alone, or the music, also when it is behind an effect. */
  let playing: "effect" | "music" | undefined;
  let part = 0;

  function music(): void {
    playing = "music";
    play(MUSIC[part]);
    part = (part + 1) % MUSIC.length;
    timer.set(music, PART_MS);
  }

  return {
    play(effect, running) {
      if (running && !effect && playing === "music") return;
      timer.clear();
      if (effect) {
        const alone = !running || effect.startsWith("steal-");
        playing = alone ? "effect" : "music";
        play(alone ? effect : `${effect}-music`);
        if (running) timer.set(music, alone ? STEAL_MS : EFFECT_MS);
      } else if (running) music();
      else if (playing) {
        playing = undefined;
        silence();
      }
    },
    stop() {
      timer.clear();
      silence();
    },
  };
}
