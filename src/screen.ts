import type { AnimationElement } from "@busy-app/busy-lib";
import type { Picture, Play } from "./game.ts";
import { timeout } from "./timeout.ts";

const LAYERS = ["scene", "ice", "over"] as const satisfies (keyof Picture)[];
type Layer = (typeof LAYERS)[number];

/** Another app can take the screen, and the bar does not tell. So ask now and then. */
const CHECK_MS = 5000;
const BACKOFF_MS = 1000;
const BACKOFF_MAX_MS = 8000;

/** Plays a section of a clip and then its loop. The bar goes from one to the other without a gap, and starts a section again when it is sent again. */
function play(layer: Layer, { clip, section }: Play): AnimationElement[] {
  const element: AnimationElement = {
    id: layer,
    type: "animation",
    path: `animations/${clip}.anim`,
    x: 0,
    y: 0,
    align: "top_left",
    z_index: LAYERS.indexOf(layer),
  };
  const loop: AnimationElement = { ...element, section: "loop", loop: true };
  return section === "loop" ? [loop] : [{ ...element, section, loop: false }, { ...loop, await_previous_end: true }];
}

/** Removes an element, if it is there, in a request that can also draw others: so nothing else shows in between. */
const remove = (id: string): AnimationElement => ({ id, type: "animation", path: "none.anim", display_until: "1" });

export interface Screen {
  show(picture: Picture): void;
  stop(): void;
}

/** Keeps the bar's screen up to date: sends what changed, one request at a time, and the newest picture when several came in the meantime. */
export function screen(draw: (elements: AnimationElement[]) => Promise<unknown>, report: (err: unknown) => void): Screen {
  let wanted: Picture | undefined;
  /** The last picture that the bar took. */
  let shown: Partial<Picture> = {};
  let sending = false;
  let stopped = false;
  let backoff = 0;
  const timer = timeout();

  function send(check = false): void {
    if (!wanted || sending || stopped) return;
    timer.clear();
    const next = wanted;
    // After a failure, nobody knows what is on the screen.
    const changed = LAYERS.filter((layer) => backoff || next[layer] !== shown[layer]);
    if (!changed.length && !check) {
      timer.set(() => send(true), CHECK_MS);
      return;
    }
    sending = true;
    const elements = changed.flatMap((layer) => {
      const now = next[layer];
      if (!now) return remove(layer);
      // What the bar has already played does not start again.
      return play(layer, now === shown[layer] ? { ...now, section: "loop" } : now);
    });
    // To remove what is not there does nothing, but it fails when the screen is not ours any more.
    draw(elements.length ? elements : [remove("none")])
      .then(
        () => {
          shown = next;
          backoff = 0;
        },
        (err) => {
          report(err);
          backoff = Math.min(backoff * 2 || BACKOFF_MS, BACKOFF_MAX_MS);
        },
      )
      .then(() => {
        sending = false;
        if (backoff && !stopped) timer.set(send, backoff);
        else send();
      });
  }

  return {
    show(picture) {
      wanted = picture;
      send();
    },
    stop() {
      stopped = true;
      timer.clear();
    },
  };
}
