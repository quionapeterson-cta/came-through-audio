/**
 * A small baseline JPEG reader, for one job: telling which colour a shop's mockup is printed on. A product picture is a
 * single baseline JPEG, and the colour of its ink is all that is wanted, so the reader decodes the first scan and stops.
 * It reads the picture's own tables and its Huffman codes; a picture it does not understand gives null, and nothing is
 * guessed from it.
 */

/** The order a JPEG stores a block's 64 values in. */
const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35,
  42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];

/** The cosine each output sample of a block reads from each stored value. */
const COSINES: number[] = Array.from({ length: 64 }, (_, k) => {
  const x = k % 8;
  const u = Math.floor(k / 8);
  return Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u === 0 ? Math.SQRT1_2 : 1);
});

type Huffman = { counts: number[]; values: number[] };

type Component = { id: number; h: number; v: number; tq: number; td: number; ta: number; pred: number; plane: Uint8Array };

export type RgbImage = { width: number; height: number; data: Uint8Array };

/** The picture's pixels as red, green, blue and alpha, or null when it is not a baseline JPEG this reader can read. */
export function readJpeg(body: ArrayBuffer): RgbImage | null {
  const b = new Uint8Array(body);
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const quant: number[][] = [];
  const dc: Huffman[] = [];
  const ac: Huffman[] = [];
  let width = 0;
  let height = 0;
  let components: Component[] = [];
  let at = 2;
  while (at < b.length) {
    if (b[at] !== 0xff) {
      at += 1;
      continue;
    }
    const marker = b[at + 1] ?? 0;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    const len = ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0);
    const seg = at + 4;
    if (marker === 0xc0 || marker === 0xc1) {
      height = ((b[seg + 1] ?? 0) << 8) | (b[seg + 2] ?? 0);
      width = ((b[seg + 3] ?? 0) << 8) | (b[seg + 4] ?? 0);
      const n = b[seg + 5] ?? 0;
      components = [];
      for (let c = 0; c < n; c += 1) {
        const o = seg + 6 + c * 3;
        const bits = b[o + 1] ?? 0;
        components.push({
          id: b[o] ?? 0,
          h: bits >> 4,
          v: bits & 15,
          tq: b[o + 2] ?? 0,
          td: 0,
          ta: 0,
          pred: 0,
          plane: new Uint8Array(1),
        });
      }
    } else if (marker === 0xc2) {
      // A progressive picture needs more than one scan; the ink colour is not worth that read.
      return null;
    } else if (marker === 0xdb) {
      let o = seg;
      while (o < seg + len - 2) {
        const info = b[o] ?? 0;
        // Only 8-bit tables; a 16-bit table is not a picture a card shows.
        if ((info >> 4) !== 0) return null;
        const table: number[] = [];
        for (let k = 0; k < 64; k += 1) table.push(b[o + 1 + k] ?? 0);
        quant[info & 15] = table;
        o += 65;
      }
    } else if (marker === 0xc4) {
      let o = seg;
      while (o < seg + len - 2) {
        const info = b[o] ?? 0;
        const counts: number[] = [];
        for (let k = 1; k <= 16; k += 1) counts.push(b[o + k] ?? 0);
        const size = counts.reduce((a, v) => a + v, 0);
        const values = Array.from({ length: size }, (_, k) => b[o + 17 + k] ?? 0);
        (info >> 4 === 0 ? dc : ac)[info & 15] = { counts, values };
        o += 17 + size;
      }
    } else if (marker === 0xda) {
      const n = b[seg] ?? 0;
      for (let c = 0; c < n; c += 1) {
        const comp = components.find((k) => k.id === b[seg + 1 + c * 2]);
        if (comp) {
          const t = b[seg + 2 + c * 2] ?? 0;
          comp.td = t >> 4;
          comp.ta = t & 15;
        }
      }
      return decodeScan(b, at + 2 + len, width, height, components, quant, dc, ac);
    } else if (marker === 0xd9 || marker === 0xdd) {
      return null;
    }
    at += 2 + len;
  }
  return null;
}

