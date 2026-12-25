import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { type TestContext, test } from "node:test";
import type { AnimationElement } from "@busy-app/busy-lib";
import { decode } from "../anim/lib/format.ts";
import { JACKOUT_MS, MOMENTS, type Picture, type Play, ROLES, type Role, game } from "../src/game.ts";
import { screen } from "../src/screen.ts";
import { EFFECT_MS, MUSIC, PART_MS, STEAL_MS, speaker } from "../src/speaker.ts";
import { mockTimers } from "./timers.ts";

const CARDS = {
  runner: ["gamble", "loup"],
  corp: ["fund", "au"],
  run: ["bravado"],
  barrier: ["bran"],
  fracter: ["propeller", "cleaver"],
  gate: ["attini"],
  decoder: ["buzzsaw"],
  sentry: ["archer"],
  killer: ["revolver"],
  breach: ["pinhole"],
  jackout: ["switch"],
  steal: ["hermes"],
  score: ["orbital"],
} satisfies Record<Role, string[]>;
const FIRST = Object.fromEntries(ROLES.map((role) => [role, CARDS[role][0]]));

/** A game with the first card of each role, and everything that comes out of it. */
function play(t: TestContext, settings: Partial<Record<Role, string>> = FIRST) {
  mockTimers(t);
  const pictures: Picture[] = [];
  const sounds: (string | undefined)[] = [];
  const it = game(CARDS, settings, (picture, sound, running) => {
    pictures.push(picture);
    sounds.push(sound);
    const { scene, over } = pictures.findLast((p) => !/^(steal|score)-/.test(p.scene!.clip))!;
    const inside = /^(run|breach)-/.test(scene!.clip) && !over?.clip.startsWith("jackout-");
    assert.equal(running, inside, "a run is on until the runner leaves");
  });
  return {
    start: () => it.press("start"),
    ok: () => it.press("ok"),
    turn: it.turn,
    sounds,
    picture: () => pictures.at(-1)!,
    shown: () => Object.values(pictures.at(-1)!).filter((p): p is Play => !!p).map((p) => (p.section === "intro" ? p.clip : `${p.clip}:${p.section}`)).join(" + "),
  };
}

test("a run: ice, subroutines that break and fire, breach, steal, and back at rest", (t) => {
  const { start, ok, turn, shown, picture } = play(t);
  assert.equal(shown(), "runner-gamble");
  start();
  assert.equal(shown(), "run-bravado");
  const { scene } = picture();
  turn(1);
  turn(1);
  assert.equal(shown(), "run-bravado + sentry-archer");
  start();
  assert.equal(shown(), "run-bravado + sentry-archer:hit + killer-revolver");
  ok();
  assert.equal(shown(), "run-bravado + sentry-archer:fire");
  turn(1);
  assert.equal(picture().scene, scene, "the run goes on behind the ice");
  turn(1);
  assert.equal(shown(), "run-bravado");
  assert.notEqual(picture().scene, scene, "the runner is off again");
  start();
  assert.equal(shown(), "breach-pinhole");
  ok();
  assert.equal(shown(), "steal-hermes");
  start();
  assert.equal(shown(), "breach-pinhole:loop", "the run is still on");
  start();
  assert.equal(shown(), "runner-gamble");
});

test("nothing changes by itself, only the jack-out ends at rest", (t) => {
  const { start, ok, turn, picture, shown } = play(t);
  const next = () => turn(1);
  const rest = [next, ok, next, next, start, next, start, next, start, next];
  const run = [start, next, start, ok, next, next, next, start, ok, start, start, start];
  for (const press of [...rest, ...run]) {
    press();
    const before = picture();
    t.mock.timers.tick(3600_000);
    assert.equal(picture(), before);
  }
  ok();
  t.mock.timers.tick(JACKOUT_MS);
  assert.equal(shown(), "runner-gamble");
});

