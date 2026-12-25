/**
 * Reads and writes the bar's `.anim` files. The format is in `documentation/File Formats.dox.md` and
 * `lib/anim_file/anim_file_format.h` of the firmware repo.
 *
 * A file is a list of frames and a list of sections, which are named ranges of frames. A frame holds only the pixels
 * that changed since the last one, except at the start of a section, which the bar can jump to.
 */

/** Pixels as RGBA bytes, row by row. */
export type Pixels = Uint8ClampedArray<ArrayBuffer>;

/** A named range of frames. Both ends are part of it. */
export interface Section {
  name: string;
  start: number;
  end: number;
}

export interface Clip {
  width: number;
  height: number;
  fps: number;
  /** "rgb" drops the alpha; "rgba" lets the layers under the clip show. */
  mode: "rgb" | "rgba";
  sections: Section[];
  frames: Pixels[];
}

const SIGNATURE = "bicycle1";
const HEADER = 34;
const SECTION_HEADER = 12;
const FRAME_HEADER = 5;
const MODES = { rgb: 0, rgba: 2 } as const;

const MASK_NONE = 0;
const MASK_ALL = 1;
const MASK_RUNS_OFF = 2;
const MASK_RUNS_ON = 3;
const MASK_BITMAP = 4;

const RAW = 0;
const RUNS = 1;
const QOI = 2;

/** Writes numbers of a few bits, the highest bit first. */
class BitWriter {
  bytes: number[] = [];
  length = 0;

  push(value: number, bits: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      if (this.length % 8 === 0) this.bytes.push(0);
      if ((value >> i) & 1) this.bytes[this.bytes.length - 1] |= 128 >> this.length % 8;
      this.length++;
    }
  }
}

/** Which pixels changed, as runs of unchanged and changed pixels, or as one bit each when that is shorter. */
function encodeMask(mask: boolean[]): { kind: number; bits: number; data: number[] } {
  const runs: number[] = [];
  let from = 0;
  for (let i = 1; i <= mask.length; i++)
    if (i === mask.length || mask[i] !== mask[from]) {
      runs.push(i - from);
      from = i;
    }
  if (runs.length === 1) return { kind: mask[0] ? MASK_ALL : MASK_NONE, bits: 0, data: [] };

  const out = new BitWriter();
  for (let run of runs) {
    for (; run >= 255; run -= 255) {
      out.push(7, 3);
      out.push(255, 8);
      out.push(0, 3);
    }
    if (run >= 7) {
      out.push(7, 3);
      out.push(run, 8);
    } else out.push(run, 3);
  }
  if (out.length < mask.length) return { kind: mask[0] ? MASK_RUNS_ON : MASK_RUNS_OFF, bits: out.length, data: out.bytes };

  const bitmap = new BitWriter();
  for (const on of mask) bitmap.push(on ? 1 : 0, 1);
  return { kind: MASK_BITMAP, bits: mask.length, data: bitmap.bytes };
}

const hash = (r: number, g: number, b: number, a: number) => (r * 3 + g * 5 + b * 7 + a * 11) % 64;
/** A difference of two bytes, as a signed byte: the bar's additions wrap. */
const delta = (to: number, from: number) => ((to - from + 384) & 255) - 128;

/**
 * How far a colour may be from the one that was drawn, of 255. It makes the files half as big, so the bar installs the app
 * twice as fast. On the LEDs it cannot be seen.
 */
const SLACK = 8;
/** How far two pixels at the start of `a` and at `i` in `b` are apart. Clear and solid pixels stay clear and solid. */
function apart(a: ArrayLike<number>, b: ArrayLike<number>, i = 0): number {
  if (a[3] !== b[i + 3] && (b[i + 3] === 0 || b[i + 3] === 255)) return Infinity;
  return Math.max(Math.abs(a[0] - b[i]), Math.abs(a[1] - b[i + 1]), Math.abs(a[2] - b[i + 2]), Math.abs(a[3] - b[i + 3]));
}

