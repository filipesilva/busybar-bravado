// Pictures of the bar's screen, drawn as round LEDs, for previews and the README.
import { deflateSync } from "node:zlib";
import { H, LED_GAMMA, W } from "../anim/lib/canvas.ts";

export interface Image {
  w: number;
  h: number;
  rgb: Uint8Array;
}

/** The colours of an unlit LED and of the gaps between them. */
const OFF = 18;
const GAP = 6;
/** The bar lights an LED by the value to the power 2.6, a monitor by the value to the power 2.2. */
const MONITOR = Array.from({ length: 256 }, (_, v) => Math.round(255 * (v / 255) ** (LED_GAMMA / 2.2)));

/** How much of each pixel of an LED `size` pixels wide is inside its dot. */
function dot(size: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let inside = 0;
      for (let s = 0; s < 16; s++)
        if (Math.hypot(x + ((s % 4) + 0.5) / 4 - size / 2, y + ((s >> 2) + 0.5) / 4 - size / 2) <= 0.44 * size) inside++;
      out.push(inside / 16);
    }
  return out;
}

/** 3×5 digits, one row in three bits, for the frame numbers. */
const DIGITS = ["75557", "26227", "71747", "71717", "55711", "74717", "74757", "71111", "75757", "75717"];

/**
 * Draws screens as LEDs, `size` pixels each, in a grid with `cols` columns that reads left to right and then down.
 * A screen is 72×16 RGBA or RGB values, as the bar gets them. A label is written over each, when there are any.
 */
export function led(screens: Uint8ClampedArray[], size = 10, cols = 1, labels: number[] = []): Image {
  const head = labels.length ? 14 : 0;
  const margin = 4;
  const [cw, ch] = [W * size + margin * 2, H * size + margin * 2 + head];
  const w = cw * cols;
  const h = ch * Math.ceil(screens.length / cols);
  const rgb = new Uint8Array(w * h * 3).fill(labels.length ? 40 : GAP);
  const mask = dot(size);
  screens.forEach((screen, n) => {
    const [ox, oy] = [(n % cols) * cw + margin, Math.floor(n / cols) * ch + margin + head];
    const bytes = screen.length / (W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const at = (y * W + x) * bytes;
        const on = [0, 1, 2].map((k) => Math.max(MONITOR[screen[at + k]], OFF));
        for (let i = 0; i < mask.length; i++) {
          const to = ((oy + y * size + Math.floor(i / size)) * w + ox + x * size + (i % size)) * 3;
          for (let k = 0; k < 3; k++) rgb[to + k] = Math.round(GAP + (on[k] - GAP) * mask[i]);
        }
      }
    if (labels.length)
      [...String(labels[n])].forEach((digit, i) =>
        [...DIGITS[Number(digit)]].forEach((row, y) => {
          for (let b = 0; b < 3; b++)
            if ((Number(row) >> (2 - b)) & 1)
              for (let s = 0; s < 4; s++) {
                const to = ((oy - 12 + y * 2 + (s >> 1)) * w + ox + i * 8 + b * 2 + (s & 1)) * 3;
                rgb.fill(230, to, to + 3);
              }
        }),
      );
  });
  return { w, h, rgb };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const b of body) crc = CRC[(crc ^ b) & 255] ^ (crc >>> 8);
  const [length, end] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  end.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, body, end]);
}

/** An image as PNG bytes. `rgb` has 3 bytes a pixel, or 4 with an alpha. */
export function png({ w, h, rgb }: Image): Buffer {
  const bytes = rgb.length / (w * h);
  const raw = Buffer.alloc((w * bytes + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * bytes, (y + 1) * w * bytes), y * (w * bytes + 1) + 1);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = bytes === 4 ? 6 : 2;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** Puts one screen over another, as the bar does: it mixes the values, not the light. */
export function over(under: Uint8ClampedArray, top: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(under);
  for (let i = 0; i < out.length; i += 4) {
    const a = top[i + 3] / 255;
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(under[i + k] * (1 - a) + top[i + k] * a);
    out[i + 3] = 255;
  }
  return out;
}
