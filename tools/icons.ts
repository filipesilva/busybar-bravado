// Draws the icons of the app into src/appmeta: the click symbol of Netrunner, a clock seen at an angle.
import { writeFileSync } from "node:fs";
import { png } from "./led.ts";

const FRONT = `
  ...bbbb.
  ..b.w..b
  .b..w..b
  b...w..b
  b..w...b
  b.w...b.
  b....b..
  .bbbb...`;
const BACK = `
  .....xxxx..
  ...xx....x.
  ..x...x...x
  .x....x...x
  .x....x...x
  x....x....x
  x...x....x.
  x..x.....x.
  x.......x..
  .x....xx...
  ..xxxx.....`;

/** Each letter of the picture is a colour, and "." is clear. */
function draw(file: string, size: number, art: string, colors: Record<string, string>): void {
  const rgba = [...art.replace(/\s/g, "")].map((ch) => colors[ch] ?? "00000000").join("");
  writeFileSync(new URL(`../src/appmeta/${file}`, import.meta.url), png({ w: size, h: size, rgb: Buffer.from(rgba, "hex") }));
}

draw("icon_front_8x8.png", 8, FRONT, { b: "00BBF2FF", w: "FFFFFFFF" });
draw("icon_back_11x11.png", 11, BACK, { x: "888888FF" });