/** Like https://qoiformat.org, without its header and end. `px` is RGBA bytes, and becomes what the bar will show. */
function encodeQoi(px: number[], slack: number): number[] {
  const out: number[] = [];
  const seen: number[][] = Array.from({ length: 64 }, () => [0, 0, 0, 0]);
  let last = [0, 0, 0, 255];
  let run = 0;
  const flush = () => {
    if (run > 0) out.push(0xc0 | (run - 1));
    run = 0;
  };
  const near = (to: number, from: number, low: number, high: number) => Math.min(Math.max(delta(to, from), low), high);
  for (let i = 0; i < px.length; i += 4) {
    const emit = (color: number[], ...bytes: number[]) => {
      flush();
      out.push(...bytes);
      last = color;
    };
    const [lr, lg, lb, la] = last;
    if (apart(last, px, i) <= slack) {
      if (++run === 62) flush();
    } else {
      let at = 0;
      for (let k = 1; k < 64; k++) if (apart(seen[k], px, i) < apart(seen[at], px, i)) at = k;
      const [dr, dg, db] = [near(px[i], lr, -2, 1), near(px[i + 1], lg, -2, 1), near(px[i + 2], lb, -2, 1)];
      const step = [(lr + dr) & 255, (lg + dg) & 255, (lb + db) & 255, la];
      const lift = near(px[i + 1], lg, -32, 31);
      const [red, blue] = [near(px[i], lr + lift, -8, 7), near(px[i + 2], lb + lift, -8, 7)];
      const leap = [(lr + lift + red) & 255, (lg + lift) & 255, (lb + lift + blue) & 255, la];
      const [r, g, b, a] = px.slice(i, i + 4);
      if (apart(seen[at], px, i) <= slack) emit(seen[at], at);
      else if (apart(step, px, i) <= slack) emit(step, 0x40 | ((dr + 2) << 4) | ((dg + 2) << 2) | (db + 2));
      else if (apart(leap, px, i) <= slack) emit(leap, 0x80 | (lift + 32), ((red + 8) << 4) | (blue + 8));
      else if (apart([r, g, b, la], px, i) <= slack) emit([r, g, b, la], 0xfe, r, g, b);
      else emit([r, g, b, a], 0xff, r, g, b, a);
    }
    seen[hash(last[0], last[1], last[2], last[3])] = last;
    for (let c = 0; c < 4; c++) px[i + c] = last[c];
  }
  flush();
  return out;
}

/** Blocks of `size` bytes: a count and one block to repeat, or 0x80 + a count and as many blocks as they are. */
function encodeRuns(data: number[], size: number): number[] {
  const count = data.length / size;
  const same = (i: number, j: number) => {
    for (let k = 0; k < size; k++) if (data[i * size + k] !== data[j * size + k]) return false;
    return true;
  };
  const runAt = (i: number) => {
    let n = 1;
    while (i + n < count && n < 127 && same(i, i + n)) n++;
    return n;
  };
  const out: number[] = [];
  for (let i = 0; i < count; ) {
    const run = runAt(i);
    if (run >= 3) {
      out.push(run, ...data.slice(i * size, (i + 1) * size));
      i += run;
      continue;
    }
    let n = 0;
    while (i + n < count && n < 127 && runAt(i + n) < 3) n++;
    out.push(0x80 | n, ...data.slice(i * size, (i + n) * size));
    i += n;
  }
  return out;
}

/** Changes `px` to what the bar will show. `shown` is what it shows before. */
function encodeFrame(
  px: Pixels,
  shown: Pixels | null,
  mode: Clip["mode"],
  slack: number,
): { bytes: number[]; maskBits: number; length: number } {
  const mask: boolean[] = [];
  const changed: number[] = [];
  for (let i = 0; i < px.length; i += 4) {
    const on = shown === null || apart(shown.subarray(i, i + 4), px, i) > slack;
    mask.push(on);
    if (on) changed.push(px[i], px[i + 1], px[i + 2], px[i + 3]);
    else px.set(shown.subarray(i, i + 4), i);
  }
  const raw: number[] = [];
  for (let i = 0; i < changed.length; i += 4) {
    raw.push(changed[i + 2], changed[i + 1], changed[i]);
    if (mode === "rgba") raw.push(changed[i + 3]);
  }
  const qoi = encodeQoi(changed, slack);
  const runs = encodeRuns(raw, mode === "rgba" ? 4 : 3);
  const [kind, data] = qoi.length <= Math.min(runs.length, raw.length) ? [QOI, qoi] : runs.length < raw.length ? [RUNS, runs] : [RAW, raw];
  if (kind === QOI) {
    let from = 0;
    mask.forEach((on, i) => {
      if (on) for (let c = 0; c < 4; c++) px[i * 4 + c] = changed[from++];
    });
  }

  const m = encodeMask(mask);
  const head = [kind | (m.kind << 4), m.bits & 255, m.bits >> 8, data.length & 255, data.length >> 8];
  return { bytes: [...head, ...m.data, ...data], maskBits: m.bits, length: data.length };
}