test("no ice ends the run by itself", (t) => {
  const { start, ok, turn, shown } = play(t);
  start();
  for (const ice of ["barrier-bran", "sentry-archer", "gate-attini"]) {
    turn(1);
    ok();
    t.mock.timers.tick(60000);
    assert.equal(shown(), `run-bravado + ${ice}:fire`);
  }
  turn(1);
  assert.equal(shown(), "run-bravado");
});

test("each press plays again", (t) => {
  const { start, ok, turn, picture } = play(t);
  const news = (press: () => void) => {
    const before = picture();
    press();
    const after = picture();
    return (["scene", "ice", "over"] as const).filter((layer) => after[layer] && after[layer] !== before[layer]);
  };
  start();
  turn(1);
  for (let i = 0; i < 3; i++) assert.deepEqual(news(start), ["ice", "over"]);
  for (let i = 0; i < 3; i++) assert.deepEqual(news(ok), ["ice"]);
  turn(-1);
  start();
  for (let i = 0; i < 3; i++) assert.deepEqual(news(ok), ["scene"], "the next agenda");
});

test("each ice meets its own type of breaker", (t) => {
  const { start, turn, shown } = play(t);
  start();
  const seen = [1, 2, 3].map(() => (turn(1), start(), shown().split(" + ").slice(1).join(" ")));
  assert.deepEqual(seen, [
    "barrier-bran:hit fracter-propeller",
    "sentry-archer:hit killer-revolver",
    "gate-attini:hit decoder-buzzsaw",
  ]);
});

test("the wheel goes round, both ways", (t) => {
  const { start, turn, shown } = play(t);
  const seen = (by: 1 | -1, times: number) => Array.from({ length: times }, () => (turn(by), shown().replace("run-bravado + ", "")));
  const moments = MOMENTS.map((m) => `moment-${m}`);
  assert.deepEqual(seen(1, 5), ["corp-fund", ...moments, "runner-gamble"]);
  assert.deepEqual(seen(-1, 5), [...moments.toReversed(), "corp-fund", "runner-gamble"]);
  start();
  assert.deepEqual(seen(1, 4), ["barrier-bran", "sentry-archer", "gate-attini", "run-bravado"]);
  assert.deepEqual(seen(-1, 4), ["gate-attini", "sentry-archer", "barrier-bran", "run-bravado"]);
});

test("a run ends at the side that started it", (t) => {
  const { start, ok, turn, shown } = play(t);
  for (const side of ["runner-gamble", "corp-fund"]) {
    for (const leave of [start, () => turn(1), () => turn(-1)]) {
      start();
      start();
      assert.equal(shown(), "breach-pinhole");
      leave();
      assert.equal(shown(), side);
    }
    for (const press of [start, start, ok, start, start]) press();
    assert.equal(shown(), side, "after a steal");
    start();
    ok();
    t.mock.timers.tick(JACKOUT_MS);
    assert.equal(shown(), side);
    turn(1);
  }
});

test("ok is an agenda, and then start and the wheel go back to where it was called", (t) => {
  const { start, ok, turn, shown } = play(t);
  const calls = (agenda: string, place: string) => {
    for (const leave of [start, () => turn(1), () => turn(-1)]) {
      for (let i = 0; i < 2; i++) {
        ok();
        assert.equal(shown(), agenda, place);
      }
      leave();
      assert.equal(shown(), place);
    }
  };
  for (const [agenda, place] of [
    ["steal-hermes", "runner-gamble"],
    ["score-orbital", "corp-fund"],
    ["steal-hermes", "moment-deep-dive"],
    ["score-orbital", "moment-myoshu"],
    ["steal-hermes", "moment-byte"],
  ]) {
    if (place.startsWith("moment-")) start();
    calls(agenda, place);
    turn(1);
  }
  start();
  start();
  calls("steal-hermes", "breach-pinhole:loop");
  start();
  assert.equal(shown(), "runner-gamble", "the run is over");
  calls("steal-hermes", "runner-gamble");
});

