import type { Pixels } from "./format.ts";
import { clamp, lerp } from "./math.ts";

/** The front screen. */
export const W = 72;
export const H = 16;

/** Light: 1 is a fully lit LED. Sums can go over 1, and then burn towards white. */
export type Rgb = readonly [r: number, g: number, b: number];

/** The bar lights an LED by the colour value to this power: 2.5 when dimmed, 2.8 at full brightness. */
export const LED_GAMMA = 2.6;

/** "#RRGGBB" as it looks on a monitor, as light. */
export function hex(color: string): Rgb {
  const n = parseInt(color.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2) as unknown as Rgb;
}

export const WHITE: Rgb = [1, 1, 1];
export const BLACK: Rgb = [0, 0, 0];

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const add = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** A gradient through colours that are evenly spaced from 0 to 1. */
export function ramp(...colors: string[]): (t: number) => Rgb {
  const stops = colors.map(hex);
  return (t) => {
    const at = clamp(t) * (stops.length - 1);
    const i = Math.min(Math.floor(at), stops.length - 2);
    return mix(stops[i], stops[i + 1], at - i);
  };
}

export type Point = readonly [x: number, y: number];

/** A point after a turn around (0, 0), against the clock. */
export function turned(x: number, y: number, angle: number): Point {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos + y * sin, y * cos - x * sin];
}

/** The distance from a point to the edge of a shape, in pixels: negative inside it. Pixel (x, y) has its centre at x + 0.5, y + 0.5. */
export type Shape = (x: number, y: number) => number;

export const circle = (cx: number, cy: number, r: number): Shape => (x, y) => Math.hypot(x - cx, y - cy) - r;
export const ring = (cx: number, cy: number, r: number, width: number): Shape => (x, y) =>
  Math.abs(Math.hypot(x - cx, y - cy) - r) - width / 2;
export const box = (x0: number, y0: number, x1: number, y1: number): Shape => (x, y) => {
  const dx = Math.max(x0 - x, x - x1);
  const dy = Math.max(y0 - y, y - y1);
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
};
export const line = (x0: number, y0: number, x1: number, y1: number, width: number): Shape => {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length2 = dx * dx + dy * dy || 1;
  return (x, y) => {
    const t = clamp(((x - x0) * dx + (y - y0) * dy) / length2);
    return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) - width / 2;
  };
};
/** A closed shape through points, in any order of turn. */
export const polygon = (...points: Point[]): Shape => (x, y) => {
  let inside = false;
  let best = Infinity;
  points.forEach(([x1, y1], i) => {
    const [x0, y0] = points[(i || points.length) - 1];
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
    best = Math.min(best, line(x0, y0, x1, y1, 0)(x, y));
  });
  return inside ? -best : best;
};
export const either = (...shapes: Shape[]): Shape => (x, y) => Math.min(...shapes.map((s) => s(x, y)));

/** A picture of the screen, in light. It starts clear, so that the layer under it shows. */
export class Canvas {
  /** Red, green, blue and alpha for each pixel, row by row. The colours are multiplied by the alpha. */
  readonly px = new Float32Array(W * H * 4);

  /** Makes all of it black. */
  black(): void {
    for (let i = 0; i < this.px.length; i += 4) this.px.set([0, 0, 0, 1], i);
  }

  /** Puts a colour over a pixel. */
  paint(x: number, y: number, c: Rgb, alpha = 1): void {
    if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
    const i = (Math.floor(y) * W + Math.floor(x)) * 4;
    const a = Math.min(alpha, 1);
    for (let k = 0; k < 3; k++) this.px[i + k] = this.px[i + k] * (1 - a) + c[k] * a;
    this.px[i + 3] = this.px[i + 3] * (1 - a) + a;
  }

  /** Adds light to a pixel. On a clear pixel, it covers the layer below by as much as it is bright. */
  light(x: number, y: number, c: Rgb, k = 1): void {
    if (x < 0 || y < 0 || x >= W || y >= H || k <= 0) return;
    const i = (Math.floor(y) * W + Math.floor(x)) * 4;
    for (let j = 0; j < 3; j++) this.px[i + j] += c[j] * k;
    const bright = Math.max(this.px[i], this.px[i + 1], this.px[i + 2]);
    // The bar mixes layers by colour value, not by light.
    this.px[i + 3] = Math.max(this.px[i + 3], Math.min(bright, 1) ** (1 / LED_GAMMA));
  }