/** A pixel that is fully clear has no colour, and an "rgb" clip has no alpha: the same picture is the same bytes. */
function clean(px: Pixels, mode: Clip["mode"]): Pixels {
  const out = new Uint8ClampedArray(px);
  for (let i = 0; i < out.length; i += 4)
    if (mode === "rgb") out[i + 3] = 255;
    else if (out[i + 3] === 0) out[i] = out[i + 1] = out[i + 2] = 0;
  return out;
}

export function encode(clip: Clip): Uint8Array<ArrayBuffer> {
  const { width, height, fps, mode } = clip;
  const sections = [{ name: "default", start: 0, end: clip.frames.length - 1 }, ...clip.sections];
  for (const s of sections)
    if (s.start < 0 || s.end < s.start || s.end >= clip.frames.length) throw new Error(`section ${s.name}: bad range`);
  const starts = new Set(sections.map((s) => s.start));

  const frames: number[][] = [];
  let maxMask = 0;
  let maxPixels = 0;
  let last: Pixels | null = null;
  clip.frames.forEach((frame, i) => {
    if (frame.length !== width * height * 4) throw new Error(`frame ${i}: bad size`);
    const px = clean(frame, mode);
    // Exact at both ends of a section, or it would jump where the next one starts.
    const slack = starts.has(i) ? 0 : Math.min(SLACK, ...sections.filter((s) => s.end >= i).map((s) => s.end - i));
    const f = encodeFrame(px, starts.has(i) ? null : last, mode, slack);
    frames.push(f.bytes);
    maxMask = Math.max(maxMask, f.maskBits);
    maxPixels = Math.max(maxPixels, f.length);
    last = px;
  });

  const sectionsLength = sections.reduce((n, s) => n + SECTION_HEADER + s.name.length + 1, 0);
  const offsets: number[] = [];
  let at = HEADER + sectionsLength;
  for (const f of frames) {
    offsets.push(at);
    at += f.length;
  }

  const file = new Uint8Array(at);
  const view = new DataView(file.buffer);
  const ascii = (text: string, to: number) => file.set([...text].map((ch) => ch.charCodeAt(0)), to);
  ascii(SIGNATURE, 0);
  view.setUint8(9, width);
  view.setUint8(10, height);
  view.setUint8(11, MODES[mode]);
  view.setUint16(12, maxMask, true);
  view.setUint16(14, maxPixels, true);
  view.setUint8(16, fps);
  view.setUint32(18, sectionsLength, true);
  view.setUint32(22, at - HEADER - sectionsLength, true);
  view.setUint32(26, sections.length, true);
  view.setUint32(30, frames.length, true);
  let p = HEADER;
  for (const s of sections) {
    view.setUint32(p, s.start, true);
    view.setUint32(p + 4, s.end, true);
    view.setUint32(p + 8, offsets[s.start], true);
    ascii(s.name, p + SECTION_HEADER);
    p += SECTION_HEADER + s.name.length + 1;
  }
  frames.forEach((f, i) => file.set(f, offsets[i]));
  return file;
}

function decodeMask(kind: number, data: Uint8Array, bits: number, count: number): boolean[] {
  if (kind === MASK_NONE || kind === MASK_ALL) return new Array(count).fill(kind === MASK_ALL);
  let at = 0;
  const read = (n: number) => {
    let v = 0;
    for (; n > 0; n--, at++) v = (v << 1) | ((data[at >> 3] >> (7 - (at & 7))) & 1);
    return v;
  };
  const out: boolean[] = [];
  if (kind === MASK_BITMAP) while (at < bits) out.push(read(1) === 1);
  else
    for (let on = kind === MASK_RUNS_ON; at < bits; on = !on) {
      let run = read(3);
      if (run === 7) run = read(8);
      for (; run > 0; run--) out.push(on);
    }
  return out;
}