test("jacking out is calm, unless a subroutine has fired", (t) => {
  const { start, ok, turn, shown } = play(t);
  start();
  ok();
  assert.equal(shown(), "run-bravado + jackout-switch:calm");
  t.mock.timers.tick(JACKOUT_MS - 1);
  assert.equal(shown(), "run-bravado + jackout-switch:calm");
  t.mock.timers.tick(1);
  assert.equal(shown(), "runner-gamble");
  start();
  turn(1);
  ok();
  turn(-1);
  ok();
  assert.equal(shown(), "run-bravado + jackout-switch");
  start();
  t.mock.timers.tick(60000);
  assert.equal(shown(), "run-bravado", "start runs again");
  ok();
  assert.equal(shown(), "run-bravado + jackout-switch:calm");
});

test("a moment waits, and start plays it", (t) => {
  const { start, turn, shown, sounds } = play(t);
  turn(1);
  turn(1);
  assert.equal(shown(), "moment-deep-dive");
  start();
  assert.equal(shown(), "moment-deep-dive:play");
  assert.deepEqual(sounds.slice(-2), [undefined, "moment-deep-dive"]);
  turn(1);
  assert.equal(shown(), "moment-myoshu");
});

test("random never takes the same card twice in a row", (t) => {
  const { start, turn, shown } = play(t, {});
  start();
  turn(1);
  let before = "";
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    start();
    assert.notEqual(shown(), before);
    seen.add((before = shown()));
  }
  assert.deepEqual([...seen].map((s) => s.split(" + ")[2]).sort(), ["fracter-cleaver", "fracter-propeller"]);
});

test("a random card at rest is still there after an agenda, and another one comes after a run", (t) => {
  const { start, ok, turn, shown } = play(t, {});
  for (const side of ["runner", "corp"]) {
    for (const leave of [() => (start(), start()), () => (ok(), t.mock.timers.tick(JACKOUT_MS))]) {
      const card = shown();
      assert.ok(card.startsWith(side));
      ok();
      start();
      assert.equal(shown(), card);
      start();
      leave();
      assert.notEqual(shown(), card);
    }
    turn(1);
  }
});

test("each event has its sound, and there is one for each", (t) => {
  const { start, ok, turn, sounds } = play(t);
  start();
  turn(1);
  start();
  ok();
  turn(-1);
  start();
  ok();
  start();
  start();
  start();
  ok();
  t.mock.timers.tick(JACKOUT_MS);
  assert.deepEqual(sounds, [
    undefined, "run-bravado", "barrier-bran", "fracter-propeller", "barrier-bran-fire", undefined,
    "breach-pinhole", "steal-hermes", undefined, undefined, "run-bravado", "jackout-switch-calm", undefined,
  ]);
  const wanted = clipsOf(ROLES.filter((role) => role !== "runner" && role !== "corp"))
    .flatMap((clip) => (/^(barrier|gate|sentry)-/.test(clip) ? [clip, `${clip}-fire`] : /^jackout-/.test(clip) ? [clip, `${clip}-calm`] : clip))
    .flatMap((sound) => (IN_RUN.test(sound) ? [sound, `${sound}-music`] : sound))
    .concat(MOMENTS.map((m) => `moment-${m}`), MUSIC);
  assert.deepEqual(readdirSync(SOUNDS).sort(), wanted.map((s) => `${s}.snd`).sort());
});

const SOUNDS = new URL("../src/sounds/", import.meta.url);
const IN_RUN = /^(run|barrier|fracter|gate|decoder|sentry|killer|breach)-/;

