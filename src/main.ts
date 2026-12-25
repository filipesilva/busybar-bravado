import { audioPlay, audioStop, displayDraw } from "@busy-app/busy-lib";
import { device } from "@shared/device";
import { type SettingsValues, loadValues } from "@shared/settings";
import manifest from "./appmeta/manifest.json";
import settings from "./appmeta/settings.json";
import { type Game, ROLES, type Role, game } from "./game.ts";
import { screen } from "./screen.ts";
import { speaker } from "./speaker.ts";

const APP = manifest.id;

/** The cards of each role are the options of its setting. */
const CARDS = Object.fromEntries(
  ROLES.map((role) => [role, settings.fields[role].options.map((o) => o.value).filter((value) => value !== "random")]),
) as Record<Role, string[]>;
const DEFAULTS: SettingsValues = Object.fromEntries(ROLES.map((role) => [role, settings.fields[role].default]));

function main(): void {
  const report = (err: unknown) => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  const bar = screen((elements) => displayDraw(device, { application_name: APP, priority: 50, elements }), report);
  const audio = speaker(
    (name) => void audioPlay(device, { application_name: APP, path: `sounds/${name}.snd` }).catch(report),
    // Fails when nothing plays.
    () => void audioStop(device).catch(() => {}),
  );
  let playing: Game | undefined;
  let sound = false;
  let stopped = false;

  void loadValues(APP)
    // The app also works without the settings.
    .catch((err) => (report(err), DEFAULTS))
    .then((values) => {
      if (stopped) return;
      sound = values.sound !== false;
      playing = game(CARDS, values, (picture, effect, running) => {
        bar.show(picture);
        if (sound) audio.play(effect, running && values.music !== false);
      });
    })
    .catch(report);

  const unbind = listen("input", (event) => {
    if (stopped) return;
    if (event.key === "encoder") playing?.turn(event.delta);
    else if (event.key !== "back") {
      // Not "short", which comes when the button goes up again, and not at all after 0.3 s: a shot comes at once.
      if (event.action === "press") playing?.press(event.key);
    } else if (event.action === "short") {
      stopped = true;
      playing?.stop();
      bar.stop();
      if (sound) audio.stop();
      // The last handle: when it is released, the app ends. So let this handler return first.
      setTimeout(unbind, 0);
    }
  });
}

main();