/** RGBA bytes from QOI data. */
function decodeQoi(data: Uint8Array): number[] {
  const out: number[] = [];
  const seen: number[][] = Array.from({ length: 64 }, () => [0, 0, 0, 0]);
  let last = [0, 0, 0, 255];
  const emit = (px: number[]) => {
    last = px;
    seen[hash(px[0], px[1], px[2], px[3])] = px;
    out.push(...px);
  };
  for (let i = 0; i < data.length; i++) {
    const op = data[i];
    const [r, g, b, a] = last;
    if (op === 0xfe) {
      emit([data[i + 1], data[i + 2], data[i + 3], a]);
      i += 3;
    } else if (op === 0xff) {
      emit([data[i + 1], data[i + 2], data[i + 3], data[i + 4]]);
      i += 4;
    } else if (op >> 6 === 0) emit(seen[op]);
    else if (op >> 6 === 1)
      emit([(r + ((op >> 4) & 3) - 2) & 255, (g + ((op >> 2) & 3) - 2) & 255, (b + (op & 3) - 2) & 255, a]);
    else if (op >> 6 === 2) {
      const dg = (op & 63) - 32;
      const next = data[++i];
      emit([(r + dg + (next >> 4) - 8) & 255, (g + dg) & 255, (b + dg + (next & 15) - 8) & 255, a]);
    } else for (let n = (op & 63) + 1; n > 0; n--) emit(last);
  }
  return out;
}

function decodeRuns(data: Uint8Array, size: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < data.length; ) {
    const op = data[i++];
    const n = op & 127;
    if (op & 128) {
      out.push(...data.subarray(i, i + n * size));
      i += n * size;
    } else {
      for (let k = 0; k < n; k++) out.push(...data.subarray(i, i + size));
      i += size;
    }
  }
  return out;
}

/** Reads a file the way the bar does. Throws on most files that the bar would refuse. */
export function decode(file: Uint8Array): Clip {
  const view = new DataView(file.buffer, file.byteOffset, file.length);
  const ascii = (from: number, to: number) => String.fromCharCode(...file.subarray(from, to));
  if (ascii(0, 8) !== SIGNATURE) throw new Error("not an .anim file");
  const width = file[9];
  const height = file[10];
  const mode = file[11] === MODES.rgba ? "rgba" : "rgb";
  const [maxMask, maxPixels] = [view.getUint16(12, true), view.getUint16(14, true)];
  const sectionsLength = view.getUint32(18, true);
  const count = view.getUint32(30, true);
  if (file.length !== HEADER + sectionsLength + view.getUint32(22, true)) throw new Error("bad size");

  const sections: Section[] = [];
  const offsets: number[] = [];
  for (let p = HEADER; p < HEADER + sectionsLength; ) {
    const end = file.indexOf(0, p + SECTION_HEADER);
    sections.push({
      name: ascii(p + SECTION_HEADER, end),
      start: view.getUint32(p, true),
      end: view.getUint32(p + 4, true),
    });
    offsets.push(view.getUint32(p + 8, true));
    p = end + 1;
  }

  const frames: Pixels[] = [];
  const size = mode === "rgba" ? 4 : 3;
  let screen: Pixels = new Uint8ClampedArray(width * height * 4);
  let p = HEADER + sectionsLength;
  for (let f = 0; f < count; f++) {
    const s = sections.findIndex((x) => x.start === f);
    if (s >= 0 && offsets[s] !== p) throw new Error(`section ${sections[s].name}: bad offset`);
    const kind = file[p] & 15;
    const maskKind = file[p] >> 4;
    if (s >= 0 && maskKind !== MASK_ALL) throw new Error(`section ${sections[s].name}: starts on a partial frame`);
    const bits = view.getUint16(p + 1, true);
    const length = view.getUint16(p + 3, true);
    if (bits > maxMask || length > maxPixels) throw new Error(`frame ${f}: too long`);
    p += FRAME_HEADER;
    const mask = decodeMask(maskKind, file.subarray(p, p + Math.ceil(bits / 8)), bits, width * height);
    p += Math.ceil(bits / 8);
    const data = file.subarray(p, p + length);
    p += length;

    let px: number[];
    if (kind === QOI) px = decodeQoi(data);
    else {
      const packed = kind === RUNS ? decodeRuns(data, size) : [...data];
      px = [];
      for (let i = 0; i < packed.length; i += size)
        px.push(packed[i + 2], packed[i + 1], packed[i], size === 4 ? packed[i + 3] : 255);
    }
    screen = new Uint8ClampedArray(screen);
    let from = 0;
    mask.forEach((on, i) => {
      if (!on) return;
      for (let c = 0; c < 4; c++) screen[i * 4 + c] = px[from + c];
      from += 4;
    });
    if (from !== px.length) throw new Error(`frame ${f}: ${px.length / 4} pixels for ${from / 4} places`);
    frames.push(screen);
  }
  return { width, height, fps: file[16], mode, sections: sections.slice(1), frames };
}