test("the music of a run goes on behind each effect and after it, part by part", (t) => {
  mockTimers(t);
  const heard: string[] = [];
  const { play, stop } = speaker((sound) => heard.push(sound), () => heard.push("silence"));
  const wait = (ms: number) => (t.mock.timers.tick(ms), heard.splice(0));
  play(undefined, false);
  assert.deepEqual(wait(60000), [], "nothing to stop");
  play("run", true);
  assert.deepEqual(wait(EFFECT_MS - 1), ["run-music"]);
  assert.deepEqual(wait(1), [MUSIC[0]]);
  play(undefined, true);
  assert.deepEqual(wait(PART_MS - 1), [], "the music just goes on");
  assert.deepEqual(wait(1), [MUSIC[1]]);
  for (let i = 0; i < 3; i++) play("shot", true), t.mock.timers.tick(EFFECT_MS - 1);
  assert.deepEqual(wait(1), ["shot-music", "shot-music", "shot-music", MUSIC[2]]);
  play("shot", true);
  play(undefined, true);
  assert.deepEqual(wait(EFFECT_MS), ["shot-music", MUSIC[3]], "the shot is not cut");
  play("steal-a", true);
  assert.deepEqual(wait(STEAL_MS - 1), ["steal-a"], "the music holds its breath");
  assert.deepEqual(wait(1), [MUSIC[4]]);
  play(undefined, true);
  assert.deepEqual(wait(0), []);
  play("steal-a", true);
  play(undefined, true);
  assert.deepEqual(wait(0), ["steal-a", MUSIC[0]], "the steal ends with its picture");
  for (const part of [...MUSIC.slice(1), ...MUSIC]) assert.deepEqual(wait(PART_MS), [part]);
  play(undefined, false);
  assert.deepEqual(wait(60000), ["silence"], "back at rest");
  play("run", true);
  for (let i = 0; i < 2; i++) play(undefined, false);
  assert.deepEqual(wait(60000), ["run-music", "silence"], "no music after the run");
  play("steal-a", false);
  assert.deepEqual(wait(60000), ["steal-a"], "no run is on");
  play(undefined, false);
  assert.deepEqual(wait(0), ["silence"], "a sound does not outlast its picture");
  play("run", true);
  stop();
  assert.deepEqual(wait(60000), ["run-music", "silence"]);
});

test("the sounds of a run are as long as the app plays them", () => {
  for (const file of readdirSync(SOUNDS).filter((name) => IN_RUN.test(name) || /^(music|steal)-/.test(name))) {
    const ms = statSync(new URL(file, SOUNDS)).size / 88.2;
    const wanted = file.startsWith("music-") ? PART_MS : file.startsWith("steal-") ? STEAL_MS : EFFECT_MS;
    if (!file.includes("music")) assert.ok(ms <= wanted, `${file} is cut by the music`);
    // After the last bar, the echoes go on for 0.2 s.
    else assert.ok(Math.abs(ms - 200 - wanted) < 2, `${file} does not fit the times in src/speaker.ts`);
  }
});

/** The screen of a bar that answers when told to. */
function bar(t: TestContext) {
  mockTimers(t);
  const requests: string[] = [];
  const answers: PromiseWithResolvers<void>[] = [];
  const draw = (elements: AnimationElement[]) => {
    requests.push(elements.map((e) => (e.display_until ? `-${e.id}` : `${e.id}:${(e as { path: string }).path}:${e.section}`)).join(" "));
    answers.push(Promise.withResolvers());
    return answers.at(-1)!.promise;
  };
  const settle = () => new Promise((done) => setImmediate(done));
  const { show, stop } = screen(draw, () => {});
  return {
    requests,
    stop,
    show: (scene: Play, ice: Play | null = null, over: Play | null = null) => show({ scene, ice, over }),
    async answer(ok = true) {
      if (ok) answers.at(-1)!.resolve();
      else answers.at(-1)!.reject(new Error("409"));
      await settle();
    },
  };
}
const both = (layer: string, { clip, section }: Play) => `${layer}:animations/${clip}.anim:${section} ${layer}:animations/${clip}.anim:loop`;
const clip = (name: string, section = "intro"): Play => ({ clip: name, section });
const [RUN, GATE, SENTRY, REST] = [clip("run-a"), clip("gate-b"), clip("sentry-c"), clip("runner-d")];

test("sends only the layers that change", async (t) => {
  const { requests, show, answer } = bar(t);
  show(RUN);
  assert.equal(requests.pop(), `${both("scene", RUN)} -ice -over`);
  await answer();
  show(RUN, GATE);
  assert.equal(requests.pop(), both("ice", GATE));
  await answer();
  show(REST);
  assert.equal(requests.pop(), `${both("scene", REST)} -ice`);
});

