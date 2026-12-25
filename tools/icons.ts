// Draws the icons of the app into src/appmeta: the click symbol of Netrunner, a clock seen at an angle.
//
//   node tools/icons.ts [preview.png]
import { writeFileSync } from "node:fs";
import { png } from "./led.ts";

const FRONT = {
  size: 8,
  colors: { b: "#00BBF2", w: "#FFFFFF" } as Record<string, string>,
  rows: `
    ...bbbb.
    ..b.w..b
    .b..w..b
    b...w..b
    b..w...b
    b.w...b.
    b....b..
    .bbbb...`,
};
const BACK = {
  size: 11,
  colors: { x: "#888888" } as Record<string, string>,
  rows: `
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
    ..xxxx.....`,
};

function draw({ size, colors, rows }: typeof FRONT): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  [...rows.replace(/\s/g, "")].forEach((ch, i) => {
    const color = colors[ch];
    if (color) out.set([...[1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)), 255], i * 4);
  });
  return out;
}

const meta = new URL("../src/appmeta/", import.meta.url);
const icons = [FRONT, BACK].map((icon) => ({ w: icon.size, h: icon.size, rgb: draw(icon) }));
writeFileSync(new URL("icon_front_8x8.png", meta), png(icons[0]));
writeFileSync(new URL("icon_back_11x11.png", meta), png(icons[1]));

if (process.argv[2]) {
  const S = 24;
  const [w, h] = [22 * S, 13 * S];
  const rgb = new Uint8Array(w * h * 3).fill(12);
  icons.forEach((icon, n) => {
    for (let y = 0; y < icon.h * S; y++)
      for (let x = 0; x < icon.w * S; x++) {
        const at = (Math.floor(y / S) * icon.w + Math.floor(x / S)) * 4;
        if (icon.rgb[at + 3] && x % S && y % S) rgb.set(icon.rgb.subarray(at, at + 3), ((y + S) * w + x + S + n * 9 * S) * 3);
      }
  });
  writeFileSync(process.argv[2], png({ w, h, rgb }));
}
