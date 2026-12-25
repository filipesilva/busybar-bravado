import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { type TestContext, test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import settings from "../src/appmeta/settings.json" with { type: "json" };
import { MUSIC, effectMs } from "../src/speaker.ts";
import { mockTimers } from "./timers.ts";

/** Node knows neither the paths of tsconfig.json nor, unless it is told, what is JSON. */
registerHooks({
  resolve(name, context, next) {
    const found = next(name.startsWith("@shared/") ? new URL(`../shared/${name.slice(8)}.ts`, import.meta.url).href : name, context);
    return name.endsWith(".json") ? { ...found, importAttributes: { type: "json" } } : found;
  },
});

const DEFAULTS = Object.fromEntries(Object.entries(settings.fields).map(([id, field]) => [id, field.default]));

/** Starts the app on a bar with these settings, and the defaults for the others. Without them, the bar fails to give any. */
async function start(t: TestContext, values?: object) {
  const pending = mockTimers(t);
  t.mock.method(Math, "random", () => 0.99);
  t.mock.method(console, "error", () => {});
  const [drawn, heard]: string[][] = [[], []];
  let handler: ((event: object) => void) | undefined;
  Object.assign(globalThis, {
    __BUSY_ADDR__: "bar",
    listen: (_type: string, to: typeof handler) => ((handler = to), () => (handler = undefined)),
    fetch: async (url: string, { method, body }: RequestInit) => {
      if (url.includes("/settings")) return values ? Response.json({ values: { ...DEFAULTS, ...values } }) : new Response("", { status: 503 });
      const { path, elements } = JSON.parse((body as string) ?? "{}");
      if (url.includes("/audio/")) heard.push(method === "DELETE" ? "silence" : path);
      else drawn.push(elements[0].path);
      return Response.json({});
    },
  });
  const press = (key: string, action = "press") => handler?.({ key, action });
  const turn = (delta: number) => handler?.({ key: "encoder", delta });
  const wait = async (ms: number) => (t.mock.timers.tick(ms), await settle());
  await import(`../src/main.ts?${encodeURI(t.name)}`);
  await settle();
  t.after(() => press("back", "short"));
  return { drawn, heard, press, turn, wait, alive: () => !!handler || pending.size > 0 };
}
const sound = (name: string) => (name === "silence" ? name : `sounds/${name}.snd`);

for (const [values, ...sounds] of [
  [{}, "run-bravado-music-1", MUSIC[0], "barrier-bran-music-1", "breach-pinhole-threading-music-1", "silence"],
  [{ music: false }, "run-bravado", "barrier-bran", "silence", "breach-pinhole-threading", "silence"],
  [{ sound: false }],
] as const)
  test(`the sounds of a run with ${JSON.stringify(values)}`, async (t) => {
    const { heard, press, turn, wait } = await start(t, values);
    press("start");
    assert.deepEqual(heard, sounds.slice(0, 1).map(sound), "at once, and not when the button goes up");
    press("start", "release");
    press("start", "short");
    await wait(effectMs(0) + 50);
    turn(1);
    turn(-1);
    press("start");
    press("start");
    assert.deepEqual(heard, sounds.map(sound));
  });

test("without the settings, the defaults play", async (t) => {
  const { drawn } = await start(t);
  assert.deepEqual(drawn, [`animations/runner-${settings.fields.runner.default}.anim`]);
});

test("a chosen card, the wheel and OK", async (t) => {
  const { drawn, heard, press, turn, wait } = await start(t, { runner: "loup", corp: "hedge-fund" });
  turn(1);
  await wait(0);
  press("ok");
  await wait(0);
  assert.deepEqual(drawn, ["runner-loup", "corp-hedge-fund", "score-orbital-superiority"].map((clip) => `animations/${clip}.anim`));
  assert.deepEqual(heard, [sound("score-orbital-superiority")]);
});

test("a short Back stops the sound, and leaves no timer and no listener", async (t) => {
  const { heard, press, wait, alive } = await start(t, {});
  for (const key of ["start", "ok", "back"]) press(key);
  await wait(0);
  assert.ok(alive(), "the app would not see the button go up");
  press("back", "short");
  assert.equal(heard.at(-1), "silence");
  await wait(0);
  assert.ok(!alive());
});