test("sends the same section again when it plays again", async (t) => {
  const { requests, show, answer } = bar(t);
  for (let i = 0; i < 3; i++) {
    const [hit, shot] = [clip("sentry-c", "hit"), clip("killer-d")];
    show(RUN, hit, shot);
    assert.equal(requests.pop(), i ? `${both("ice", hit)} ${both("over", shot)}` : `${both("scene", RUN)} ${both("ice", hit)} ${both("over", shot)}`);
    await answer();
  }
});

test("one request at a time, and then only the newest picture", async (t) => {
  const { requests, show, answer } = bar(t);
  show(RUN);
  show(RUN, GATE);
  show(RUN, SENTRY);
  assert.equal(requests.length, 1);
  await answer();
  assert.deepEqual(requests.slice(1), [both("ice", SENTRY)]);
  await answer();
  assert.equal(requests.length, 2);
});

test("draws everything again after a failure, less and less often", async (t) => {
  const { requests, show, answer } = bar(t);
  show(RUN, GATE);
  const all = requests[0];
  for (const wait of [1000, 2000, 4000, 8000, 8000]) {
    await answer(false);
    const count = requests.length;
    t.mock.timers.tick(wait - 1);
    assert.equal(requests.length, count);
    t.mock.timers.tick(1);
    assert.deepEqual(requests.slice(count), [all]);
  }
  await answer(false);
  show(RUN);
  assert.equal(requests.at(-1), `${both("scene", RUN)} -ice -over`);
});

test("notices that another app took the screen", async (t) => {
  const { requests, show, stop, answer } = bar(t);
  show(RUN);
  await answer();
  t.mock.timers.tick(5000);
  assert.equal(requests.at(-1), "-none");
  await answer(false);
  t.mock.timers.tick(1000);
  assert.equal(requests.at(-1), "scene:animations/run-a.anim:loop -ice -over", "what has played does not play again");
  await answer();
  stop();
  const count = requests.length;
  t.mock.timers.tick(60000);
  assert.equal(requests.length, count);
});

/** The clips of some roles, from their settings. */
function clipsOf(roles: readonly Role[]): string[] {
  const { fields } = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
  return roles.flatMap((role) => {
    const cards: string[] = fields[role].options.map((o: { value: string }) => o.value);
    const clips = cards.filter((card) => card !== "random").map((card) => `${role}-${card}`);
    assert.equal(cards.includes("random"), clips.length > 1, `${role}: random needs two cards`);
    assert.ok(clips.includes(`${role}-${fields[role].default}`), `${role}: the default is a card`);
    return clips;
  });
}

test("every setting has its clips, and every clip its setting", () => {
  const wanted = [...clipsOf(ROLES), ...MOMENTS.map((m) => `moment-${m}`)];
  const dir = new URL("../src/animations/", import.meta.url);
  assert.ok(existsSync(dir), "run npm run anim build first");
  assert.deepEqual(readdirSync(dir).sort(), wanted.map((clip) => `${clip}.anim`).sort());
  for (const name of wanted) {
    const role = name.split("-")[0];
    const { width, height, fps, sections, frames } = decode(readFileSync(new URL(`${name}.anim`, dir)));
    assert.deepEqual([width, height, fps], [72, 16, 31], name);
    const more = ["barrier", "gate", "sentry"].includes(role) ? ["hit", "fire"] : role === "moment" ? ["play"] : role === "jackout" ? ["calm"] : [];
    assert.deepEqual(sections.map((s) => s.name), ["intro", "loop", ...more], name);
    if (role === "jackout") for (const { start, end } of sections) assert.ok((end - start + 1) * 32 <= JACKOUT_MS, `${name} is too long`);
    const loop = frames.slice(sections[1].start, sections[1].end + 1);
    if (role === "jackout") assert.ok(loop.every((px) => px.every((v, i) => v === (i % 4 === 3 ? 255 : 0))), `${name} ends black`);
    if (["fracter", "decoder", "killer"].includes(role)) assert.ok(loop.every((px) => px.every((v) => v === 0)), `${name} ends clear`);
  }
});
