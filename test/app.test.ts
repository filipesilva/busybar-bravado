import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { type TestContext, test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import type { AnimationElement } from "@busy-app/busy-lib";
import { decode } from "../anim/lib/format.ts";
import { hash } from "../anim/lib/math.ts";
import settings from "../src/appmeta/settings.json" with { type: "json" };
import { JACKOUT_MS, MOMENTS, type Picture, type Play, ROLES, type Role, game } from "../src/game.ts";
import { screen } from "../src/screen.ts";
import { MUSIC, MUSIC_MS, STEAL_MS, effectMs, speaker } from "../src/speaker.ts";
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
  const rest = [next, ok, next, ...MOMENTS.flatMap(() => [next, start]), next];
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
  const others = ["corp-fund", ...MOMENTS.map((m) => `moment-${m}`)];
  assert.deepEqual(seen(1, others.length + 1), [...others, "runner-gamble"]);
  assert.deepEqual(seen(-1, others.length + 1), [...others.toReversed(), "runner-gamble"]);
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
    ...MOMENTS.map((m) => [m === "myoshu" ? "score-orbital" : "steal-hermes", `moment-${m}`]),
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
  const [first, second] = MOMENTS.map((m) => `moment-${m}`);
  turn(1);
  turn(1);
  assert.equal(shown(), first);
  start();
  assert.equal(shown(), `${first}:play`);
  assert.deepEqual(sounds.slice(-2), [undefined, first]);
  turn(1);
  assert.equal(shown(), second);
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

test("each event has its sound", (t) => {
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
});

test("the music of a run goes on behind each effect and after it, file by file", (t) => {
  mockTimers(t);
  const heard: string[] = [];
  const { play, stop } = speaker((sound) => heard.push(sound), () => heard.push("silence"));
  const wait = (ms: number) => (t.mock.timers.tick(ms), heard.splice(0));
  const file = (n: number) => `music-synthwave-${n}`;
  play(undefined, false);
  assert.deepEqual(wait(60000), [], "nothing to stop");
  play("run", true);
  assert.deepEqual(wait(effectMs(0) - 50), ["run-music-1"]);
  assert.deepEqual(wait(50), [file(1)]);
  play(undefined, true);
  assert.deepEqual(wait(MUSIC_MS - 50), [], "the music just goes on");
  assert.deepEqual(wait(60), [file(2)]);
  play("shot", true);
  play(undefined, true);
  assert.deepEqual(wait(effectMs(0) - 20), ["shot-music-1"], "the shot is not cut");
  assert.deepEqual(wait(50), [file(3)]);
  assert.ok(MUSIC_MS <= 2 * effectMs(0), "a file is short, so the music goes on about where it was");
  play("steal-a", true);
  assert.deepEqual(wait(STEAL_MS - 1), ["steal-a"], "the music holds its breath");
  assert.deepEqual(wait(1), [file(5)], "and comes back with its next part");
  play(undefined, true);
  assert.deepEqual(wait(0), []);
  play("steal-a", true);
  play(undefined, true);
  assert.deepEqual(wait(0), ["steal-a", file(9)], "the steal ends with its picture");
  for (let i = 9; i < 50; i++) assert.deepEqual(wait(MUSIC_MS + 50), [file((i % 20) + 1)]);
  play(undefined, false);
  assert.deepEqual(wait(60000), ["silence"], "back at rest");
  play("run", true);
  assert.deepEqual(wait(effectMs(0) + 50), ["run-music-1", file(13)], "the next run starts with another part");
  play(undefined, false);
  assert.deepEqual(wait(0), ["silence"]);
  play("run", true);
  for (let i = 0; i < 2; i++) play(undefined, false);
  assert.deepEqual(wait(60000), ["run-music-1", "silence"], "no music after the run");
  play("steal-a", false);
  assert.deepEqual(wait(60000), ["steal-a"], "no run is on");
  play(undefined, false);
  assert.deepEqual(wait(0), ["silence"], "a sound does not outlast its picture");
  play("run", true);
  stop();
  assert.deepEqual(wait(60000), ["run-music-1", "silence"]);
});

test("the beat goes on when an effect starts", (t) => {
  mockTimers(t);
  let heard = "";
  const { play } = speaker((sound) => (heard = sound), () => {});
  const step = effectMs(0) / 16;
  play(undefined, true);
  // Shots at any moment: each of them starts at the step of the beat that is nearest, and the beat goes on from there.
  for (const [steps, version] of [[0, 1], [0.4, 1], [0.4, 1], [0.6, 2], [1, 3], [1.4, 4], [1, 1], [2, 3], [13, 4]]) {
    t.mock.timers.tick(steps * step);
    play("shot", true);
    assert.equal(heard, `shot-music-${version}`);
  }
  t.mock.timers.tick(effectMs(3) + 50);
  assert.equal(heard, MUSIC[1], "after the end of the bar");
  t.mock.timers.setTime(Date.now() - 3 * step);
  play("shot", true);
  assert.equal(heard, "shot-music-2", "the clock was set back");
});

const SOUNDS = new URL("../src/sounds/", import.meta.url);

test("the sounds of a run are as long as the app plays them", () => {
  const files = readdirSync(SOUNDS);
  for (const file of files) {
    // The BUSY Bar plays 44,643 samples a second, not 44,100.
    const { size } = statSync(new URL(file, SOUNDS));
    const ms = size / 2 / 44.643;
    const version = file.match(/-music-(\d)/)?.[1];
    const exact = version ? effectMs(+version - 1) : file.startsWith("music-") ? MUSIC_MS : undefined;
    const most = file.startsWith("steal-") ? STEAL_MS : files.includes(file.replace(".snd", "-music-1.snd")) ? effectMs(0) : Infinity;
    if (exact) assert.ok(size % 4096 === 0 && Math.abs(ms - exact) < 0.01, `${file} does not fit the times in src/speaker.ts`);
    else assert.ok(ms <= most, `${file} is cut by the music`);
  }
});

test("the versions of an effect end with the same music", () => {
  const [first, ...others] = [1, 2, 3, 4].map((version) => {
    const file = readFileSync(new URL(`killer-revolver-music-${version}.snd`, SOUNDS));
    return Array.from({ length: 2048 }, (_, i) => file.readInt16LE(file.length - 4096 + 2 * i));
  });
  assert.ok(Math.max(...first) > 1000, "it goes on behind the effect");
  for (const end of others) assert.ok(end.every((v, i) => Math.abs(v - first[i]) < 100), "and keeps the beat");
});

test("a sound of a run never ends before the next one is asked for", (t) => {
  mockTimers(t);
  const { setTimeout } = globalThis;
  let timers = 0;
  t.mock.method(globalThis, "setTimeout", (run: () => void, ms: number) => setTimeout(run, ms + [5, 40, 22, 40, 13][timers++ % 5]));
  // A quick BUSY Bar: it opens each file in 3 ms, and its amplifier is awake.
  const piece = effectMs(0) / 46;
  let start = 0;
  let end = 0;
  let files = 0;
  const { play } = speaker((sound) => {
    const now = Date.now();
    if (files++) assert.ok(now < end, `${sound} comes ${now - end} ms late`);
    start = files === 1 ? now + 3 : Math.min(end, start + (Math.floor((now - start) / piece) + 2) * piece) + 3;
    end = start + Math.ceil(statSync(new URL(`${sound}.snd`, SOUNDS)).size / 4096) * piece;
  }, () => {});
  for (const effect of ["run-bravado", "killer-revolver", "steal-hermes", "breach-pinhole-threading"]) {
    play(effect, true);
    for (let ms = 0; ms < 120000; ms++) t.mock.timers.tick(1);
  }
  assert.ok(files > 110);
});

test("the music stays in time when its timers come late", (t) => {
  mockTimers(t);
  const now = Date.now;
  let clock = 0;
  t.mock.method(Date, "now", () => now() + clock);
  let heard = 0;
  const { play } = speaker(() => heard++, () => {});
  const wait = (ms: number) => (t.mock.timers.tick(ms), heard);
  play(undefined, true);
  assert.equal(wait(MUSIC_MS), 1);
  assert.equal(wait(60), 2, "late");
  assert.equal(wait(MUSIC_MS - 60), 2);
  assert.equal(wait(40), 3, "and the next file is not late for that");
  for (const hour of [3600000, -3600000]) {
    clock += hour;
    const before = heard;
    assert.equal(wait(MUSIC_MS), before + 1, "the clock was set");
    assert.equal(wait(MUSIC_MS), before + 1);
    assert.equal(wait(40), before + 2);
  }
});

/** The screen of a bar that answers when told to. */
function bar(t: TestContext) {
  const pending = mockTimers(t);
  const requests: string[] = [];
  const answers: PromiseWithResolvers<void>[] = [];
  const draw = (elements: AnimationElement[]) => {
    const text = (e: AnimationElement) => `${e.await_previous_end ? "then " : ""}${e.id}:${(e as { path: string }).path}:${e.section}${e.loop ? " for ever" : ""}`;
    requests.push(elements.map((e) => (e.display_until ? `-${e.id}` : text(e))).join(" "));
    answers.push(Promise.withResolvers());
    return answers.at(-1)!.promise;
  };
  const { show, stop } = screen(draw, () => {});
  return {
    pending,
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
const both = (layer: string, { clip, section }: Play) => `${layer}:animations/${clip}.anim:${section} then ${layer}:animations/${clip}.anim:loop for ever`;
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
  await answer();
  show(RUN, GATE);
  assert.equal(requests.at(-1), both("ice", GATE), "and then only what changes");
});

test("notices that another app took the screen", async (t) => {
  const { requests, show, stop, answer } = bar(t);
  show(RUN);
  await answer();
  t.mock.timers.tick(5000);
  assert.equal(requests.at(-1), "-none");
  await answer(false);
  t.mock.timers.tick(1000);
  assert.equal(requests.at(-1), "scene:animations/run-a.anim:loop for ever -ice -over", "what has played does not play again");
  await answer();
  stop();
  const count = requests.length;
  t.mock.timers.tick(60000);
  assert.equal(requests.length, count);
});

for (const ok of [true, false])
  test(`a request on its way that ${ok ? "succeeds" : "fails"} does not keep the app open after Back`, async (t) => {
    const { pending, show, stop, answer } = bar(t);
    show(RUN);
    stop();
    await answer(ok);
    assert.equal(pending.size, 0);
  });

/** The cards of a role, from its setting. */
function cardsOf(role: Role): string[] {
  const { options, default: chosen } = settings.fields[role];
  const cards = options.map((o) => o.value).filter((card) => card !== "random");
  assert.equal(cards.length < options.length, cards.length > 1, `${role}: random needs two cards`);
  assert.ok(cards.includes(chosen), `${role}: the default is a card`);
  return cards;
}

test("there is a file for all that the app plays, and no others", (t) => {
  mockTimers(t);
  const sounds = new Set(MUSIC);
  const clips: Record<string, { layer: string; played: Set<string> }> = {};
  const [mixed, alone] = [1, 2].map(() => speaker((sound) => sounds.add(sound), () => {}));
  const cards = Object.fromEntries(ROLES.map((role) => [role, cardsOf(role)])) as Record<Role, string[]>;
  const it = game(cards, {}, (picture, sound, running) => {
    mixed.play(sound, running);
    alone.play(sound, false);
    for (const [layer, play] of Object.entries(picture))
      if (play) (clips[play.clip] ??= { layer, played: new Set(["loop"]) }).played.add(play.section);
  });
  const steps = [() => it.press("start"), () => it.press("ok"), () => it.turn(1), () => it.turn(-1)];
  // So many random steps that each file comes up many times.
  for (let i = 0; i < 10000; i++) {
    steps[Math.floor(hash(i) * steps.length)]();
    t.mock.timers.tick(1000 * hash(i, 1));
  }
  assert.deepEqual(readdirSync(SOUNDS).sort(), [...sounds].map((sound) => `${sound}.snd`).sort());
  const dir = new URL("../src/animations/", import.meta.url);
  assert.deepEqual(readdirSync(dir).sort(), Object.keys(clips).map((clip) => `${clip}.anim`).sort());
  for (const [name, { layer, played }] of Object.entries(clips)) {
    const role = name.split("-")[0];
    const { width, height, fps, mode, sections, frames } = decode(readFileSync(new URL(`${name}.anim`, dir)));
    assert.deepEqual([width, height, fps], [72, 16, 31], name);
    assert.deepEqual(sections.map((s) => s.name).sort(), [...played].sort(), name);
    assert.equal(mode, layer === "scene" ? "rgb" : "rgba", `${name}: "over: true" is for what plays over the run`);
    if (role === "jackout") for (const { start, end } of sections) assert.ok((end - start + 1) * 32 <= JACKOUT_MS, `${name} is too long`);
    const loop = frames.slice(sections[1].start, sections[1].end + 1);
    if (role === "jackout") assert.ok(loop.every((px) => px.every((v, i) => v === (i % 4 === 3 ? 255 : 0))), `${name} ends black`);
    if (["fracter", "decoder", "killer"].includes(role)) assert.ok(loop.every((px) => px.every((v) => v === 0)), `${name} ends clear`);
  }
});