  /** Adds light to the four pixels around a point, so that it moves smoothly. (0.5, 0.5) is the middle of the first pixel. */
  spark(x: number, y: number, c: Rgb, k = 1): void {
    const [fx, fy] = [x - 0.5, y - 0.5];
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]])
      this.light(x0 + dx, y0 + dy, c, k * (1 - Math.abs(fx - x0 - dx)) * (1 - Math.abs(fy - y0 - dy)));
  }

  /** Paints a shape, with smooth edges. */
  fill(shape: Shape, c: Rgb, alpha = 1): void {
    this.each((x, y) => this.paint(x, y, c, alpha * clamp(0.5 - shape(x + 0.5, y + 0.5))));
  }

  /** Lights a shape, with smooth edges and a halo that fades over about `halo` pixels. */
  glow(shape: Shape, c: Rgb, k = 1, halo = 0): void {
    this.each((x, y) => {
      const d = shape(x + 0.5, y + 0.5);
      const core = clamp(0.5 - d);
      const around = halo > 0 ? 0.35 * Math.exp(-Math.max(d, 0) / halo) : 0;
      this.light(x, y, c, k * Math.max(core, around));
    });
  }

  /** Paints every pixel with what `at` gives for its centre: light, and an alpha that is 1 when left out. Null leaves a pixel as it is. */
  shade(at: (x: number, y: number) => readonly [number, number, number, number?] | null): void {
    this.fine(1, at);
  }

  /** Like `shade`, but the mean of n by n points in each pixel: for patterns that are finer than a pixel, or that move slowly. */
  fine(n: number, at: (x: number, y: number) => readonly [number, number, number, number?] | null): void {
    this.each((x, y) => {
      const sum = [0, 0, 0, 0];
      for (let i = 0; i < n * n; i++) {
        const c = at(x + ((i % n) + 0.5) / n, y + (Math.floor(i / n) + 0.5) / n);
        if (!c) continue;
        const a = c[3] ?? 1;
        for (const k of [0, 1, 2] as const) sum[k] += c[k] * a;
        sum[3] += a;
      }
      if (sum[3] > 0) this.paint(x, y, [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]], sum[3] / (n * n));
    });
  }

  each(fn: (x: number, y: number) => void): void {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(x, y);
  }

  /** The colour and alpha of a pixel, not multiplied. Clear outside of the screen. */
  at(x: number, y: number): { c: Rgb; a: number } {
    if (x < 0 || y < 0 || x >= W || y >= H) return { c: [0, 0, 0], a: 0 };
    const i = (Math.floor(y) * W + Math.floor(x)) * 4;
    const a = this.px[i + 3];
    return { c: a > 0 ? [this.px[i] / a, this.px[i + 1] / a, this.px[i + 2] / a] : [0, 0, 0], a };
  }

  /** Puts another canvas over this one. */
  draw(from: Canvas, alpha = 1): void {
    this.each((x, y) => {
      const { c, a } = from.at(x, y);
      this.paint(x, y, c, a * alpha);
    });
  }

  /** Replaces every pixel by the one that `from` names, for glitches, shakes and zooms. */
  warp(from: (x: number, y: number) => Point): void {
    const src = this.copy();
    this.each((x, y) => {
      const [sx, sy] = from(x, y).map(Math.round);
      const i = (y * W + x) * 4;
      const inside = sx >= 0 && sy >= 0 && sx < W && sy < H;
      for (let k = 0; k < 4; k++) this.px[i + k] = inside ? src.px[(sy * W + sx) * 4 + k] : 0;
    });
  }

  /** Moves the whole picture by whole pixels. Its edges fill the gap. */
  shift(dx: number, dy = 0): void {
    this.warp((x, y) => [clamp(x - dx, 0, W - 1), clamp(y - dy, 0, H - 1)]);
  }

  /** Bright pixels light their neighbours, like neon. */
  bloom(k: number): void {
    const src = this.copy();
    this.each((x, y) => {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const { c, a } = src.at(x + dx, y + dy);
          this.light(x, y, dim(c, a), dx === 0 || dy === 0 ? k : k / 2);
        }
    });
  }

  /** Makes the light weaker or stronger. */
  gain(k: number): void {
    for (let i = 0; i < this.px.length; i++) if (i % 4 !== 3) this.px[i] *= k;
  }

  copy(): Canvas {
    const out = new Canvas();
    out.px.set(this.px);
    return out;
  }

  /** The picture as colour values for the bar. */
  pixels(): Pixels {
    const out: Pixels = new Uint8ClampedArray(W * H * 4);
    const value = (light: number) => Math.round(255 * light ** (1 / LED_GAMMA));
    for (let i = 0; i < out.length; i += 4) {
      const a = Math.min(this.px[i + 3], 1);
      if (a < 0.02) continue;
      let c = [this.px[i] / a, this.px[i + 1] / a, this.px[i + 2] / a].map((v) => Math.max(v, 0));
      const top = Math.max(...c);
      if (top > 1) c = c.map((v) => v / top + (1 - v / top) * (1 - 1 / top) * 0.85);
      out.set([value(c[0]), value(c[1]), value(c[2]), a > 0.98 ? 255 : Math.round(a * 255)], i);
    }
    return out;
  }
}