function decodeScan(
  b: Uint8Array,
  from: number,
  width: number,
  height: number,
  components: Component[],
  quant: number[][],
  dc: Huffman[],
  ac: Huffman[],
): RgbImage | null {
  if (!width || !height || components.length < 1) return null;
  // The scan's bits, with the stuffed zero bytes left as one zero and a restart marker left as its own pattern. A restart
  // marker ends the last block and starts the next one fresh, so it is kept to be noticed rather than dropped, where it
  // would join the two blocks' bits into one code.
  const bits: number[] = [];
  for (let k = from; k < b.length; k += 1) {
    const v = b[k] ?? 0;
    if (v !== 0xff) {
      bits.push(v);
      continue;
    }
    const next = b[k + 1] ?? 0;
    if (next === 0x00) {
      bits.push(0xff);
      k += 1;
    } else if (next >= 0xd0 && next <= 0xd7) {
      bits.push(0xff, next);
      k += 1;
    } else {
      break;
    }
  }
  let bit = 0;
  const nextBit = (): number => {
    const v = ((bits[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1;
    bit += 1;
    return v;
  };
  // A Huffman code is read bit by bit; the table's codes are in the order their lengths grow, so the code's place in
  // that order is its value's place.
  const codeValue = (table: Huffman | undefined): number => {
    if (!table) return -1;
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= 16; len += 1) {
      code = (code << 1) | nextBit();
      const count = table.counts[len - 1] ?? 0;
      if (count && code - first < count) return table.values[index + (code - first)] ?? -1;
      index += count;
      first = (first + count) << 1;
    }
    return -1;
  };
  const moreBits = (n: number): number => {
    let v = 0;
    for (let k = 0; k < n; k += 1) v = (v << 1) | nextBit();
    return v;
  };
  const hMax = Math.max(...components.map((c) => c.h));
  const vMax = Math.max(...components.map((c) => c.v));
  // Each part's own picture is stored at its own size: `h` across and `v` down for each block of the whole.
  const planeWidth = Math.ceil(width / (8 * hMax)) * 8;
  const planeHeight = Math.ceil(height / (8 * vMax)) * 8;
  for (const c of components) c.plane = new Uint8Array(planeWidth * c.h * planeHeight * c.v);
  // A row of the whole is as wide as the most detailed part, `hMax` blocks: every part reads its own share of that row,
  // `h` blocks of `hMax`, and keeps its picture at its own size.
  const cols = Math.ceil(width / (8 * hMax));
  const rows = Math.ceil(height / (8 * vMax));
  const block = new Array<number>(64).fill(0);
  for (let my = 0; my < rows; my += 1) {
    for (let mx = 0; mx < cols; mx += 1) {
      // A row of the whole is one restart run: every part's blocks are read, then the next row begins fresh.
      if (mx === 0 && my > 0) {
        const next = (bits[bit >> 3] ?? 0) === 0xff && ((bits[(bit >> 3) + 1] ?? 0) & 0xf8) === 0xd0 ? (bits[(bit >> 3) + 1] ?? 0) & 7 : -1;
        if (next >= 0) {
          bit += 16;
          for (const c of components) c.pred = 0;
        }
      }
      for (const c of components) {
        for (let sy = 0; sy < c.v; sy += 1) {
          for (let sx = 0; sx < c.h; sx += 1) {
            block.fill(0);
            const dSize = codeValue(dc[c.td]);
            if (dSize < 0) return null;
            c.pred += dSize === 0 ? 0 : readAmplitude(moreBits, dSize);
            block[0] = c.pred;
            let k = 1;
            while (k < 64) {
              const s = codeValue(ac[c.ta]);
              if (s < 0) return null;
              if (s === 0) break;
              const run = s >> 4;
              const size = s & 15;
              k += run;
              if (k > 63) break;
              block[ZIGZAG[k] ?? 0] = size === 0 ? 0 : readAmplitude(moreBits, size);
              k += 1;
            }
            const table = quant[c.tq];
            if (!table) return null;
            const bx = (mx * c.h + sx) * 8;
            const by = (my * c.v + sy) * 8;
            for (let yy = 0; yy < 8; yy += 1) {
              for (let xx = 0; xx < 8; xx += 1) {
                let sum = 0;
                for (let vv = 0; vv < 8; vv += 1) {
                  for (let uu = 0; uu < 8; uu += 1) {
                    const q = table[ZIGZAG[vv * 8 + uu] ?? 0] ?? 1;
                    const value = block[vv * 8 + uu] ?? 0;
                    if (value) sum += value * q * (COSINES[uu * 8 + xx] ?? 0) * (COSINES[vv * 8 + yy] ?? 0);
                  }
                }
                c.plane[(by + yy) * planeWidth * c.h + bx + xx] = clamp(sum / 4 + 128);
              }
            }
          }
        }
      }
    }
  }
  // Each part is stretched to the whole: on the row of the whole, a part with `h` across and `v` down has one sample for
  // each `hMax / h` samples across and `vMax / v` down.
  const sample = (c: Component | undefined, x: number, y: number): number => {
    if (!c) return 128;
    const across = Math.floor((x * c.h) / hMax);
    const down = Math.floor((y * c.v) / vMax);
    return c.plane[down * planeWidth * c.h + across] ?? 128;
  };
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4;
      if (components.length === 1) {
        const grey = sample(components[0], x, y);
        data[o] = grey;
        data[o + 1] = grey;
        data[o + 2] = grey;
      } else {
        const luma = sample(components[0], x, y);
        const cb = sample(components[1], x, y) - 128;
        const cr = sample(components[2], x, y) - 128;
        data[o] = clamp(luma + 1.402 * cr);
        data[o + 1] = clamp(luma - 0.344136 * cb - 0.714136 * cr);
        data[o + 2] = clamp(luma + 1.772 * cb);
      }
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}

/** A value of `size` bits as a JPEG stores it: its top bit is the sign. */
function readAmplitude(next: (n: number) => number, size: number): number {
  const v = next(size);
  return v < 1 << (size - 1) ? v - (1 << size) + 1 : v;
}

function clamp(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * The picture's own colour: the fullest box of its pixels' colours, skipping its white background. Two pixels in three
 * are read, which is enough to find the ink of a product picture.
 */
export function inkOf(image: RgbImage): [number, number, number] | null {
  const { width, height, data } = image;
  const boxes = new Map<number, number>();
  for (let y = Math.floor(height * 0.05); y < height * 0.88; y += 2) {
    for (let x = Math.floor(width * 0.06); x < width * 0.94; x += 2) {
      const i = (y * width + x) * 4;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (r > 232 && g > 232 && b > 232) continue;
      const box = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      boxes.set(box, (boxes.get(box) ?? 0) + 1);
    }
  }
  let best: [number, number, number] | null = null;
  let most = 0;
  for (const [box, count] of boxes) {
    if (count <= most) continue;
    most = count;
    best = [((box >> 6) << 5) + 16, (((box >> 3) & 7) << 5) + 16, ((box & 7) << 5) + 16];
  }
  return best;
}
