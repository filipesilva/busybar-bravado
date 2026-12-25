import { type Canvas, type Rgb, mix } from "./canvas.ts";

/** A small picture. `at` gives null where it is clear. */
export interface Sprite {
  w: number;
  h: number;
  at(x: number, y: number): Rgb | null;
}

export const rows = (art: string) => art.trim().split("\n").map((row) => row.trim());

/** A picture from rows of letters. Each letter is a colour, and "." is clear. */
export function sprite(art: string, colors: Record<string, Rgb>): Sprite {
  const lines = rows(art);
  const w = lines[0].length;
  lines.forEach((row, y) => {
    if (row.length !== w) throw new Error(`row ${y} is ${row.length} wide, not ${w}`);
    for (const ch of row) if (ch !== "." && !colors[ch]) throw new Error(`no colour ${ch}`);
  });
  return { w, h: lines.length, at: (x, y) => colors[lines[y]?.[x] ?? "."] ?? null };
}

/**
 * Paints a sprite with its top left corner at (left, top), which can be between two pixels.
 * `tint` can change the colour of each pixel of the sprite.
 */
export function stamp(c: Canvas, s: Sprite, left: number, top: number, alpha = 1, tint: (color: Rgb, x: number, y: number) => Rgb = (v) => v): void {
  const [x0, y0] = [Math.floor(left), Math.floor(top)];
  const [fx, fy] = [left - x0, top - y0];
  for (let y = 0; y <= s.h; y++)
    for (let x = 0; x <= s.w; x++) {
      let color: Rgb | undefined;
      let sum = 0;
      for (const [dx, dy, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
        const from = k > 0 ? s.at(x - dx, y - dy) : null;
        if (!from) continue;
        sum += k;
        const tinted = tint(from, x - dx, y - dy);
        color = color ? mix(color, tinted, k / sum) : tinted;
      }
      if (color) c.paint(x0 + x, y0 + y, color, sum * alpha);
    }
}
